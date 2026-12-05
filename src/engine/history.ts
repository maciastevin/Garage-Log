import type { LogEntry } from "../data/model";
import { addDays, weekStart } from "./dates";
import type { Workout } from "./workout";

export interface GridDay {
  date: string;
  /** Training minutes: runs and finished workouts by their time, other lifts by their sets (`liftMinutes`), mobility at a flat estimate. */
  minutes: number;
  /** Training entries that day (strength lifts, runs, mobility). */
  count: number;
  future: boolean;
}

export interface GridWeek {
  start: string;
  days: GridDay[];
  minutes: number;
  /** Days with any training. */
  activeDays: number;
}

const FLAT: Partial<Record<LogEntry["kind"], number>> = { strength: 10, mobility: 15, run: 30 };

/**
 * A lift logged outside a workout has no clock: about 3 minutes per set (the set plus most of its rest),
 * at least 5. With no sets recorded, the flat 10.
 */
export function liftMinutes(l: LogEntry): number {
  const n = l.sets?.length ?? 0;
  return n ? Math.max(5, n * 3) : FLAT.strength!;
}

/** Strava-style history: the last `weeks` Mon–Sun rows, newest first. */
export function weekGrid(logs: LogEntry[], workouts: Workout[], today: string, weeks = 8): GridWeek[] {
  const byDay = new Map<string, { minutes: number; count: number }>();
  const add = (d: string, minutes: number, count: number) => {
    const v = byDay.get(d) ?? { minutes: 0, count: 0 };
    byDay.set(d, { minutes: v.minutes + minutes, count: v.count + count });
  };
  const timed = new Set<string>();
  for (const w of workouts) {
    if (w.status !== "finished" || !w.finishedAt) continue;
    const mins = Math.max(1, Math.round((Date.parse(w.finishedAt) - Date.parse(w.startedAt)) / 60000));
    add(w.date, mins, 0);
    timed.add(w.id);
  }
  for (const l of logs) {
    const flat = FLAT[l.kind];
    if (flat == null) continue;
    // A workout's own lifts are already timed by the workout.
    const mins = l.kind === "run" && l.durationMin ? l.durationMin : l.workoutId && timed.has(l.workoutId) ? 0 : l.kind === "strength" ? liftMinutes(l) : flat;
    add(l.date, mins, 1);
  }
  const first = weekStart(today);
  return Array.from({ length: weeks }, (_, k) => {
    const start = addDays(first, -7 * k);
    const days = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(start, i);
      const v = byDay.get(date) ?? { minutes: 0, count: 0 };
      return { date, minutes: Math.round(v.minutes), count: v.count, future: date > today };
    });
    return { start, days, minutes: days.reduce((s, d) => s + d.minutes, 0), activeDays: days.filter((d) => d.count > 0 || d.minutes > 0).length };
  });
}

/** Dot size class 0–3 from training minutes. */
export function dotSize(minutes: number): 0 | 1 | 2 | 3 {
  if (minutes <= 0) return 0;
  if (minutes < 25) return 1;
  if (minutes < 55) return 2;
  return 3;
}

/** Entries grouped by date, newest day first; within a day, newest first. */
export function groupByDay(logs: LogEntry[]): { date: string; logs: LogEntry[] }[] {
  const sorted = [...logs].sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt));
  const out: { date: string; logs: LogEntry[] }[] = [];
  for (const l of sorted) {
    const last = out[out.length - 1];
    if (last && last.date === l.date) last.logs.push(l);
    else out.push({ date: l.date, logs: [l] });
  }
  return out;
}
