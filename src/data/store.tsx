import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { applyStrength, findLinePrefix, isEmptyFind, replaceResultLine } from "../engine/session";
import { stateAfterRemovingFind } from "../engine/progression";
import type { Exercise, SessionKind, SetResult } from "../engine/types";
import { connect, dbMessage, type Row, type Runtime } from "./backend";
import { LESSON_PACK, type Lesson } from "./lessons";
import {
  COLLECTIONS,
  DEFAULT_SETTINGS,
  type ActivityEntry,
  type AppState,
  type ClaudeRequest,
  type CollectionName,
  type Food,
  type Goal,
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
  }): Promise<string>;
  /** Log a meal (FU-2). `saveAs` also keeps it as a saved food; `fromFoodId` bumps that food's use count. */
  logMeal(meal: { date: string; title: string; kcal: number; proteinG: number; carbsG?: number; fatG?: number; time?: string; estimate?: LogEntry["estimate"] }, opts?: { saveAs?: boolean; fromFoodId?: string }): Promise<void>;
  removeFood(id: string): Promise<void>;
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
  replaceAll(state: Partial<AppState>): Promise<void>;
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
  lessons: LESSON_PACK,
  goals: [],
};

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
      lessons: rows.lessons?.length ? (rows.lessons as unknown as Lesson[]) : LESSON_PACK,
      goals: (rows.goals ?? []) as unknown as Goal[],
    };
  }, [rows]);

  const guard = useCallback(async <T,>(p: Promise<T>): Promise<T> => {
    try {
      return await p;
    } catch (e) {
      setError(dbMessage(e));
      throw e;
    }
  }, []);

  const actions: Actions = useMemo(() => {
    const b = runtime?.backend;
    const need = () => {
      if (!b) throw new Error("Not connected yet");
      return b;
    };
    const activity = (text: string) =>
      need().set("activity", newId("a-"), { at: nowIso(), who: "me", text }).catch(() => {});

    return {
      updateItem: (id, patch) =>
        guard(need().merge("items", id, { ...patch, updatedAt: nowIso(), updatedBy: "me" })),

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
        // Deleting a "find your weight" log undoes the weight it set (if nothing changed since).
        const log = state.logs.find((l) => l.id === id);
        const ex = log?.exerciseId ? state.exercises.find((e) => e.id === log.exerciseId) : undefined;
        if (log && ex) {
          const next = stateAfterRemovingFind(ex.state, log);
          if (next !== ex.state) await guard(need().set("exercises", ex.id, { ...ex, state: next } as unknown as Record<string, unknown>));
        }
        await guard(need().remove("logs", id));
        // ...and drops its "<name>: found …" line from the session's results.
        const item = log?.sessionKind === "find" && log.itemId ? state.items.find((i) => i.id === log.itemId) : undefined;
        if (item?.results && log?.exerciseName) {
          const results = replaceResultLine(item.results, findLinePrefix(log.exerciseName), null);
          if (results !== item.results) await guard(need().merge("items", item.id, { results, updatedAt: nowIso(), updatedBy: "me" }));
        }
      },

      logStrength: async ({ exercise, kind, sets, date, note, item, replaceLogId }) => {
        // A find with 0 reps or no weight changes nothing: don't write a log, an item result or activity.
        if (isEmptyFind(kind, sets)) return "Nothing saved: enter the weight and the reps you did.";
        const unit = state.settings.weightUnit;
        const r = applyStrength(exercise, kind, sets, unit);
        const old = replaceLogId ? state.logs.find((l) => l.id === replaceLogId) : undefined;
        const prevWeightKg =
          kind !== "find" ? undefined : old ? old.prevWeightKg ?? null : exercise.state.method === "two-set" ? exercise.state.weightKg : null;
        await guard(need().set("exercises", exercise.id, r.exercise as unknown as Record<string, unknown>));
        await guard(
          need().set("logs", old?.id ?? newId("l-"), {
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
            prevWeightKg,
            prevState: old?.prevState ?? exercise.state,
            resultState: r.exercise.state,
            note: note?.trim() || undefined,
          })
        );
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
        const learn = state.settings.learn ?? {};
        const r = { ...(learn.read ?? {}) };
        const a = { ...(learn.assigned ?? {}) };
        if (read) {
          r[lessonId] = date;
          a[date] = lessonId;
        } else {
          delete r[lessonId];
        }
        await guard(need().set("settings", "app", { ...state.settings, learn: { read: r, assigned: a } }));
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

      saveExercise: (ex) => guard(need().set("exercises", ex.id, ex as unknown as Record<string, unknown>)),
      removeExercise: (id) => guard(need().remove("exercises", id)),

      // Whole-document write so a field set to undefined (e.g. drive) is really removed.
      saveSettings: (patch) => guard(need().set("settings", "app", { ...state.settings, ...patch })),

      addRequest: async (text) => {
        await guard(need().set("requests", newId("r-"), { text, status: "open", createdAt: nowIso() }));
        await activity(`Asked Claude: ${text.slice(0, 80)}`);
      },

      replaceAll: async (incoming) => {
        const bk = need();
        for (const c of COLLECTIONS) {
          const list = c === "settings" ? (incoming.settings ? [incoming.settings] : []) : ((incoming[c] ?? []) as { id: string }[]);
          for (const row of list) await guard(bk.set(c, row.id, row as unknown as Record<string, unknown>));
        }
      },
    };
  }, [runtime, guard, state.logs, state.settings, state.exercises, state.items, state.foods]);

  const loading = !runtime || confirmed.size < COLLECTIONS.length && !stale && !error && Object.keys(rows).length < COLLECTIONS.length;

  const value: Ctx = { runtime, state: runtime ? state : EMPTY, loading, stale, error, setError, actions };
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): Ctx {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData outside DataProvider");
  return ctx;
}
