import type { LogEntry } from "../data/model";
import { twoSetTargets } from "./progression";
import type { Exercise } from "./types";

/**
 * Stalls and drops on 2-Set lifts (audit R7), with the Barseagle deload sizes:
 * stalled (3 sessions in a row at the same weight, set 1 short of target) → 5–7.5 kg lighter for a session;
 * dropped (set 1 down 3+ reps from the session before at the same or a lighter weight) → 10–12.5 kg lighter.
 * Lighter days ("light") are left out: they're meant to be lighter.
 */

export interface Stall {
  kind: "stalled" | "dropped";
  line: string;
  kgOff: [number, number];
}

export function stallFor(logs: LogEntry[], ex: Exercise): Stall | null {
  if (ex.state.method !== "two-set") return null;
  const [t1] = twoSetTargets(!!ex.isPullup, ex.targets);
  const work = logs
    .filter((l) => l.kind === "strength" && l.exerciseId === ex.id && (l.sessionKind ?? "work") === "work" && (l.sets?.length ?? 0) > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  if (work.length < 2) return null;
  const set1 = (l: LogEntry) => l.sets![0];
  const [prev, last] = work.slice(-2);
  const lw = set1(last).weightKg ?? 0;
  const pw = set1(prev).weightKg ?? 0;
  if (lw <= pw && set1(last).reps <= set1(prev).reps - 3) {
    return { kind: "dropped", kgOff: [10, 12.5], line: `Set 1 dropped from ${set1(prev).reps} to ${set1(last).reps} reps. Deload next time: 10–12.5 kg lighter, then build back.` };
  }
  const recent = work.slice(-3);
  if (recent.length === 3 && recent.every((l) => (set1(l).weightKg ?? 0) === lw && set1(l).reps < t1)) {
    return { kind: "stalled", kgOff: [5, 7.5], line: `Same weight 3 sessions without hitting ${t1} on set 1. Deload next time: 5–7.5 kg lighter, then build back.` };
  }
  return null;
}
