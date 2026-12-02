import type { PlanItem } from "../data/model";
import { addDays, weekStart } from "./dates";
import type { Exercise } from "./types";

/** The weekly sessions a program arranges. Routines (morning, evening) and reviews stay where they are. */
export const LAYOUT_KEYS = ["legs", "pull", "push", "run", "long"] as const;
export type LayoutKey = (typeof LAYOUT_KEYS)[number];
/** Weekday per session (0 = Monday), or null = not in this program. */
export type Layout = Record<LayoutKey, number | null>;

export const KEY_LABEL: Record<LayoutKey, string> = { legs: "Legs", pull: "Pull", push: "Push", run: "Easy run + core", long: "Long run" };
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const PROGRAMS: { id: string; name: string; detail: string; layout: Layout }[] = [
  { id: "five", name: "5 days", detail: "Legs, pull, push, easy run, long run. Block 1 as written.", layout: { legs: 0, pull: 2, run: 3, push: 4, long: 5 } },
  { id: "four", name: "4 days", detail: "Drops the midweek easy run; keeps the long run for race fitness.", layout: { legs: 0, pull: 2, run: null, push: 4, long: 5 } },
  { id: "three", name: "3 days strength", detail: "Legs, pull, push only. Running pauses, so use it for a short stretch.", layout: { legs: 0, pull: 2, run: null, push: 4, long: null } },
  { id: "weekend", name: "Weekend long run", detail: "Strength midweek, easy run Saturday, long run Sunday.", layout: { legs: 0, pull: 2, run: 5, push: 3, long: 6 } },
];

/** Which weekly session this is: from the plan id (b1w2pull → pull), else from the area and title. */
export function sessionKey(i: PlanItem): LayoutKey | null {
  if (i.kind !== "session" || i.start !== i.end) return null;
  const m = /^b\d+w\d+([a-z]+)$/.exec(i.id);
  if (m && (LAYOUT_KEYS as readonly string[]).includes(m[1])) return m[1] as LayoutKey;
  const t = i.title.toLowerCase();
  if (i.area === "Run") return /long/.test(t) ? "long" : "run";
  if (i.area !== "Strength") return null;
  if (/leg|squat/.test(t)) return "legs";
  if (/pull/.test(t)) return "pull";
  if (/push|dip|press/.test(t)) return "push";
  return null;
}

/** The phase (block) a date falls in. */
export function phaseOf(items: PlanItem[], date: string): PlanItem | undefined {
  return items.find((p) => p.kind === "phase" && p.start <= date && date <= p.end);
}

/** The same weekly session later in this block, not done yet (for "apply to later weeks"). */
export function laterCopies(item: PlanItem, items: PlanItem[]): PlanItem[] {
  const key = sessionKey(item);
  if (!key) return [];
  const end = phaseOf(items, item.start)?.end ?? addDays(item.start, 28);
  return items
    .filter((i) => i.id !== item.id && i.start > item.start && i.start <= end && i.status !== "done" && sessionKey(i) === key)
    .sort((a, b) => a.start.localeCompare(b.start));
}

/** Next-week id for a copied session: b1w1pull → b1w2pull; otherwise date-suffixed. */
export function nextWeekId(id: string, newStart: string): string {
  const m = /^(b\d+w)(\d+)([a-z]+)$/.exec(id);
  if (m) return `${m[1]}${Number(m[2]) + 1}${m[3]}`;
  return `${id.replace(/~\d{4}-\d{2}-\d{2}$/, "")}~${newStart}`;
}

/**
 * Copy a week's sessions to the next week: next week's not-done sessions are replaced by copies
 * (dates +7, results cleared, status todo). Weekly routines that start that Monday come along.
 */
export function copyWeek(items: PlanItem[], week: string): { creates: PlanItem[]; removes: string[] } {
  const mon = weekStart(week);
  const sun = addDays(mon, 6);
  const next = addDays(mon, 7);
  const nextSun = addDays(next, 6);
  const source = items.filter((i) => i.kind === "session" && i.start >= mon && i.start <= sun && i.end <= sun);
  const creates = source.map((s) => {
    const start = addDays(s.start, 7);
    const copy: PlanItem = { ...s, id: nextWeekId(s.id, start), start, end: addDays(s.end, 7), status: "todo", results: "" };
    delete copy.doneAt;
    delete (copy as Partial<PlanItem>).skippedBy;
    return copy;
  });
  const keep = new Set(creates.map((c) => c.id));
  const removes = items
    .filter((i) => i.kind === "session" && i.start >= next && i.start <= nextSun && i.status !== "done" && !keep.has(i.id))
    .map((i) => i.id);
  return { creates, removes };
}

/** Where each session sits in a given week (first one found). */
export function currentLayout(items: PlanItem[], week: string): Layout {
  const mon = weekStart(week);
  const out: Layout = { legs: null, pull: null, push: null, run: null, long: null };
  for (const i of items) {
    const k = sessionKey(i);
    if (!k || out[k] != null || i.start < mon || i.start > addDays(mon, 6) || i.status === "skipped") continue;
    out[k] = Math.round((Date.parse(i.start) - Date.parse(mon)) / 86400000);
  }
  return out;
}

/** Changes to apply a layout to every week from `from` to `to`: move sessions to their day, skip the ones left out. */
export function applyLayout(items: PlanItem[], layout: Layout, from: string, to: string): { id: string; patch: Partial<PlanItem> }[] {
  const out: { id: string; patch: Partial<PlanItem> }[] = [];
  for (const i of items) {
    const k = sessionKey(i);
    if (!k || i.start < from || i.start > to || i.status === "done") continue;
    const day = layout[k];
    if (day == null) {
      if (i.status !== "skipped") out.push({ id: i.id, patch: { status: "skipped", skippedBy: "program" } });
      continue;
    }
    const date = addDays(weekStart(i.start), day);
    const patch: Partial<PlanItem> = {};
    if (date !== i.start) Object.assign(patch, { start: date, end: date });
    if (i.status === "skipped" && i.skippedBy === "program") Object.assign(patch, { status: "todo", skippedBy: null });
    if (Object.keys(patch).length) out.push({ id: i.id, patch });
  }
  return out;
}

/** Things worth a second look before applying a layout. */
export function layoutWarnings(l: Layout): string[] {
  const w: string[] = [];
  const strength = (["legs", "pull", "push"] as LayoutKey[]).filter((k) => l[k] != null);
  const days = strength.map((k) => l[k]);
  if (new Set(days).size < days.length) w.push("Two strength sessions on the same day. Give each its own day.");
  if (l.legs != null && l.long != null && (l.long - l.legs === 1 || l.long - l.legs === -6)) w.push("Long run the day after legs: legs will be heavy. Two days between them is better.");
  if (l.run == null && l.long == null) w.push("No running this week. Fine for a short stretch, but the race needs it back.");
  return w;
}

/** A new exercise with a sensible starting state. Weighted lifts start by finding their weight. */
export function newExercise(name: string, movement: Exercise["movement"], method: "bodyweight" | "two-set", taken: string[]): Exercise {
  const base = name.toLowerCase().replace(/[^a-z0-9]+(.)?/g, (_, c: string | undefined) => (c ? c.toUpperCase() : "")) || "exercise";
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}${n}`;
  return {
    id,
    name: name.trim(),
    movement,
    state: method === "two-set" ? { method: "two-set", weightKg: null, incrementKg: 2.27 } : { method: "bodyweight", variation: name.trim(), testedMax: null, repsPerSet: null, needsRetest: true },
  };
}
