/**
 * Settings → Goals and races (page review, Dec 16 2026, fix 1; mockup H3): the four goals, number goals with a
 * tag, a bar and the current value, and the races that feed Season's countdown.
 */
import { GOAL_MEASURES } from "./plan";
import { daysBetween, formatDay } from "./dates";
import { KG_PER_LB, type Goal, type PlanItem, type Targets } from "../data/model";
import type { Quality } from "./qualities";

/** Which quality a number goal measures (same as the quality tests), or the goal it serves when it's not a quality. */
export function goalTag(measure: Goal["measure"]): { quality?: Quality; label?: string } | null {
  switch (measure) {
    case "pullups-max":
    case "dips-max":
      return { quality: "strength" };
    case "pushups-max":
    case "longest-run":
      return { quality: "endurance" };
    case "bodyfat":
    case "weight":
      return { label: "aesthetic" };
    default:
      return null;
  }
}

const trim = (n: number) => String(Math.round(n * 10) / 10);

/**
 * One line under a goal's bar: "12 now · goal 15 by May 15". The measure's own unit after numbers that need one
 * ("18.4% now · goal 12%"); a manual goal shows only its numbers (never the option label "Other (I'll update it)").
 */
export function goalLine(goal: Goal, current: number | null, weightUnit: "lb" | "kg" = "lb"): string {
  const m = GOAL_MEASURES.find((x) => x.id === goal.measure);
  // Weight is stored in lb (like weigh-ins) and shown in the user's unit.
  const kg = goal.measure === "weight" && weightUnit === "kg";
  const shown = (n: number) => (kg ? n * KG_PER_LB : n);
  const unit = kg ? " kg" : goal.measure === "manual" ? goal.unit ?? "" : m?.unit === "%" ? "%" : m?.unit === "reps" ? "" : m?.unit ? ` ${m.unit}` : "";
  const now = current == null ? "No value yet" : `${trim(shown(current))}${unit} now`;
  const by = goal.date ? ` by ${formatDay(goal.date, false)}` : "";
  return `${now} · goal ${trim(shown(goal.target))}${unit}${by}`;
}

/** A target as typed in the add-goal form, stored the way the goal is measured (weight in lb). */
export function goalTargetFromInput(measure: Goal["measure"], value: number, weightUnit: "lb" | "kg"): number {
  return measure === "weight" && weightUnit === "kg" ? Math.round((value / KG_PER_LB) * 10) / 10 : value;
}

/** Races still to come (or under way), soonest first. */
export function upcomingRaces(items: PlanItem[], today: string): PlanItem[] {
  return items.filter((i) => i.kind === "milestone" && i.area === "Race" && i.end >= today).sort((a, b) => a.start.localeCompare(b.start));
}

/** The group's hint: the next race and its date, or how to add one. */
export function racesHint(items: PlanItem[], today: string): string {
  const next = upcomingRaces(items, today)[0];
  return next ? `Next race: ${next.title} · ${formatDay(next.start, false)}` : "Your four goals, number goals and races";
}

/** "150 days", "1 day", "race day". */
export function daysToGo(start: string, today: string): string {
  const n = daysBetween(today, start);
  return n <= 0 ? "race day" : n === 1 ? "1 day" : `${n} days`;
}

/** A race as the plan stores it: a one-day milestone in the Race area (what Season and Today read). */
export function raceItem(title: string, date: string, id: string, at: string): PlanItem {
  return { id, kind: "milestone", area: "Race", title: title.trim(), start: date, end: date, status: "todo", owner: "me", detail: "", results: "", updatedAt: at, updatedBy: "me" } as PlanItem;
}

/** A race needs a name and a date that hasn't passed. */
export function raceProblem(title: string, date: string, today: string): string | null {
  if (!title.trim()) return "Name the race.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "Pick the race date.";
  if (date < today) return "That date has passed. Pick the next race day.";
  return null;
}

/**
 * The one body fat goal (page review, Dec 17): the active "Body fat" number goal from Goals and races (soonest
 * date first), else the body fat target. Fuel's calculator and Why read it.
 */
export function bodyFatGoal(goals: Goal[], targets?: Targets): { pct: number; date?: string; from: "goal" | "target" } | null {
  const g = goals
    .filter((x) => x.status === "active" && x.measure === "bodyfat" && x.target > 0)
    .sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"))[0];
  if (g) return { pct: g.target, date: g.date, from: "goal" };
  return targets?.bodyFatPct ? { pct: targets.bodyFatPct, from: "target" } : null;
}
