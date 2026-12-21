import { KG_PER_LB, type LogEntry, type PlanItem, type Step } from "../data/model";
import { prescribe } from "./progression";
import type { Exercise, Prescription, SessionKind, SetResult } from "./types";

/**
 * Start workout: one screen for a whole session. Lifts get set rows (warm-ups marked W, then working
 * sets, plus any you add); routine steps get a check box (and a timer for holds). Finishing writes the
 * working sets into the existing progression (one strength log per lift) and keeps every set in the
 * workout record.
 */

export type SetTag = "warmup" | "work" | "extra" | "test" | "find" | "ramp";

export interface WorkoutSet {
  tag: SetTag;
  /** Target reps (or "max" for a test). */
  targetReps?: number;
  /** Suggested weight in kg (plan), editable. */
  weightKg?: number;
  /** What was done. */
  reps?: number;
  doneWeightKg?: number;
  done: boolean;
  rir?: number;
}

export interface WorkoutLift {
  type: "lift";
  exerciseId: string;
  name: string;
  kind: SessionKind;
  method: Exercise["state"]["method"];
  restMinutes: [number, number];
  instruction: string;
  sets: WorkoutSet[];
  /** A lighter day for this lift (readiness, pain or an in-session deload): why, and whether it's a deload. Logged as "light", so the working weight stays. */
  light?: { why: string; deload?: boolean };
  /** A max test's conditions (page review, Dec 18): "rested", "warmup". Both ticked or the result doesn't count. */
  conditions?: string[];
  /** Pain during this lift, 0–10 (engine/foundation liftPain). Above 3 the lift stops and its area drops back to Correct. */
  pain?: number;
  /** Added during the workout (Dec 2026): can be removed while no set is done. */
  added?: boolean;
}

export interface WorkoutStepEntry {
  type: "step";
  id: string;
  name: string;
  section: Step["section"];
  target?: string;
  seconds?: number;
  done: boolean;
  /** Exercise library entry (Correct drills): opens its How sheet. */
  libraryId?: string;
  /**
   * Finisher with sets ("3 × 15+", "4 × 40 m"): logged set by set like a lift (optional weight, reps or metres),
   * kept in the workout record only — finishers never feed progression. `done` turns true when every set is.
   */
  sets?: StepSet[];
  unit?: "reps" | "m";
  restSec?: number;
  /** Added during the workout (Dec 2026): can be removed while no set is done. */
  added?: boolean;
}

export interface StepSet {
  /** Target reps or metres from the plan. */
  target?: number;
  /** What was done (reps or metres). */
  amount?: number;
  weightKg?: number;
  done: boolean;
}

/**
 * Reads sets from a step's target: "3 × 15+ · 2 min rest" → 3 sets of 15 reps, 120 s rest;
 * "4 × 40 m, heavy but unbroken" → 4 sets of 40 m. Null when the target isn't sets × amount.
 */
export function parseStepSets(target?: string): { count: number; amount: number; unit: "reps" | "m"; restSec?: number } | null {
  if (!target) return null;
  const m = target.match(/(\d+)\s*[×x]\s*(\d+)\s*\+?\s*(m\b)?/i);
  if (!m) return null;
  const count = parseInt(m[1], 10);
  if (count < 1 || count > 10) return null;
  const rest = target.match(/(\d+(?:\.\d+)?)\s*(min|s)\b[^,·]*rest|rest[^,·\d]*(\d+(?:\.\d+)?)\s*(min|s)\b/i);
  const restSec = rest ? Math.round(parseFloat(rest[1] ?? rest[3]) * ((rest[2] ?? rest[4]).toLowerCase() === "min" ? 60 : 1)) : undefined;
  return { count, amount: parseInt(m[2], 10), unit: m[3] ? "m" : "reps", ...(restSec ? { restSec } : {}) };
}

/** A finisher step as set rows, when its target reads as sets × amount; any other step stays a check box. */
export function stepEntry(s: Step): WorkoutStepEntry {
  const base: WorkoutStepEntry = { type: "step", id: s.id, name: s.name, section: s.section, target: s.target, seconds: s.seconds, done: false };
  const p = s.section === "finish" ? parseStepSets(s.target) : null;
  if (!p) return base;
  return { ...base, unit: p.unit, ...(p.restSec ? { restSec: p.restSec } : {}), sets: Array.from({ length: p.count }, () => ({ target: p.amount, done: false })) };
}

/** A workout started before finisher sets existed: give its open finisher steps their set rows. */
export function withStepSets(w: Workout): Workout {
  let changed = false;
  const blocks = w.blocks.map((b) => {
    if (b.type !== "step" || b.sets || b.done || b.section !== "finish") return b;
    const e = stepEntry({ id: b.id, name: b.name, section: b.section, target: b.target, seconds: b.seconds });
    if (!e.sets) return b;
    changed = true;
    return e;
  });
  return changed ? { ...w, blocks } : w;
}

/** "Calf raises 3 × 15 @ 45 lb" — what a finisher with sets did, for the session's results. Null if no set is done. */
export function stepSetsLine(b: WorkoutStepEntry, unit: "lb" | "kg"): string | null {
  const done = (b.sets ?? []).filter((x) => x.done);
  if (!done.length) return null;
  const amounts = done.map((x) => x.amount ?? x.target ?? 0);
  const same = amounts.every((a) => a === amounts[0]);
  const what = same ? `${done.length} × ${amounts[0]}${b.unit === "m" ? " m" : ""}` : amounts.join(", ") + (b.unit === "m" ? " m" : "");
  const kg = done.map((x) => x.weightKg).filter((x): x is number => x != null);
  const heaviest = kg.length ? Math.max(...kg) : null;
  const wt = heaviest != null ? ` @ ${Math.round((unit === "lb" ? heaviest / KG_PER_LB : heaviest) * 10) / 10} ${unit}` : "";
  return `${b.name} ${what}${wt}`;
}

export type WorkoutBlock = WorkoutLift | WorkoutStepEntry;

export interface Workout {
  id: string;
  itemId: string;
  date: string;
  title: string;
  area: string;
  status: "active" | "finished";
  startedAt: string;
  finishedAt?: string;
  blocks: WorkoutBlock[];
  note?: string;
  /** Item 2: the Garmin activity attached to this workout. */
  garmin?: GarminLink;
  /** R3: how hard the whole session felt, 0–10 (asked when it finishes). */
  effort?: number;
  /** Asked at the finish (Dec 2026): any pain now. */
  afterPain?: "none" | "niggle" | "pain";
  /** With Niggle or Pain (page review, Dec 17): which pain map site (PAIN_SITES id) and how bad, 0–10. */
  afterPainSite?: string;
  afterPainScore?: number;
}

export interface GarminLink {
  activityId: string;
  typeKey: string;
  title: string;
  durationMin?: number;
  avgHr?: number;
  maxHr?: number;
  calories?: number;
  /** "2026-12-07T06:12:00" as the watch recorded it (kept so the attached card shows when). */
  startTimeLocal?: string;
}

export const workoutId = (itemId: string, date: string) => `${itemId}_${date}`;

/** Sets for one lift from its prescription. A test is one max set; a find is 3 ramp sets + the set you log. */
export function liftSets(p: Prescription): WorkoutSet[] {
  if (p.kind === "test") return [{ tag: "test", done: false }];
  if (p.kind === "find") return [
    { tag: "ramp", targetReps: 8, done: false },
    { tag: "ramp", targetReps: 6, done: false },
    { tag: "ramp", targetReps: 5, done: false },
    { tag: "find", targetReps: p.targetReps, done: false },
  ];
  return [
    ...p.warmups.map((w) => ({ tag: "warmup" as const, targetReps: 6, weightKg: w.weightKg, done: false })),
    ...p.sets.map((s) => ({ tag: "work" as const, targetReps: s.targetReps, weightKg: s.weightKg, done: false })),
  ];
}

export function liftBlock(ex: Exercise, forceTest: boolean): WorkoutLift {
  let p = prescribe(ex);
  if (forceTest && ex.state.method === "bodyweight" && p.kind !== "test") p = { kind: "test", instruction: `One all-out set of ${ex.state.variation}.` };
  return {
    type: "lift",
    exerciseId: ex.id,
    name: ex.name,
    kind: p.kind,
    method: ex.state.method,
    restMinutes: p.kind === "work" ? p.restMinutes : p.kind === "test" ? [4, 4] : [2, 4],
    instruction: p.instruction,
    sets: liftSets(p),
  };
}

/** A new workout for a session: its steps (warm-up / main / finish) around its lifts. */
export function buildWorkout(item: PlanItem, exercises: Exercise[], date: string, now: string, forceTest = false): Workout {
  const steps = item.steps ?? [];
  const toEntry = stepEntry;
  const lifts = exercises.map((e) => liftBlock(e, forceTest));
  const blocks: WorkoutBlock[] = [
    ...steps.filter((s) => s.section === "warmup").map(toEntry),
    ...steps.filter((s) => s.section === "main").map(toEntry),
    ...lifts,
    ...steps.filter((s) => s.section === "finish").map(toEntry),
  ];
  return { id: workoutId(item.id, date), itemId: item.id, date, title: sessionTitle(item), area: item.area, status: "active", startedAt: now, blocks };
}

/** A session's title where it's done: "Legs (gym)" reads "Legs (garage)" when switched to the garage. */
export function sessionTitle(item: PlanItem): string {
  return item.location === "garage" ? item.title.replace(/\bgym\b/i, "garage") : item.title;
}

/** Section a block belongs to (lifts are main work). */
export const sectionOf = (b: WorkoutBlock): Step["section"] => (b.type === "lift" ? "main" : b.section);

/** Done / total, counting lift sets and steps. */
export function progressOf(w: Workout): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const b of w.blocks) {
    if (b.type === "step" && b.sets?.length) {
      total += b.sets.length;
      done += b.sets.filter((x) => x.done).length;
    } else if (b.type === "step") {
      total++;
      if (b.done) done++;
    } else
      for (const s of b.sets) {
        total++;
        if (s.done) done++;
      }
  }
  return { done, total };
}

export const TEST_NOT_COUNTED = "Not counted: rested and same warm-up weren't ticked.";

/**
 * Page review (Dec 18), Workout finish fix 1: a workout max test follows the testing rules. Without Rested and
 * Same warm-up it's marked not counted; if a max is already on record, that max (and its working sets) stays.
 * Returns what to save and the note to put in front of the outcome.
 * Page review (Dec 19): with no max on record, the result still sets starting sets but is saved as practice
 * (`notCounted`): its outcome is `practiceOutcome`, never "New max", and Progress leaves it out.
 */
export function testCounted(b: WorkoutLift, res: { kind: SessionKind; sets: SetResult[] }, hadMax: boolean): { res: { kind: SessionKind; sets: SetResult[] }; note: string | null; notCounted?: true } {
  if (b.kind !== "test" || res.kind !== "test") return { res, note: null };
  const c = b.conditions ?? [];
  if (c.includes("rested") && c.includes("warmup")) return { res, note: null };
  if (hadMax) return { res: { kind: "light", sets: res.sets }, note: `${TEST_NOT_COUNTED} Your last max stays.` };
  return { res, note: null, notCounted: true };
}

/** An uncounted first max: "Practice max 12, not counted. Starting sets 4 × 6 until a rested retest." */
export function practiceOutcome(max: number, repsPerSet: number | null): string {
  return `Practice max ${max}, not counted.${repsPerSet ? ` Starting sets 4 × ${repsPerSet} until a rested retest.` : ""}`;
}

/**
 * What one lift saves into progression when the workout finishes, or null if nothing that counts was done.
 * test → the max set; find → the logged (find) set; work → the working sets in order (extras only for the record).
 */
export function liftResult(b: WorkoutLift): { kind: SessionKind; sets: SetResult[] } | null {
  const done = b.sets.filter((s) => s.done && (s.reps ?? 0) > 0);
  if (b.kind === "test") {
    const t = done.find((s) => s.tag === "test");
    // A held test (no foundation check yet) is practice: logged light, so it sets no working sets.
    return t ? { kind: b.light ? "light" : "test", sets: [{ reps: t.reps! }] } : null;
  }
  if (b.kind === "find") {
    const f = done.find((s) => s.tag === "find" && (s.doneWeightKg ?? s.weightKg ?? 0) > 0);
    return f ? { kind: "find", sets: [{ reps: f.reps!, weightKg: f.doneWeightKg ?? f.weightKg, rir: 2 }] } : null;
  }
  const work = b.sets.filter((s) => s.tag === "work");
  if (!work.some((s) => s.done)) return null;
  if (b.light) {
    const sets = work.filter((s) => s.done && (s.reps ?? 0) > 0).map((s) => ({ reps: s.reps!, weightKg: b.method === "two-set" ? s.doneWeightKg ?? s.weightKg : undefined, rir: s.rir }));
    return sets.length ? { kind: "light", sets } : null;
  }
  // Progression needs every working set; an unchecked one counts as 0 reps (missed).
  return {
    kind: "work",
    sets: work.map((s) => ({
      reps: s.done ? s.reps ?? 0 : 0,
      weightKg: b.method === "two-set" ? s.doneWeightKg ?? s.weightKg : undefined,
      // Progression reads the last Bodyweight set's RIR; when it isn't tapped it stays unset, so the engine counts
      // reps done past the target as reserve (docs/barseagle-rules.md). Other RIRs are kept for review (R7).
      rir: s.done ? s.rir : undefined,
    })),
  };
}

/** Every done set of a lift, for the record (warm-ups and extras included). */
export function allDoneSets(b: WorkoutLift): (SetResult & { tag: SetTag })[] {
  return b.sets.filter((s) => s.done && (s.reps ?? 0) > 0).map((s) => ({ tag: s.tag, reps: s.reps!, weightKg: s.doneWeightKg ?? s.weightKg, ...(s.rir != null ? { rir: s.rir } : {}) }));
}

// ---------- records ----------

/** Estimated one-rep max (Epley); bodyweight sets have none. */
export const e1rm = (kg: number, reps: number) => Math.round(kg * (1 + reps / 30) * 10) / 10;

/** Epley is only trusted up to 12 reps: a 15-rep back-off set would inflate the estimate. */
export const E1RM_MAX_REPS = 12;

/** Lifts where the weight is added to your body (weighted pull-ups and dips): their 1RM counts body weight too. */
export function loadsBodyweight(ex: { id: string; isPullup?: boolean; name?: string }): boolean {
  return !!ex.isPullup || /\b(dip|dips|pull-?ups?|chin-?ups?)\b/i.test(`${ex.id} ${ex.name ?? ""}`);
}

export interface Records {
  /** Heaviest weight lifted (any reps), with reps. */
  heaviest?: { weightKg: number; reps: number; date: string };
  /** Best estimated 1RM. */
  best1rm?: { value: number; weightKg: number; reps: number; date: string };
  /** Most reps in one set (bodyweight). */
  mostReps?: { reps: number; date: string };
}

/**
 * Bests for an exercise across its strength logs (working and recorded extra sets). `bodyKg`: body weight to add
 * to the estimated 1RM for weighted pull-ups and dips (0 otherwise).
 */
export function exerciseRecords(logs: LogEntry[], exerciseId: string, bodyKg = 0): Records {
  const r: Records = {};
  for (const l of logs) {
    if (l.kind !== "strength" || l.exerciseId !== exerciseId) continue;
    const sets = [...(l.sets ?? []), ...(l.allSets ?? []).filter((s) => s.tag !== "warmup" && s.tag !== "ramp")];
    for (const s of sets) {
      if (!s.reps) continue;
      if (s.weightKg) {
        if (!r.heaviest || s.weightKg > r.heaviest.weightKg || (s.weightKg === r.heaviest.weightKg && s.reps > r.heaviest.reps))
          r.heaviest = { weightKg: s.weightKg, reps: s.reps, date: l.date };
        if (s.reps <= E1RM_MAX_REPS) {
          const v = e1rm(s.weightKg + bodyKg, s.reps);
          if (!r.best1rm || v > r.best1rm.value) r.best1rm = { value: v, weightKg: s.weightKg, reps: s.reps, date: l.date };
        }
      } else if (!r.mostReps || s.reps > r.mostReps.reps) r.mostReps = { reps: s.reps, date: l.date };
    }
  }
  return r;
}

/** Latest weigh-in in kg (weights are stored in lb), or 0 with none. */
export function latestBodyKg(logs: LogEntry[]): number {
  const w = logs.filter((l) => l.kind === "weigh-in" && l.weightLb).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0];
  return w?.weightLb ? Math.round(w.weightLb * 0.45359237 * 10) / 10 : 0;
}

/** New bests a finished lift sets, compared with the records before it. */
export function newBests(before: Records, b: WorkoutLift, bodyKg = 0): string[] {
  // The first time you log a lift there's nothing to beat yet.
  if (!before.heaviest && !before.best1rm && !before.mostReps) return [];
  const out: string[] = [];
  const sets = allDoneSets(b).filter((s) => s.tag !== "warmup" && s.tag !== "ramp");
  for (const s of sets) {
    if (s.weightKg) {
      if (!before.heaviest || s.weightKg > before.heaviest.weightKg) out.push("heaviest");
      if (s.reps <= E1RM_MAX_REPS && (!before.best1rm || e1rm(s.weightKg + bodyKg, s.reps) > before.best1rm.value)) out.push("e1rm");
    } else if (!before.mostReps || s.reps > before.mostReps.reps) out.push("reps");
  }
  return [...new Set(out)];
}

/** The previous session's sets for this lift, for the "Previous" column (working sets first). */
export function previousSets(logs: LogEntry[], exerciseId: string, beforeDate: string): SetResult[] {
  const last = logs
    .filter((l) => l.kind === "strength" && l.exerciseId === exerciseId && l.date < beforeDate)
    .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))[0];
  if (!last) return [];
  return last.allSets?.length ? last.allSets : last.sets ?? [];
}

// ---------- Runner helpers ----------

export interface NextUp {
  /** Index into w.blocks. */
  block: number;
  /** Set index for a lift. */
  set?: number;
}

const SECTION_ORDER: Step["section"][] = ["warmup", "main", "finish"];

/** The first thing not done yet, in the order the runner shows it (warm up, main, finish). */
export function nextUp(w: Workout): NextUp | null {
  for (const sec of SECTION_ORDER) {
    for (let i = 0; i < w.blocks.length; i++) {
      const b = w.blocks[i];
      if (sectionOf(b) !== sec) continue;
      if (b.type === "step" && b.sets?.length) {
        const si = b.sets.findIndex((x) => !x.done);
        if (si >= 0) return { block: i, set: si };
      } else if (b.type === "step") {
        if (!b.done) return { block: i };
      } else {
        const si = b.sets.findIndex((s) => !s.done);
        if (si >= 0) return { block: i, set: si };
      }
    }
  }
  return null;
}

/** One plate step up or down (5 lb or 2.5 kg in the lifter's unit), snapped to the step; returns kg. */
export function nudgeWeightKg(kg: number | undefined, unit: "lb" | "kg", dir: 1 | -1): number {
  const step = unit === "lb" ? 5 : 2.5;
  const shown = kg == null ? 0 : unit === "lb" ? kg / KG_PER_LB : kg;
  const next = Math.max(0, Math.round(shown / step) * step + dir * step);
  return Math.round((unit === "lb" ? next * KG_PER_LB : next) * 100) / 100;
}

/**
 * Planned weights rounded to what the gym loads in the user's unit: 5 lb steps, or 0.5 kg. Done weights and
 * the exercise's own working weight are untouched; this only changes what each set suggests.
 */
export function roundPlanToUnit(w: Workout, unit: "lb" | "kg"): Workout {
  const r = (kg: number | undefined) =>
    kg == null ? kg : unit === "lb" ? Math.round(Math.round(kg / KG_PER_LB / 5) * 5 * KG_PER_LB * 100) / 100 : Math.round(kg * 2) / 2;
  return { ...w, blocks: w.blocks.map((b) => (b.type === "lift" ? { ...b, sets: b.sets.map((s) => ({ ...s, weightKg: r(s.weightKg) })) } : b)) };
}

/**
 * Today's one-line prescription for a lift, read from the same (readiness-adjusted, unit-rounded) workout that
 * Start workout opens, so the card and the workout never show different weights.
 */
export function liftLine(b: WorkoutLift, unit: "lb" | "kg"): string {
  if (b.kind === "test") return "max test";
  if (b.kind === "find") return "find your weight";
  const work = b.sets.filter((s) => s.tag === "work");
  if (!work.length) return "";
  const show = (kg: number) => (unit === "lb" ? String(Math.round(kg / 0.45359237)) : String(Math.round(kg * 2) / 2));
  const line =
    work.some((s) => s.weightKg != null)
      ? work.map((s, i) => `${s.weightKg != null ? `${show(s.weightKg)}${i === 0 ? ` ${unit}` : ""} × ` : ""}${s.targetReps ?? ""}`).join(" · ")
      : `${work.length} × ${work[0].targetReps ?? ""}`;
  return b.light ? `${line} · lighter today` : line;
}

/**
 * Workouts left open on a past day (Dec 2026: three routines sat "in progress" for days). Nothing done → discard;
 * a routine (no lifts) with at least half its steps done → finish it as done that day; less than half → discard;
 * a workout with lifts done stays open, so you can still finish it and its progression isn't guessed.
 */
export function staleWorkouts(workouts: Workout[], today: string): { discard: string[]; finish: Workout[] } {
  const out = { discard: [] as string[], finish: [] as Workout[] };
  for (const w of workouts) {
    if (w.status !== "active" || w.date >= today) continue;
    const lifts = w.blocks.filter((b): b is WorkoutLift => b.type === "lift");
    const liftsTouched = lifts.some((b) => b.sets.some((s) => s.done));
    if (liftsTouched) continue;
    const steps = w.blocks.filter((b) => b.type === "step");
    const done = steps.filter((b) => b.type === "step" && b.done).length;
    if (!lifts.length && steps.length && done * 2 >= steps.length) out.finish.push(w);
    else out.discard.push(w.id);
  }
  return out;
}
