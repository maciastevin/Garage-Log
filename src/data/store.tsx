import { garminIdsOf } from "../engine/garminMatch";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { applyStrength, findLinePrefix, isEmptyFind, replaceResultLine, summarizeSets } from "../engine/session";
import { stateAfterRemoving } from "../engine/plan";
import { missingStarterLifts, rowsToRestore } from "../engine/restore";
import type { Exercise, SessionKind, SetResult } from "../engine/types";
import { connect, dbMessage, type Row, type Runtime } from "./backend";
import { LESSON_PACK, type Lesson } from "./lessons";
import { withPhilosophy } from "./philosophyLessons";
import { logError } from "../lib/errors";
import { allDoneSets, exerciseRecords, latestBodyKg, liftResult, loadsBodyweight, newBests, practiceOutcome, stepSetsLine, testCounted, type Workout } from "../engine/workout";
import {
  COLLECTIONS,
  DEFAULT_SETTINGS,
  type ActivityEntry,
  type AppState,
  type ClaudeRequest,
  type CollectionName,
  type Food,
  type Goal,
  type GarminActivity,
  type RecoveryDay,
  type LogEntry,
  type PlanItem,
  type Settings,
} from "./model";

export function newId(prefix = ""): string {
  const raw = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return prefix + raw;
}

const nowIso = () => new Date().toISOString();

interface Actions {
  updateItem(id: string, patch: Partial<PlanItem>): Promise<void>;
  /** Several plan edits at once, with one activity line (and an optional note to Claude to sync the plan doc). */
  changePlan(c: { updates?: { id: string; patch: Partial<PlanItem> }[]; creates?: PlanItem[]; removes?: string[] }, note: string, tellClaude?: boolean): Promise<void>;
  addLog(log: Omit<LogEntry, "id" | "createdAt" | "source"> & Partial<Pick<LogEntry, "id" | "source">>): Promise<void>;
  addLogs(logs: LogEntry[]): Promise<number>;
  removeLog(id: string): Promise<void>;
  /** Merge fields into a log (sets updatedAt). */
  updateLog(id: string, patch: Partial<LogEntry>): Promise<void>;
  logStrength(args: {
    exercise: Exercise;
    kind: SessionKind;
    sets: SetResult[];
    date: string;
    note?: string;
    item?: PlanItem;
    /** Fixing today's log: overwrite this log (and its line in the item's results) instead of adding one. */
    replaceLogId?: string;
    /** From a workout: every set done (records) and the workout id. */
    allSets?: LogEntry["allSets"];
    workoutId?: string;
    /** A max test without Rested and Same warm-up: saved as practice (`practiceOutcome`). */
    notCounted?: boolean;
  }): Promise<string>;
  /** Start workout: save the in-progress workout (survives closing the app). */
  saveWorkout(w: Workout): Promise<void>;
  /** Finish: each lift's working sets go into progression, steps into a routine log, the session is marked done. */
  finishWorkout(w: Workout): Promise<{ lift: string; outcome: string; bests: string[] }[]>;
  discardWorkout(id: string): Promise<void>;
  /** R3: how hard a finished workout felt (0–10). */
  rateWorkout(id: string, effort: number): Promise<void>;
  painAfterWorkout(id: string, pain: "none" | "niggle" | "pain", site?: string, score?: number): Promise<void>;
  /** Item 2: store Garmin non-run activities; link one to a workout/log or ignore it. */
  saveGarminActivities(list: GarminActivity[]): Promise<number>;
  /** Garmin sleep/HRV/resting HR/steps/calories: write days that are new or changed. `check` = the tool's per-endpoint notes. */
  saveRecovery(days: RecoveryDay[], check?: Record<string, unknown>): Promise<number>;
  linkGarmin(activity: GarminActivity, target: { workoutId?: string; logId?: string; ignore?: boolean } | null): Promise<void>;
  /** Log a meal (FU-2). `saveAs` also keeps it as a saved food; `fromFoodId` bumps that food's use count. */
  logMeal(meal: { date: string; title: string; kcal: number; proteinG: number; carbsG?: number; fatG?: number; time?: string; estimate?: LogEntry["estimate"]; portion?: number }, opts?: { saveAs?: boolean; fromFoodId?: string }): Promise<void>;
  removeFood(id: string): Promise<void>;
  updateFood(id: string, patch: Partial<Food>): Promise<void>;
  saveGoal(goal: Goal): Promise<void>;
  /** LG-3: edit a strength log's sets and re-run the progression it fed (only allowed when canRerun). */
  editStrengthSets(log: LogEntry, sets: SetResult[]): Promise<string>;
  /** TD-7: mark a lesson read (and keep it as that day's lesson). */
  markLessonRead(lessonId: string, date: string, read: boolean): Promise<void>;
  /** GL-10: apply rows added or edited in the Google Sheet. */
  applySheetChanges(changes: import("../engine/sheetSync").AppChange[]): Promise<void>;
  saveExercise(ex: Exercise): Promise<void>;
  removeExercise(id: string): Promise<void>;
  saveSettings(patch: Partial<Settings>): Promise<void>;
  addRequest(text: string): Promise<void>;
  /** Restore a backup: adds records that aren't here, keeps the ones that are. Returns how many were added. */
  replaceAll(state: Partial<AppState>): Promise<number>;
}

interface Ctx {
  runtime: Runtime | null;
  state: AppState;
  loading: boolean;
  stale: boolean;
  error: string | null;
  setError(msg: string | null): void;
  actions: Actions;
}

const DataContext = createContext<Ctx | null>(null);

const EMPTY: AppState = {
  items: [],
  requests: [],
  activity: [],
  exercises: [],
  logs: [],
  settings: DEFAULT_SETTINGS,
  foods: [],
  lessons: withPhilosophy(LESSON_PACK),
  goals: [],
  workouts: [],
  garmin: [],
  recovery: [],
};

/** Log id for one lift of one workout: the same on a retry, so a lift is never logged or progressed twice. */
export const workoutLiftLogId = (workoutId: string, exerciseId: string) => `l-${workoutId}-${exerciseId}`;

export function DataProvider({ children }: { children: ReactNode }) {
  const [runtime, setRuntime] = useState<Runtime | null>(null);
  const [rows, setRows] = useState<Partial<Record<CollectionName, Row[]>>>({});
  const [confirmed, setConfirmed] = useState<Set<CollectionName>>(new Set());
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    connect().then((rt) => !cancelled && setRuntime(rt));
    return () => {
      cancelled = true;
    };
  }, []);

  // Subscribe once per collection when the backend is ready.
  useEffect(() => {
    if (!runtime) return;
    const { backend } = runtime;
    const timer = setTimeout(() => setStale(true), 10_000);
    const unsubs = COLLECTIONS.map((c) =>
      backend.subscribe(
        c,
        (r, ok) => {
          setRows((prev) => ({ ...prev, [c]: r }));
          if (ok)
            setConfirmed((prev) => {
              if (prev.has(c)) return prev;
              const next = new Set(prev).add(c);
              if (next.size === COLLECTIONS.length) {
                clearTimeout(timer);
                setStale(false);
              }
              return next;
            });
        },
        (msg) => {
          clearTimeout(timer);
          setError(msg);
          logError(`reading ${c}`, msg);
        }
      )
    );
    return () => {
      clearTimeout(timer);
      unsubs.forEach((u) => u());
    };
  }, [runtime]);

  const state: AppState = useMemo(() => {
    const settingsRow = rows.settings?.find((r) => r.id === "app");
    return {
      items: (rows.items ?? []) as unknown as PlanItem[],
      requests: (rows.requests ?? []) as unknown as ClaudeRequest[],
      activity: (rows.activity ?? []) as unknown as ActivityEntry[],
      exercises: ((rows.exercises ?? []) as unknown as Exercise[]).sort((a, b) =>
        a.movement === b.movement ? a.name.localeCompare(b.name) : "pull push legs".indexOf(a.movement) - "pull push legs".indexOf(b.movement)
      ),
      logs: (rows.logs ?? []) as unknown as LogEntry[],
      settings: { ...DEFAULT_SETTINGS, ...(settingsRow as Partial<Settings> | undefined), id: "app" },
      foods: (rows.foods ?? []) as unknown as Food[],
      lessons: withPhilosophy(rows.lessons?.length ? (rows.lessons as unknown as Lesson[]) : LESSON_PACK),
      goals: (rows.goals ?? []) as unknown as Goal[],
      workouts: (rows.workouts ?? []) as unknown as Workout[],
      garmin: (rows.garmin ?? []) as unknown as GarminActivity[],
      recovery: (rows.recovery ?? []) as unknown as RecoveryDay[],
    };
  }, [rows]);

  const guard = useCallback(async <T,>(p: Promise<T>): Promise<T> => {
    try {
      return await p;
    } catch (e) {
      setError(dbMessage(e));
      logError("saving data", e);
      throw e;
    }
  }, []);

  const actionsRef = useRef<Actions | null>(null) as React.MutableRefObject<Actions>;
  const actions: Actions = useMemo(() => {
    const b = runtime?.backend;
    const need = () => {
      if (!b) throw new Error("Not connected yet");
      return b;
    };
    const activity = (text: string) =>
      need().set("activity", newId("a-"), { at: nowIso(), who: "me", text }).catch((e) => logError("activity log", e));

    return {
      updateItem: (id, patch) =>
        guard(need().merge("items", id, { ...patch, updatedAt: nowIso(), updatedBy: "me" })),

      changePlan: async (c, note, tellClaude) => {
        const bk = need();
        const at = nowIso();
        // A new shared database has no lifts: add the starters this plan names, never touching one that exists.
        if (c.creates?.length)
          for (const ex of missingStarterLifts([...state.items, ...c.creates], state.exercises))
            await guard(bk.update("exercises", ex.id, (cur) => cur ?? (ex as unknown as Record<string, unknown>)));
        for (const id of c.removes ?? []) await guard(bk.remove("items", id));
        for (const it of c.creates ?? []) await guard(bk.set("items", it.id, { ...it, updatedAt: at, updatedBy: "me" } as unknown as Record<string, unknown>));
        for (const u of c.updates ?? []) await guard(bk.merge("items", u.id, { ...u.patch, updatedAt: at, updatedBy: "me" }));
        await activity(note);
        if (tellClaude) {
          await guard(bk.set("requests", newId("r-"), { text: `Plan changed in the app: ${note}. Update the plan doc to match.`, status: "open", createdAt: at }));
        }
      },

      addLog: async (log) => {
        const id = log.id ?? newId("l-");
        const at = nowIso();
        await guard(need().set("logs", id, { source: "app", ...log, id, createdAt: at, updatedAt: at }));
      },

      addLogs: async (logs) => {
        const existing = new Set(state.logs.map((l) => l.id));
        const fresh = logs.filter((l) => !existing.has(l.id));
        for (const l of fresh) await guard(need().set("logs", l.id, { ...l }));
        if (fresh.length) await activity(`Imported ${fresh.length} run${fresh.length === 1 ? "" : "s"}`);
        return fresh.length;
      },

      updateLog: (id, patch) => guard(need().merge("logs", id, { ...patch, updatedAt: nowIso() } as Record<string, unknown>)),

      removeLog: async (id) => {
        // Deleting a lift's latest log undoes what it did to the next prescription (if nothing changed since).
        const log = state.logs.find((l) => l.id === id);
        const ex = log?.exerciseId ? state.exercises.find((e) => e.id === log.exerciseId) : undefined;
        if (log && ex) {
          const next = stateAfterRemoving(log, ex, state.logs);
          if (next !== ex.state) await guard(need().set("exercises", ex.id, { ...ex, state: next } as unknown as Record<string, unknown>));
        }
        await guard(need().remove("logs", id));
        // A deleted Garmin run is remembered, so the next sync doesn't bring it back.
        const gIds = log ? garminIdsOf(log) : [];
        if (gIds.length)
          await guard(
            need().update("settings", "app", (cur) => ({ ...DEFAULT_SETTINGS, ...cur, garminDeleted: [...(((cur?.garminDeleted as string[] | undefined) ?? [])), ...gIds].slice(-200) }))
          );
        // ...and drops its "<name>: found …" line from the session's results.
        const item = log?.sessionKind === "find" && log.itemId ? state.items.find((i) => i.id === log.itemId) : undefined;
        if (item?.results && log?.exerciseName) {
          const results = replaceResultLine(item.results, findLinePrefix(log.exerciseName), null);
          if (results !== item.results) await guard(need().merge("items", item.id, { results, updatedAt: nowIso(), updatedBy: "me" }));
        }
      },

      logStrength: async ({ exercise, kind, sets, date, note, item, replaceLogId, allSets, workoutId, notCounted }) => {
        // A find with 0 reps or no weight changes nothing: don't write a log, an item result or activity.
        if (isEmptyFind(kind, sets)) return "Nothing saved: enter the weight and the reps you did.";
        const unit = state.settings.weightUnit;
        const r = applyStrength(exercise, kind, sets, unit);
        const practice = !!notCounted && kind === "test";
        if (practice) r.outcome = practiceOutcome(sets[0]?.reps ?? 0, r.exercise.state.method === "bodyweight" ? r.exercise.state.repsPerSet : null);
        const old = replaceLogId ? state.logs.find((l) => l.id === replaceLogId) : undefined;
        const prevWeightKg =
          kind !== "find" ? undefined : old ? old.prevWeightKg ?? null : exercise.state.method === "two-set" ? exercise.state.weightKg : null;
        // The log goes first, under an id fixed per workout and lift, so finishing a workout again after a failed
        // save finds it and never applies progression twice (audit bug C). The exercise state follows.
        await guard(
          need().set("logs", old?.id ?? (workoutId ? workoutLiftLogId(workoutId, exercise.id) : newId("l-")), {
            date,
            kind: "strength",
            createdAt: nowIso(),
            source: "app",
            itemId: item?.id,
            exerciseId: exercise.id,
            exerciseName: exercise.name,
            method: exercise.state.method,
            sessionKind: kind,
            sets,
            outcome: r.outcome,
            ...(practice ? { notCounted: true } : {}),
            prevWeightKg,
            prevState: old?.prevState ?? exercise.state,
            resultState: r.exercise.state,
            allSets,
            workoutId,
            note: note?.trim() || undefined,
          })
        );
        await guard(need().set("exercises", exercise.id, r.exercise as unknown as Record<string, unknown>));
        if (item) {
          // Fixing a find replaces its line (matched on "<name>: found ", so a unit change doesn't matter).
          const results =
            old?.sessionKind === "find"
              ? replaceResultLine(item.results ?? "", findLinePrefix(old.exerciseName ?? exercise.name), r.summary)
              : item.results
                ? `${item.results}\n${r.summary}`
                : r.summary;
          await guard(need().merge("items", item.id, { results, updatedAt: nowIso(), updatedBy: "me" }));
        }
        await activity(`Logged ${r.summary}`);
        return r.outcome;
      },

      logMeal: async (meal, opts) => {
        const id = newId("m-");
        await guard(need().set("logs", id, { source: "app", kind: "meal", ...meal, id, createdAt: nowIso() }));
        const at = nowIso();
        if (opts?.fromFoodId) {
          const f = state.foods.find((x) => x.id === opts.fromFoodId);
          if (f) await guard(need().merge("foods", f.id, { uses: (f.uses ?? 0) + 1, lastUsedAt: at }));
        } else if (opts?.saveAs) {
          const same = state.foods.find((x) => x.name.trim().toLowerCase() === meal.title.trim().toLowerCase());
          const food: Food = {
            id: same?.id ?? newId("f-"),
            name: meal.title.trim(),
            kcal: meal.kcal,
            proteinG: meal.proteinG,
            carbsG: meal.carbsG,
            fatG: meal.fatG,
            uses: (same?.uses ?? 0) + 1,
            lastUsedAt: at,
          };
          await guard(need().set("foods", food.id, food as unknown as Record<string, unknown>));
        }
      },
      removeFood: (id) => guard(need().remove("foods", id)),
      updateFood: (id, patch) => guard(need().merge("foods", id, patch as Record<string, unknown>)),

      saveWorkout: (w) => guard(need().set("workouts", w.id, w as unknown as Record<string, unknown>)),
      discardWorkout: (id) => guard(need().remove("workouts", id)),
      rateWorkout: (id, effort) => guard(need().merge("workouts", id, { effort })),
      painAfterWorkout: (id, pain, site, score) =>
        guard(need().merge("workouts", id, pain === "none" ? { afterPain: pain, afterPainSite: null, afterPainScore: null } : { afterPain: pain, afterPainSite: site ?? null, afterPainScore: score ?? null })),

      finishWorkout: async (w) => {
        const out: { lift: string; outcome: string; bests: string[] }[] = [];
        const original = state.items.find((i) => i.id === w.itemId);
        // logStrength appends each lift's line to the session's results; carry them forward locally,
        // since state won't refresh between lifts inside this loop.
        let item = original;
        let exercises = state.exercises;
        let logs = state.logs;
        // Save the sets as they stand first, so nothing ticked in the last second is lost if a later step fails.
        await guard(need().set("workouts", w.id, w as unknown as Record<string, unknown>));
        for (const b of w.blocks) {
          if (b.type !== "lift") continue;
          const ex = exercises.find((e) => e.id === b.exerciseId);
          const raw = liftResult(b);
          if (!ex || !raw) continue;
          const counted = testCounted(b, raw, ex.state.method === "bodyweight" && ex.state.testedMax != null);
          const res = counted.res;
          // Finished before (a retry after a failed save): don't progress it again. If the log made it but the
          // exercise didn't, put the result state on it now.
          const prior = state.logs.find((l) => l.kind === "strength" && l.workoutId === w.id && l.exerciseId === ex.id);
          if (prior) {
            if (prior.resultState && JSON.stringify(ex.state) === JSON.stringify(prior.prevState)) {
              await guard(need().set("exercises", ex.id, { ...ex, state: prior.resultState } as unknown as Record<string, unknown>));
            }
            out.push({ lift: b.name, outcome: prior.outcome ?? "", bests: [] });
            exercises = exercises.filter((e) => e.id !== ex.id);
            continue;
          }
          const bodyKg = loadsBodyweight(ex) ? latestBodyKg(state.logs) : 0;
          const before = exerciseRecords(logs, ex.id, bodyKg);
          const outcome = await actionsRef.current.logStrength({ exercise: ex, kind: res.kind, sets: res.sets, date: w.date, item, allSets: allDoneSets(b), workoutId: w.id, note: w.note, notCounted: counted.notCounted });
          const lead = [b.light?.why, counted.note].filter(Boolean).join(" ");
          out.push({ lift: b.name, outcome: lead ? `${lead} ${outcome}` : outcome, bests: b.light || counted.notCounted ? [] : newBests(before, b, bodyKg) });
          if (item) {
            const line = summarizeSets(ex.name, res.kind, res.sets, state.settings.weightUnit);
            item = { ...item, results: item.results ? `${item.results}\n${line}` : line };
          }
          // later lifts in the same workout see this one's records
          logs = [...logs, { id: "tmp", date: w.date, kind: "strength", createdAt: nowIso(), source: "app", exerciseId: ex.id, sets: res.sets, allSets: allDoneSets(b) }];
          exercises = exercises.filter((e) => e.id !== ex.id);
        }
        const steps = w.blocks.filter((b) => b.type === "step");
        // Finishers with sets go into the session's results too ("Calf raises 3 × 15 @ 45 lb"); never into progression.
        // A retry after a failed finish finds the line already there and doesn't add it twice.
        const finLines = steps
          .map((b) => (b.type === "step" ? stepSetsLine(b, state.settings.weightUnit) : null))
          .filter((l): l is string => !!l && !(item?.results ?? "").split("\n").includes(l));
        const doneSteps = steps.filter((b) => b.type === "step" && b.done).map((b) => (b.type === "step" ? b.name : ""));
        if (item) {
          if (item.start !== item.end) {
            // multi-day routine (Morning, Evening): done for this day via a log
            if (!state.logs.some((l) => l.itemId === item.id && l.date === w.date))
              await guard(need().set("logs", newId("l-"), { date: w.date, kind: "mobility", itemId: item.id, title: item.title, source: "app", createdAt: nowIso(), updatedAt: nowIso(), workoutId: w.id, note: steps.length ? `${doneSteps.length}/${steps.length} steps` : undefined }));
          } else {
            const results = finLines.length ? [item.results, ...finLines].filter(Boolean).join("\n") : undefined;
            await guard(need().merge("items", item.id, { status: "done", doneAt: nowIso(), updatedAt: nowIso(), updatedBy: "me", ...(results ? { results } : {}) }));
          }
        }
        await guard(need().set("workouts", w.id, { ...w, status: "finished", finishedAt: nowIso() } as unknown as Record<string, unknown>));
        await activity(`Finished ${w.title}${out.length ? `: ${out.map((o) => o.lift).join(", ")}` : ""}`);
        return out;
      },

      saveGarminActivities: async (list) => {
        const known = new Set(state.garmin.map((g) => g.id));
        const fresh = list.filter((g) => !known.has(g.id));
        for (const g of fresh) await guard(need().set("garmin", g.id, g as unknown as Record<string, unknown>));
        return fresh.length;
      },

      saveRecovery: async (days, check) => {
        const known = new Map(state.recovery.map((r) => [r.id, r]));
        let n = 0;
        // Endpoint notes go to their own collection (not loaded by the app), for tracing a missing number.
        if (check) await guard(need().set("garminCheck" as (typeof COLLECTIONS)[number], "recovery", { ...check, at: new Date().toISOString() }));
        for (const d of days) {
          const old = known.get(d.id);
          const same = old && (["sleepH", "sleepScore", "hrvAvg", "hrvWeeklyAvg", "hrvStatus", "restingHr", "steps", "stepGoal", "activeKcal", "totalKcal"] as const).every((k) => old[k] === d[k]);
          if (same) continue;
          await guard(need().set("recovery", d.id, d as unknown as Record<string, unknown>));
          n++;
          // A readiness check saved before Garmin had last night's sleep gets the hours now (the watch syncs late).
          if (d.sleepH) {
            for (const l of state.logs) {
              if (l.kind !== "readiness" || l.date !== d.date || !l.readiness || l.readiness.sleepH != null) continue;
              const sleepH = Math.round(d.sleepH * 2) / 2;
              await guard(need().merge("logs", l.id, { readiness: { ...l.readiness, sleepH, sleepFrom: "garmin" }, title: `${l.title ?? "Readiness"} · ${sleepH} h sleep (from Garmin)`, updatedAt: nowIso() }));
            }
          }
        }
        return n;
      },

      linkGarmin: async (a, target) => {
        const prev = a.linkedTo;
        // undo an earlier link
        if (prev && prev !== "ignored") {
          const w = state.workouts.find((x) => x.id === prev);
          if (w) await guard(need().merge("workouts", w.id, { garmin: null } as unknown as Record<string, unknown>));
        }
        if (!target) {
          await guard(need().merge("garmin", a.id, { linkedTo: null } as unknown as Record<string, unknown>));
          return;
        }
        if (target.ignore) {
          await guard(need().merge("garmin", a.id, { linkedTo: "ignored" }));
          return;
        }
        if (target.workoutId) {
          const link = { activityId: a.activityId, typeKey: a.typeKey, title: a.title, durationMin: a.movingMin ?? a.durationMin, avgHr: a.avgHr, maxHr: a.maxHr, calories: a.calories, startTimeLocal: a.startTimeLocal };
          const w = state.workouts.find((x) => x.id === target.workoutId);
          if (w) await guard(need().merge("workouts", w.id, { garmin: link } as unknown as Record<string, unknown>));
          await guard(need().merge("garmin", a.id, { linkedTo: target.workoutId }));
        }
      },

      saveGoal: (goal) => guard(need().set("goals", goal.id, goal as unknown as Record<string, unknown>)),

      editStrengthSets: async (log, sets) => {
        const ex = state.exercises.find((e) => e.id === log.exerciseId);
        if (!ex || !log.prevState) throw new Error("This entry can't be re-run.");
        const before: Exercise = { ...ex, state: log.prevState };
        const r = applyStrength(before, log.sessionKind ?? "work", sets, state.settings.weightUnit);
        await guard(need().set("exercises", ex.id, r.exercise as unknown as Record<string, unknown>));
        await guard(need().merge("logs", log.id, { sets, outcome: r.outcome, resultState: r.exercise.state, updatedAt: nowIso() } as Record<string, unknown>));
        await activity(`Edited ${r.summary}`);
        return r.outcome;
      },

      markLessonRead: async (lessonId, date, read) => {
        await guard(
          need().update("settings", "app", (cur) => {
            const learn = ((cur?.learn as Settings["learn"]) ?? {}) as NonNullable<Settings["learn"]>;
            const r = { ...(learn.read ?? {}) };
            const a = { ...(learn.assigned ?? {}) };
            if (read) {
              r[lessonId] = date;
              a[date] = lessonId;
            } else {
              delete r[lessonId];
            }
            return { ...DEFAULT_SETTINGS, ...cur, learn: { read: r, assigned: a } };
          })
        );
      },

      applySheetChanges: async (changes) => {
        const bk = need();
        for (const c of changes) {
          if (c.op === "set") await guard(bk.set(c.collection, c.id, { ...c.data, id: c.id }));
          else await guard(bk.merge(c.collection, c.id, c.data));
        }
        const added = changes.filter((c) => c.op === "set").length;
        const edited = changes.length - added;
        await activity(`From the Google Sheet: ${[added ? `${added} new` : "", edited ? `${edited} edited` : ""].filter(Boolean).join(", ")}`);
      },

      saveExercise: async (ex) => {
        const before = state.exercises.find((e) => e.id === ex.id);
        await guard(need().set("exercises", ex.id, ex as unknown as Record<string, unknown>));
        // A method switch changes every session that follows, so it goes in the activity feed (and Claude sees it).
        if (before && before.state.method !== ex.state.method) {
          await activity(`${ex.name}: switched to ${ex.state.method === "two-set" ? "2-Set Method" : "bodyweight"}`);
        }
      },
      removeExercise: (id) => guard(need().remove("exercises", id)),

      // Whole-document write so a field set to undefined (e.g. drive) is really removed.
      // Read-modify-write on the stored doc, one at a time: two quick changes no longer undo each other.
      saveSettings: (patch) => guard(need().update("settings", "app", (cur) => ({ ...DEFAULT_SETTINGS, ...cur, ...patch }))),

      addRequest: async (text) => {
        await guard(need().set("requests", newId("r-"), { text, status: "open", createdAt: nowIso() }));
        await activity(`Asked Claude: ${text.slice(0, 80)}`);
      },

      // Restore adds what's missing and keeps what's here: an older backup's exercise states or settings must not
      // roll progression back under newer logs (audit, Dec 2026); untouched starter data gives way (`rowsToRestore`). Returns how many records were added.
      replaceAll: async (incoming) => {
        const bk = need();
        let added = 0;
        for (const c of COLLECTIONS) {
          const list = c === "settings" ? (incoming.settings ? [incoming.settings] : []) : ((incoming[c] ?? []) as { id: string }[]);
          for (const row of rowsToRestore(c, rows[c] ?? [], list as { id: string }[], state.logs)) {
            await guard(bk.set(c, row.id, row as unknown as Record<string, unknown>));
            added++;
          }
        }
        return added;
      },
    };
  }, [runtime, guard, rows, state.logs, state.settings, state.exercises, state.items, state.foods, state.workouts, state.garmin, state.recovery]);
  actionsRef.current = actions;

  const loading = !runtime || confirmed.size < COLLECTIONS.length && !stale && !error && Object.keys(rows).length < COLLECTIONS.length;

  const value: Ctx = { runtime, state: runtime ? state : EMPTY, loading, stale, error, setError, actions };
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): Ctx {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData outside DataProvider");
  return ctx;
}
