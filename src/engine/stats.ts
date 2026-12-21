import type { LogEntry, PlanItem } from "../data/model";
import { addDays, localDayOf, weekStart } from "./dates";

/** Days that count toward the streak: any log, or any plan session marked done. */
/** Days with training on them: lifts, runs, mobility, benchmarks or a finished session. Meals, weigh-ins and check-ins don't count. */
export function activeDays(logs: LogEntry[], items: PlanItem[]): Set<string> {
  const days = new Set<string>();
  for (const l of logs) if (TRAINING_KINDS.has(l.kind)) days.add(l.date);
  for (const i of items) {
    if (i.kind === "session" && i.status === "done") days.add(i.doneAt ? localDayOf(i.doneAt) : i.end); // local day: a 9 pm session is today, not tomorrow (UTC)
  }
  return days;
}

/**
 * Consecutive active days ending today. Today not done yet doesn't break the
 * streak, so it counts back from yesterday in that case.
 */
export function currentStreak(days: Set<string>, today: string): number {
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** Miles per week (Mon–Sun) for the `weeks` weeks ending with the week of `today`. */
export function weeklyMiles(logs: LogEntry[], today: string, weeks = 12): { week: string; miles: number }[] {
  const last = weekStart(today);
  const out = Array.from({ length: weeks }, (_, i) => ({ week: addDays(last, -7 * (weeks - 1 - i)), miles: 0 }));
  const index = new Map(out.map((w, i) => [w.week, i]));
  for (const l of logs) {
    if (l.kind !== "run" || !l.distanceMi) continue;
    const i = index.get(weekStart(l.date));
    if (i != null) out[i].miles += l.distanceMi;
  }
  return out.map((w) => ({ ...w, miles: Math.round(w.miles * 10) / 10 }));
}

export interface Point {
  date: string;
  value: number;
  label: string;
}

/** Strength trend for one exercise: tested maxes, working reps, or top-set kg. */
export function strengthSeries(logs: LogEntry[], exerciseId: string, isPullup = false): { tests: Point[]; work: Point[] } {
  const mine = logs
    .filter((l) => l.kind === "strength" && l.exerciseId === exerciseId && l.sets?.length)
    .sort((a, b) => (a.date + a.createdAt).localeCompare(b.date + b.createdAt));
  const tests: Point[] = [];
  const work: Point[] = [];
  for (const l of mine) {
    const sets = l.sets!;
    if (l.sessionKind === "test") {
      if (l.notCounted) continue; // practice max (page review, Dec 19): not a tested max
      tests.push({ date: l.date, value: sets[0].reps, label: `max ${sets[0].reps}` });
    } else if (l.method === "two-set") {
      const kg = sets[0].weightKg ?? 0;
      work.push({ date: l.date, value: kg, label: `${kg} kg × ${sets[0].reps}` });
    } else {
      const reps = Math.min(...sets.map((s) => s.reps));
      work.push({ date: l.date, value: reps, label: `${sets.length} × ${reps}` });
    }
  }
  // Pull-ups: test-day results are tested maxes too (page review, Dec 19), so the chart shows them.
  if (isPullup) {
    for (const l of logs) {
      if (l.kind === "benchmark" && l.benchmarkId === "t-pullups-max" && l.value != null) tests.push({ date: l.date, value: l.value, label: `max ${l.value}` });
    }
    tests.sort((a, b) => a.date.localeCompare(b.date));
  }
  return { tests, work };
}

export function bodyweightSeries(logs: LogEntry[]): Point[] {
  return logs
    .filter((l) => l.kind === "weigh-in" && l.weightLb)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((l) => ({ date: l.date, value: l.weightLb!, label: `${l.weightLb} lb` }));
}

const TRAINING_KINDS = new Set<LogEntry["kind"]>(["strength", "run", "mobility", "benchmark"]);

/** This week's planned sessions: how many are done, how many were due by today, how many in all. */
export function weekCompletion(items: PlanItem[], logs: LogEntry[], today: string): { done: number; planned: number; due: number } {
  const start = weekStart(today);
  const end = addDays(start, 6);
  // Training sessions only: not the daily routines (multi-day), not the weekly review, not skipped ones.
  const sessions = items.filter((i) => i.kind === "session" && i.start === i.end && i.start >= start && i.start <= end && i.area !== "Review" && i.status !== "skipped");
  const loggedIds = new Set(logs.map((l) => l.itemId).filter(Boolean));
  const isDone = (s: PlanItem) => s.status === "done" || loggedIds.has(s.id);
  const done = sessions.filter(isDone).length;
  // Due = days already gone, plus today's only once it's done (today isn't over yet).
  const due = sessions.filter((s) => s.start < today || (s.start === today && isDone(s))).length;
  return { done, planned: sessions.length, due };
}

/**
 * Days left before Progress shows its full set of cards: it waits for a week of logging (first log 6+ days ago).
 * 0 = show everything. Check-ins don't count; they aren't training or body data.
 */
export function progressWarmupDaysLeft(logs: LogEntry[], today: string): number {
  const first = logs.filter((l) => l.kind !== "checkin").map((l) => l.date).sort()[0];
  if (!first) return 7;
  const since = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${first}T12:00:00Z`)) / 86_400_000);
  return Math.max(0, 6 - since);
}
