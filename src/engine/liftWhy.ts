/**
 * B1: one plain line under each lift on Today saying why today's numbers are what they are, read from the lift's
 * last log (progression before and after) and the ladder. Rules: docs/barseagle-rules.md, "Why lines".
 */
import type { LogEntry } from "../data/model";
import type { Exercise } from "./types";
import { liftArea, type Ladder } from "./foundation";
import { twoSetTargets } from "./progression";

const LB_PER_KG = 1 / 0.45359237;
const w = (kg: number, unit: "lb" | "kg") => (unit === "lb" ? `${Math.round((kg * LB_PER_KG) / 5) * 5} lb` : `${Math.round(kg * 2) / 2} kg`);

export function liftWhy(ex: Exercise, logs: LogEntry[], date: string, testSession: boolean, ladder: Ladder | null, unit: "lb" | "kg" = "lb"): string {
  const s = ex.state;
  if (ladder?.screened) {
    const a = ladder.areas.find((x) => x.area === liftArea(ex))!;
    if (a.stage === 2 && !testSession) {
      return a.area === "hips" ? "Hips and legs are at Correct: bodyweight, 3 s down, until the retest." : `${a.label} is at Correct: an easier step and 3 s down, until the retest.`;
    }
  }
  if (testSession) return s.method === "bodyweight" ? "Max test: one all-out set sets your working reps." : "Test day: one set to failure at your working weight.";
  if (s.method === "bodyweight" && (s.testedMax == null || s.repsPerSet == null)) return "First a max test: your working sets start from about half of it.";
  if (s.method === "bodyweight" && s.needsRetest) return "4 × 15 done: a harder variation and a new max test.";
  if (s.method === "two-set" && s.weightKg == null) return "Find a weight that goes about 10 reps with 2 left.";

  const last = logs
    .filter((l) => l.kind === "strength" && l.exerciseId === ex.id && l.date < date)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0];
  if (!last) return "";
  if (last.sessionKind === "light") return "Last time was a lighter day, so the numbers held.";
  if (last.sessionKind === "test") return `From your max test of ${last.sets?.[0]?.reps ?? "?"}: about half, in 4 sets.`;
  if (last.sessionKind === "find") return "From the weight you found last time; set 1 goes to failure.";
  const before = last.prevState, after = last.resultState;
  if (s.method === "bodyweight") {
    const lastSet = last.sets?.[last.sets.length - 1];
    const rir = lastSet?.rir;
    if (before?.method === "bodyweight" && after?.method === "bodyweight" && (after.repsPerSet ?? 0) > (before.repsPerSet ?? 0)) {
      return `+1 rep: your last set had ${rir ?? "2+"} left.`;
    }
    return rir != null ? `Same reps: your last set had ${rir} left (2 needed to add a rep).` : "Same reps: the last set didn't leave 2 in reserve.";
  }
  const [t1, t2] = twoSetTargets(!!ex.isPullup, ex.targets);
  const sets = last.sets ?? [];
  if (before?.method === "two-set" && after?.method === "two-set" && (after.weightKg ?? 0) > (before.weightKg ?? 0)) {
    return `Up ${w((after.weightKg ?? 0) - (before.weightKg ?? 0), unit)}: you hit ${t1} and ${t2} last time.`;
  }
  const missed = (sets[0]?.reps ?? 0) < t1 ? `set 1 got ${sets[0]?.reps ?? 0} of ${t1}` : `set 2 got ${sets[1]?.reps ?? 0} of ${t2}`;
  return `Same weight: ${missed}.`;
}
