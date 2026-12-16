/**
 * Adding an exercise to a session, before or during the workout (Dec 2026, Tevin: "I need to be able to add
 * exercise during a workout and before a workout easily").
 *
 * Two kinds of add:
 * - a lift from the exercise list (or a new one): it runs like any lift and feeds progression;
 * - a quick add, "Bicep curls 3 × 10": logged set by set (optional weight), kept in the session's results,
 *   never in progression — the same as a finisher with sets.
 */
import type { PlanItem, Step } from "../data/model";
import type { Exercise } from "./types";
import { liftBlock, roundPlanToUnit, sectionOf, type Workout, type WorkoutBlock, type WorkoutLift, type WorkoutStepEntry } from "./workout";
import { withLadder, type Ladder } from "./foundation";
import { applyAdvice, type Advice } from "./readiness";

export const QUICK_SETS = [2, 3, 4, 5] as const;
export const QUICK_REST_SEC = 60;

/** Exercises matching what was typed (any word start or anywhere in the name), skipping ones already in. */
export function searchExercises(all: Exercise[], query: string, exclude: string[] = []): Exercise[] {
  const q = query.trim().toLowerCase();
  const left = all.filter((e) => !exclude.includes(e.id));
  if (!q) return [...left].sort((a, b) => a.name.localeCompare(b.name));
  const score = (e: Exercise) => {
    const n = e.name.toLowerCase();
    if (n.startsWith(q)) return 0;
    if (n.split(/[^a-z0-9]+/).some((w) => w.startsWith(q))) return 1;
    return n.includes(q) ? 2 : 3;
  };
  return left
    .map((e) => ({ e, s: score(e) }))
    .filter((x) => x.s < 3)
    .sort((a, b) => a.s - b.s || a.e.name.localeCompare(b.e.name))
    .map((x) => x.e);
}

/** Sets 1–10 and reps 1–100, or null when the numbers can't be used. */
export function quickSets(sets: number, reps: number): { sets: number; reps: number } | null {
  if (!Number.isInteger(sets) || !Number.isInteger(reps)) return null;
  if (sets < 1 || sets > 10 || reps < 1 || reps > 100) return null;
  return { sets, reps };
}

export const quickTarget = (sets: number, reps: number) => `${sets} × ${reps}`;

/** A quick add as a workout block: sets with target reps, optional weight, 60 s rest. */
export function quickStepBlock(name: string, sets: number, reps: number, id: string): WorkoutStepEntry {
  return {
    type: "step",
    id,
    name: name.trim(),
    section: "main",
    target: quickTarget(sets, reps),
    done: false,
    sets: Array.from({ length: sets }, () => ({ target: reps, done: false })),
    unit: "reps",
    restSec: QUICK_REST_SEC,
    added: true,
  };
}

/** Where an added block goes: right after the last lift, else before the finisher, else at the end. */
export function insertAfterLifts(w: Workout, block: WorkoutBlock): Workout {
  const blocks = [...w.blocks];
  let at = -1;
  blocks.forEach((b, i) => {
    if (b.type === "lift" || (b.type === "step" && b.added)) at = i;
  });
  if (at < 0) {
    const firstFinish = blocks.findIndex((b) => sectionOf(b) === "finish");
    at = firstFinish < 0 ? blocks.length - 1 : firstFinish - 1;
  }
  blocks.splice(at + 1, 0, block);
  return { ...w, blocks };
}

/** An added block can come out again while nothing in it is done. */
export function canRemove(b: WorkoutBlock): boolean {
  if (!b.added) return false;
  if (b.type === "lift") return !b.sets.some((s) => s.done);
  return !b.done && !(b.sets ?? []).some((s) => s.done);
}

/** Plan patch: the session's lifts (as they show now) plus one more. */
export function planWithLift(current: string[], exerciseId: string): Partial<PlanItem> {
  return { exercises: current.includes(exerciseId) ? current : [...current, exerciseId] };
}

/** Plan patch: a quick add as a finisher step with sets ("3 × 10"), so Start workout logs it set by set. */
export function planWithQuickStep(item: PlanItem, name: string, sets: number, reps: number, id: string): Partial<PlanItem> {
  const step: Step = { id, name: name.trim(), section: "finish", target: quickTarget(sets, reps), added: true };
  return { steps: [...(item.steps ?? []), step] };
}

/** The lift ids already in a workout (so the list doesn't offer them twice). */
export const liftIds = (w: { blocks: WorkoutBlock[] }) => w.blocks.filter((b): b is WorkoutLift => b.type === "lift").map((b) => b.exerciseId);

/**
 * A lift added to a workout, set up the same way Start workout sets up planned lifts: the ladder, the day's
 * readiness or lighter sessions, and weights rounded to the user's unit.
 */
export function preparedLift(w: Workout, ex: Exercise, ladder: Ladder, advice: Advice | null, unit: "lb" | "kg"): WorkoutLift {
  const mini: Workout = { ...w, blocks: [liftBlock(ex, false)] };
  const out = roundPlanToUnit(applyAdvice(withLadder(mini, ladder, [ex]), advice, [ex], unit), unit);
  const b = out.blocks.find((x): x is WorkoutLift => x.type === "lift")!;
  return { ...b, added: true };
}
