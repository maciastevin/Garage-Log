import { DEFAULT_SETTINGS, type LogEntry, type Settings } from "../data/model";
import { defaultExercises } from "./session";
import type { Exercise } from "./types";

/**
 * What a restore writes. It adds what's missing and keeps what's here, so an older backup never rolls back newer
 * progress. The one exception is the starter data a fresh browser makes for itself: an exercise nobody has logged
 * or changed, and settings nobody has changed, give way to the backup's.
 */
const same = (a: unknown, b: unknown): boolean => {
  const sorted = (v: unknown): unknown =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined).sort(([x], [y]) => x.localeCompare(y)).map(([k, x]) => [k, sorted(x)]))
      : Array.isArray(v) ? v.map(sorted) : v;
  return JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
};

export function untouchedExercise(ex: Exercise, logs: LogEntry[]): boolean {
  const starter = defaultExercises().find((e) => e.id === ex.id);
  return !!starter && same(ex, starter) && !logs.some((l) => l.exerciseId === ex.id);
}

export const untouchedSettings = (s: Partial<Settings>): boolean => same({ ...s, id: "app" }, DEFAULT_SETTINGS);

/** Rows of one collection to write, given what's stored now (`logs` = the logs stored before the restore). */
export function rowsToRestore<T extends { id: string }>(collection: string, current: { id: string }[], incoming: T[], logs: LogEntry[]): T[] {
  const have = new Map(current.map((r) => [r.id, r]));
  return incoming.filter((row) => {
    const mine = have.get(row.id);
    if (!mine) return true;
    if (same(mine, row)) return false;
    if (collection === "exercises") return untouchedExercise(mine as Exercise, logs);
    if (collection === "settings") return untouchedSettings(mine as Partial<Settings>);
    return false;
  });
}

/** Starter lifts a plan names that don't exist yet: Claude's database starts empty, unlike a new browser. */
export function missingStarterLifts(items: { exercises?: string[] }[], exercises: Exercise[]): Exercise[] {
  const named = new Set(items.flatMap((i) => i.exercises ?? []));
  return defaultExercises().filter((e) => named.has(e.id) && !exercises.some((x) => x.id === e.id));
}
