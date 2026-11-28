import { applyBodyweightTest, progressBodyweight, progressTwoSet } from "./progression";
import type { Exercise, Movement, SessionKind, SetResult } from "./types";

export function defaultExercises(): Exercise[] {
  const untested = (variation: string) => ({
    method: "bodyweight" as const,
    variation,
    testedMax: null,
    repsPerSet: null,
    needsRetest: false,
  });
  return [
    { id: "pullups", name: "Pull-ups", movement: "pull", isPullup: true, state: untested("Strict pull-up") },
    { id: "dips", name: "Dips", movement: "push", state: untested("Ring or bar dip") },
    { id: "pushups", name: "Push-ups", movement: "push", state: untested("Push-up") },
    { id: "squats", name: "Squats", movement: "legs", state: untested("Bodyweight squat") },
  ];
}

const OUTCOME_TEXT: Record<string, string> = {
  "add-rep": "Progress: +1 rep per set next time.",
  repeat: "Same prescription next time.",
  "advance-variation": "4×15 done: move to a harder variation and re-test.",
};

export interface StrengthResult {
  exercise: Exercise;
  outcome: string;
  /** One-line summary for the plan item's results text. */
  summary: string;
}

/** Apply a logged strength session to an exercise using the Barseagle rules. Pure. */
export function applyStrength(ex: Exercise, kind: SessionKind, sets: SetResult[]): StrengthResult {
  let state = ex.state;
  let outcome: string;

  if (kind === "test") {
    if (ex.state.method !== "bodyweight") throw new Error("Tests apply to Bodyweight Method exercises.");
    const max = sets[0]?.reps ?? 0;
    const next = applyBodyweightTest(ex.state, max);
    state = next;
    outcome = `New max ${max}. Working sets: 4 × ${next.repsPerSet}.`;
  } else if (ex.state.method === "bodyweight") {
    const r = progressBodyweight(ex.state, sets);
    state = r.state;
    outcome = OUTCOME_TEXT[r.outcome];
  } else {
    const r = progressTwoSet(ex.state, !!ex.isPullup, sets);
    state = r.state;
    outcome =
      r.outcome === "add-weight" ? `Both targets hit: next time ${r.state.weightKg} kg.` : OUTCOME_TEXT.repeat;
  }

  return { exercise: { ...ex, state }, outcome, summary: summarizeSets(ex.name, kind, sets) };
}

export function summarizeSets(name: string, kind: SessionKind, sets: SetResult[]): string {
  if (kind === "test") return `${name}: max ${sets[0]?.reps ?? 0}`;
  const body = sets.map((s) => (s.weightKg ? `${s.reps}@${s.weightKg}kg` : `${s.reps}`)).join(", ");
  const last = sets[sets.length - 1];
  return `${name}: ${body}${last?.rir != null ? ` (RIR ${last.rir})` : ""}`;
}

/**
 * Which exercises a plan session covers. Uses the item's explicit list when set,
 * otherwise reads the title: pull / push / dip / leg / squat.
 */
export function exercisesForSession(
  title: string,
  exercises: Exercise[],
  explicit?: string[]
): Exercise[] {
  if (explicit?.length) return exercises.filter((e) => explicit.includes(e.id));
  const t = title.toLowerCase();
  const wanted = new Set<Movement>();
  if (/pull/.test(t)) wanted.add("pull");
  if (/push|dip/.test(t)) wanted.add("push");
  if (/leg|squat|lunge|pistol/.test(t)) wanted.add("legs");
  return exercises.filter((e) => wanted.has(e.movement));
}

/** A max-test session prescribes tests even for exercises that already have a max. */
export function isTestSession(title: string): boolean {
  return /\btest\b|max test|re-test/i.test(title);
}
