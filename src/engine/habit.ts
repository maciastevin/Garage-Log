import type { LogEntry, PlanItem } from "../data/model";
import { addDays, daysBetween, weekStart } from "./dates";

/**
 * Habit rules (app-only, not from the program). The unit of consistency is the week, not the day:
 * rest days are part of the plan, so a daily streak would punish doing the plan right.
 */

/** Training sessions on the plan: single-day, not the weekly review, not skipped. */
function trainingSessions(items: PlanItem[], start: string, end: string): PlanItem[] {
  return items.filter((i) => i.kind === "session" && i.start === i.end && i.start >= start && i.start <= end && i.area !== "Review" && i.status !== "skipped");
}

/** Planned and done training sessions in the Mon–Sun week starting `monday`. */
export function weekTally(items: PlanItem[], logs: LogEntry[], monday: string): { done: number; planned: number } {
  const sessions = trainingSessions(items, monday, addDays(monday, 6));
  const loggedIds = new Set(logs.map((l) => l.itemId).filter(Boolean));
  const done = sessions.filter((s) => s.status === "done" || loggedIds.has(s.id)).length;
  return { done, planned: sessions.length };
}

/** A week is "on plan" when at most one planned session was missed. One miss is life, not failure. */
export function weekOnPlan(t: { done: number; planned: number }): boolean {
  return t.planned > 0 && t.done >= Math.max(1, t.planned - 1);
}

/**
 * Weeks in a row on plan, counting back from this week. This week counts once it's already on plan;
 * until then it doesn't break the run (the week isn't over). Weeks with nothing planned are skipped.
 */
export function weeksOnPlan(items: PlanItem[], logs: LogEntry[], today: string): number {
  const thisWeek = weekStart(today);
  let n = weekOnPlan(weekTally(items, logs, thisWeek)) ? 1 : 0;
  let monday = addDays(thisWeek, -7);
  for (let guard = 0; guard < 104; guard++, monday = addDays(monday, -7)) {
    const t = weekTally(items, logs, monday);
    if (t.planned === 0) {
      // Before the first planned week: stop. A gap week in the middle (holiday): skip it.
      if (!items.some((i) => i.kind === "session" && i.start < monday)) break;
      continue;
    }
    if (!weekOnPlan(t)) break;
    n++;
  }
  return n;
}

/** The next training session after `date` that isn't done or skipped. */
export function upNext(items: PlanItem[], date: string): { date: string; title: string; area?: string; inDays: number } | null {
  const next = items
    .filter((i) => i.kind === "session" && i.start === i.end && i.start > date && i.area !== "Review" && i.status !== "skipped" && i.status !== "done")
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title))[0];
  return next ? { date: next.start, title: next.title, area: next.area, inDays: daysBetween(date, next.start) } : null;
}

/** "Tomorrow", "Thursday" or "Mon Dec 14": how a person says when the next session is. */
export function whenLabel(date: string, inDays: number): string {
  if (inDays === 1) return "Tomorrow";
  const d = new Date(`${date}T12:00:00Z`);
  if (inDays < 7) return d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

/** One line for the week so far, said the way a coach would. */
export function weekLine(t: { done: number; planned: number }, streak: number): string {
  const left = t.planned - t.done;
  const week =
    left <= 0
      ? t.planned === 1
        ? "This week's session is done."
        : `All ${t.planned} sessions done this week.`
      : `${t.done} of ${t.planned} this week, ${left} to go.`;
  if (streak >= 2) return `${week} ${streak} weeks in a row on plan.`;
  return week;
}

/**
 * The if-then plan from the latest check-in, while its week runs: a check-in for the week of Mon X is made on
 * Sun X+6 or Mon X+7 and covers the 7 days after that week.
 */
export function latestIfThen(logs: LogEntry[], today: string): string | null {
  const c = logs
    .filter((l) => l.kind === "checkin" && l.checkin?.ifThen)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!c?.checkin?.ifThen) return null;
  const from = addDays(c.checkin.weekOf, 7);
  return today >= c.date && today <= addDays(from, 6) ? c.checkin.ifThen : null;
}

/** Sessions done so far in the block (phase) around `date`: each one is a vote for the athlete you're becoming. */
export function blockCount(items: PlanItem[], date: string): { done: number; planned: number; name: string } | null {
  const phase = items.find((i) => i.kind === "phase" && i.start <= date && i.end >= date);
  if (!phase) return null;
  const sessions = trainingSessions(items, phase.start, phase.end);
  const name = phase.title.replace(/^Phase \d+ · /, "").replace(/ · \d+ weeks?$/, "");
  return { done: sessions.filter((s) => s.status === "done").length, planned: sessions.length, name };
}
