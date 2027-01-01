import type { LogEntry, PlanItem } from "../data/model";
import { addDays, weekStart } from "./dates";

/**
 * How a day looks in Today's week strip.
 * done: every planned session done (or training logged on a day with nothing planned)
 * partial: some done · planned: today or later, nothing done yet · missed: past, nothing done · rest: nothing planned.
 */
export type DayMark = "done" | "partial" | "planned" | "missed" | "rest";

export interface WeekDay {
  date: string;
  mark: DayMark;
  /** Single-day sessions planned that day (skipped ones left out). */
  sessions: number;
  done: number;
}

const TRAINING: LogEntry["kind"][] = ["strength", "run"];

/** Mon–Sun around `date`. Multi-day routines (Morning, evening) don't count: they'd mark every day. */
export function weekDays(items: PlanItem[], logs: LogEntry[], date: string, today: string): WeekDay[] {
  const mon = weekStart(date);
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(mon, i);
    const planned = items.filter((it) => it.kind === "session" && it.start === d && it.end === d && it.status !== "skipped");
    const done = planned.filter((it) => it.status === "done").length;
    const trained = logs.some((l) => l.date === d && TRAINING.includes(l.kind));
    let mark: DayMark;
    if (planned.length === 0) mark = trained ? "done" : "rest";
    else if (done === planned.length) mark = "done";
    else if (done > 0) mark = "partial";
    else mark = d < today ? "missed" : "planned";
    return { date: d, mark, sessions: planned.length, done };
  });
}

/**
 * R10 back on track. The program: a missed session moves to the next day (the cycle grows by a day); never log
 * a skip. Missed = a single-day session in the last 7 days, before today, not done and not skipped.
 */
export function missedSessions(items: PlanItem[], today: string, days = 7): PlanItem[] {
  const from = addDays(today, -days);
  return items
    .filter((i) => i.kind === "session" && i.start === i.end && i.start >= from && i.start < today && i.status !== "done" && i.status !== "skipped" && i.area !== "Morning" && i.area !== "Review")
    .sort((a, b) => a.start.localeCompare(b.start));
}

/**
 * Pick up where you left off. One missed session: only that session moves to today (one miss changes nothing else).
 * Two or more: every open single-day session from the first missed one onward moves later by the days since it,
 * so the first missed session lands today and the order (and rest days) stay the same.
 * Milestones (races), multi-day routines and benchmark days don't move: benchmarks keep their dates so the
 * comparisons stay on the same spacing. Returns plan updates.
 */
export function shiftFromMissed(items: PlanItem[], today: string): { id: string; patch: Partial<PlanItem> }[] {
  const missed = missedSessions(items, today, 14).filter((i) => !isBenchmark(i));
  if (!missed.length) return [];
  if (missed.length === 1) {
    const d = freeDayFrom(items, today, missed[0].id);
    return [{ id: missed[0].id, patch: { start: d, end: d } }];
  }
  const first = missed[0].start;
  const by = Math.round((Date.parse(today) - Date.parse(first)) / 86_400_000);
  return items
    .filter((i) => i.kind === "session" && i.start === i.end && i.start >= first && i.status !== "done" && i.status !== "skipped" && i.area !== "Morning" && i.area !== "Review" && !isBenchmark(i))
    .map((i) => ({ id: i.id, patch: { start: addDays(i.start, by), end: addDays(i.end, by) } }));
}

/** Benchmark (R2) days are fixed points: they don't move when the plan shifts. */
export const isBenchmark = (i: PlanItem) => /benchmark/i.test(i.title);

/**
 * The first day from `from` (within two weeks) with no other single-day training session, so moving a missed
 * session never stacks two workouts on one day. Routines (Morning, Review) don't count as training.
 */
export function freeDayFrom(items: PlanItem[], from: string, except?: string): string {
  for (let i = 0; i < 14; i++) {
    const d = addDays(from, i);
    const busy = items.some(
      (x) => x.id !== except && x.kind === "session" && x.start === d && x.end === d && x.status !== "skipped" && x.area !== "Morning" && x.area !== "Review"
    );
    if (!busy) return d;
  }
  return from;
}
