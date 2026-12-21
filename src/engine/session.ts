import { applyBodyweightTest, applyFoundWeight, backoffWeight, progressBodyweight, progressTwoSet, twoSetTargets } from "./progression";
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
    { id: "pullups", name: "Pull-ups", movement: "pull", isPullup: true, qualities: ["strength", "gymnastics"], state: untested("Strict pull-up") },
    { id: "dips", name: "Dips", movement: "push", qualities: ["strength", "gymnastics"], state: untested("Ring or bar dip") },
    { id: "pushups", name: "Push-ups", movement: "push", qualities: ["strength"], state: untested("Push-up") },
    { id: "squats", name: "Squats", movement: "legs", qualities: ["strength"], state: untested("Bodyweight squat") },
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
const LB_PER_KG = 1 / 0.45359237;
/** Stored kg → the user's unit, for outcome text. */
export function weightText(kg: number, unit: "lb" | "kg" = "kg"): string {
  return unit === "lb" ? `${Math.round(kg * LB_PER_KG)} lb` : `${Math.round(kg * 2) / 2} kg`;
}

export function applyStrength(ex: Exercise, kind: SessionKind, sets: SetResult[], unit: "lb" | "kg" = "kg"): StrengthResult {
  let state = ex.state;
  let outcome: string;

  if (kind === "find") {
    if (ex.state.method !== "two-set") throw new Error("Finding a weight applies to 2-Set exercises.");
    state = applyFoundWeight(ex.state, sets);
    outcome =
      state.method === "two-set" && state.weightKg != null
        ? `Working weight set: ${weightText(state.weightKg, unit)}. Next time set 1 goes to failure.`
        : "No weight logged yet.";
  } else if (kind === "test") {
    if (ex.state.method !== "bodyweight") throw new Error("Tests apply to Bodyweight Method exercises.");
    const max = sets[0]?.reps ?? 0;
    const next = applyBodyweightTest(ex.state, max);
    state = next;
    outcome = `New max ${max}. Working sets: 4 × ${next.repsPerSet}.`;
  } else if (kind === "light") {
    outcome =
      ex.state.method === "two-set" && ex.state.weightKg != null
        ? `Lighter day logged. Working weight stays ${weightText(ex.state.weightKg, unit)}.`
        : "Lighter day logged. Same prescription next time.";
  } else if (ex.state.method === "bodyweight") {
    const r = progressBodyweight(ex.state, sets);
    state = r.state;
    outcome = OUTCOME_TEXT[r.outcome];
  } else {
    const r = progressTwoSet(ex.state, !!ex.isPullup, sets, ex.targets);
    state = r.state;
    outcome =
      r.outcome === "add-weight" && r.state.weightKg != null ? `Both targets hit: next time ${weightText(r.state.weightKg, unit)}.` : OUTCOME_TEXT.repeat;
  }

  return { exercise: { ...ex, state }, outcome, summary: summarizeSets(ex.name, kind, sets, unit) };
}

/** A "find your weight" entry with no set that has both reps and a weight: nothing to log. */
export function isEmptyFind(kind: SessionKind, sets: SetResult[]): boolean {
  return kind === "find" && !sets.some((s) => s.reps > 0 && (s.weightKg ?? 0) > 0);
}

/** The short "done today" line for a logged lift: "10 × 90 lb · working weight set" for a find, else the outcome. */
export function doneSummary(kind: SessionKind | undefined, sets: SetResult[], outcome: string, unit: "lb" | "kg" = "kg"): string {
  if (kind === "find") {
    const s = sets.find((x) => x.reps > 0 && (x.weightKg ?? 0) > 0);
    if (s) return `${s.reps} × ${weightText(s.weightKg as number, unit)} · working weight set`;
  }
  return outcome;
}

/** The next strength session after `afterDate` (YYYY-MM-DD) that includes this exercise. */
export function nextSessionFor<T extends { start: string; title: string; kind: string; area?: string; exercises?: string[] }>(
  items: T[],
  exercises: Exercise[],
  exerciseId: string,
  afterDate: string
): T | undefined {
  return items
    .filter((i) => i.kind === "session" && (i.area == null || i.area === "Strength") && i.start > afterDate)
    .sort((a, b) => a.start.localeCompare(b.start))
    .find((i) => exercisesForSession(i.title, exercises, i.exercises).some((e) => e.id === exerciseId));
}

/** The start of a find's line in an item's results ("Hack squat: found …"), whatever unit it was written in. */
export function findLinePrefix(exerciseName: string): string {
  return `${exerciseName}: found `;
}

/**
 * Replace the last results line starting with `prefix` by `line` (append when there is none),
 * or remove that line when `line` is null.
 */
export function replaceResultLine(results: string, prefix: string, line: string | null): string {
  const lines = results ? results.split("\n") : [];
  let at = -1;
  lines.forEach((l, i) => {
    if (l.startsWith(prefix)) at = i;
  });
  if (line == null) {
    if (at >= 0) lines.splice(at, 1);
  } else if (at >= 0) lines[at] = line;
  else lines.push(line);
  return lines.join("\n");
}

export function summarizeSets(name: string, kind: SessionKind, sets: SetResult[], unit: "lb" | "kg" = "kg"): string {
  if (kind === "test") return `${name}: max ${sets[0]?.reps ?? 0}`;
  if (kind === "light") return `${name} (lighter): ${sets.map((s) => (s.weightKg ? `${s.reps} @ ${weightText(s.weightKg, unit)}` : `${s.reps}`)).join(", ")}`;
  if (kind === "find") return `${name}: found ${sets.map((s) => `${s.reps} @ ${weightText(s.weightKg ?? 0, unit)}`).join(", ")}`;
  const body = sets.map((s) => (s.weightKg ? `${s.reps} @ ${weightText(s.weightKg, unit)}` : `${s.reps}`)).join(", ");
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
  // An explicit list sets the order too (the plan's lift order), skipping ids that don't exist.
  if (explicit?.length) return explicit.flatMap((id) => exercises.filter((e) => e.id === id).slice(0, 1));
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

/**
 * The short "today" line for a lift on Today's session card: what the workout will ask for.
 * A test session forces a max test only on Bodyweight lifts (2-Set lifts keep finding or working their weight).
 */
export function liftPlanLine(ex: Exercise, testSession: boolean, unit: "lb" | "kg" = "kg"): string {
  const s = ex.state;
  if (s.method === "bodyweight") {
    if (testSession || s.testedMax == null || s.repsPerSet == null || s.needsRetest) return "max test";
    return `4 × ${s.repsPerSet}`;
  }
  if (s.weightKg == null) return "find your weight";
  const [t1, t2] = twoSetTargets(!!ex.isPullup, ex.targets);
  // Prescriptions show what a gym loads: 5 lb steps (or 0.5 kg), the same as Start workout.
  const show = (kg: number) => (unit === "lb" ? String(Math.round(kg * LB_PER_KG / 5) * 5) : String(Math.round(kg * 2) / 2));
  return `${show(s.weightKg)} ${unit} × ${t1} · ${show(backoffWeight(s.weightKg))} × ${t2}`;
}
