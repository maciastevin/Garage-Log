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
