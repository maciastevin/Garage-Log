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
    delete (copy as Partial<PlanItem>).skippedDays;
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

/** A break in the plan (e.g. "Christmas break", "easy movement"): the starter puts no hard week there. */
const BREAK_TITLE = /\b(break|easy movement|holiday)\b/i;
export function planBreaks(items: PlanItem[]): { start: string; end: string }[] {
  return items.filter((i) => (i.kind === "phase" || i.kind === "milestone") && BREAK_TITLE.test(i.title)).map((i) => ({ start: i.start, end: i.end }));
}

/**
 * The holiday break the plan keeps (Training Philosophy: Dec 21 – Jan 3 is easy movement, the screen comes after).
 * Returns the one that falls within 12 weeks of `from`, or null.
 */
export function holidayBreak(from: string): { start: string; end: string } | null {
  const y = Number(from.slice(0, 4));
  const year = from.slice(5) <= "01-03" ? y - 1 : y;
  const b = { start: `${year}-12-21`, end: `${year + 1}-01-03` };
  return b.start <= addDays(from, 84) && b.end >= from ? b : null;
}

type StarterWeek = "evaluate" | "baselines" | "build" | "testweek" | "break";

/**
 * First-time user: a starter block from a program, starting the Monday of `from`'s week (or the next Monday when
 * `from` is Thu–Sun, so week 1 isn't half gone). Evaluate first (page review, Dec 17, Plan fix 1; Training
 * Philosophy): week 1 is the foundation check and easy movement, with no strength sessions, so nothing (not even an
 * automatic max test) loads before the screen; week 2 holds the test days; week 3 builds; week 4 eases. A week that
 * overlaps a break in `breaks` gets easy movement only and pushes the rest back a week. Uses the default exercises
 * (pull-ups, dips/push-ups, squats); swap them later in Settings.
 */
export function starterPlan(programId: string, from: string, givenBreaks: { start: string; end: string }[] = []): PlanItem[] {
  // A new starter keeps the holiday break when the plan names none (page review, Dec 18, Plan fix 1).
  const holiday = givenBreaks.length ? null : holidayBreak(from);
  const breaks = holiday ? [holiday] : givenBreaks;
  const program = PROGRAMS.find((p) => p.id === programId) ?? PROGRAMS[0];
  const thisMon = weekStart(from);
  const dow = Math.round((Date.parse(from) - Date.parse(thisMon)) / 86_400_000);
  const mon = dow >= 3 ? addDays(thisMon, 7) : thisMon;
  const at = new Date().toISOString();
  const base = { owner: "me" as const, status: "todo" as const, results: "", updatedAt: at, updatedBy: "app" };

  // Lay the four steps over the weeks, skipping break weeks.
  const plan: { mon: string; job: StarterWeek }[] = [];
  // Page review (Dec 19), Plan fix 1: screen, baselines, build, then a lighter test week to end the block.
  const steps: StarterWeek[] = ["evaluate", "baselines", "build", "testweek"];
  for (let w = 0; steps.length && w < 12; w++) {
    const wMon = addDays(mon, w * 7);
    const inBreak = breaks.some((b) => b.start <= addDays(wMon, 6) && b.end >= wMon);
    plan.push({ mon: wMon, job: inBreak ? "break" : steps.shift()! });
  }
  const end = addDays(plan[plan.length - 1].mon, 6);
  const label: Record<StarterWeek, string> = {
    evaluate: "Evaluate · screen",
    baselines: "Evaluate · baselines",
    build: "Build",
    testweek: "Test week · lighter",
    break: "Break · easy movement",
  };
  const n = (job: StarterWeek) => plan.findIndex((p) => p.job === job) + 1;
  const strengthDays = (["legs", "pull", "push"] as const).map((k) => program.layout[k]).filter((d): d is number => d != null);
  const screenDay = strengthDays.length ? Math.min(...strengthDays) : 0;
  const out: PlanItem[] = [
    {
      ...base, id: "s0", kind: "phase", area: "Plan", title: `Starter block · ${plan.length} weeks`, start: mon, end,
      detail: `${plan.some((p) => p.job === "break") ? `Week${plan.filter((p) => p.job === "break").length > 1 ? "s" : ""} ${plan.map((p, i) => (p.job === "break" ? i + 1 : null)).filter(Boolean).join(" and ")}: break, easy movement only. ` : ""}Week ${n("evaluate")}: the foundation check, which decides where each area starts. Week ${n("baselines")}: baselines, a max test on each lift to set your numbers. Week ${n("build")}: correct or build, as the screen decides. Week ${n("testweek")}: a lighter test week to retest. Ask Claude to build the next block from your logs.`,
    },
  ];
  const strength: Record<"legs" | "pull" | "push", { title: string; exercises: string[]; detail: string }> = {
    legs: { title: "Legs", exercises: ["squats"], detail: "Squats. Warm up 5 min first; rest 3–4 min between sets." },
    pull: { title: "Pull", exercises: ["pullups"], detail: "Pull-ups (band-assisted or negatives if needed). Rest 3–4 min." },
    push: { title: "Push", exercises: ["pushups", "dips"], detail: "Push-ups, then dips once you can do 4 × 15 push-ups. Rest 3–4 min." },
  };
  const runMin: Record<StarterWeek, number> = { evaluate: 20, baselines: 20, build: 30, testweek: 20, break: 20 };
  const longMi: Record<StarterWeek, number> = { evaluate: 2, baselines: 2, build: 3, testweek: 2.5, break: 2 };
  plan.forEach(({ mon: wMon, job }, idx) => {
    const w = idx + 1;
    const head = `Week ${w} · ${label[job].toLowerCase()}`;
    if (job === "evaluate") {
      // The screen sits on the first strength day of the week; the rest is easy movement.
      const d = addDays(wMon, screenDay);
      out.push({ ...base, id: `s0w${w}screen`, kind: "session", area: "Mobility", title: "Foundation screen", start: d, end: d, detail: `${head}. About 30 minutes: pain map, then 13 checks scored 0, 1 or 3. Today → Your ladder → Start true.` });
    }
    for (const key of LAYOUT_KEYS) {
      const day = program.layout[key];
      if (day == null) continue;
      const date = addDays(wMon, day);
      const id = `s0w${w}${key}`;
      if (key === "run") {
        out.push({ ...base, id, kind: "session", area: "Run", title: `Easy run ${runMin[job]} min${job === "break" ? " (break)" : ""}`, start: date, end: date, detail: `${head}. Conversational pace; walk breaks are fine.` });
      } else if (key === "long") {
        out.push({ ...base, id, kind: "session", area: "Run", title: `Long run ${longMi[job]} mi easy${job === "break" ? " (break)" : ""}`, start: date, end: date, detail: `${head}. Time on your feet, not speed.` });
      } else if (job === "evaluate" || job === "break") {
        // No loaded strength before the screen, and none in a break: easy movement keeps the habit.
        if (job === "evaluate" && day === screenDay) continue;
        out.push({ ...base, id, kind: "session", area: "Mobility", title: job === "break" ? "Easy movement (break)" : "Easy movement", start: date, end: date, detail: `${head}. 20 minutes of walking and the mobility you like; nothing loaded.` });
      } else {
        const s = strength[key];
        out.push({
          ...base,
          id,
          kind: "session",
          area: "Strength",
          title: job === "baselines" ? `${s.title} · test day` : job === "testweek" ? `${s.title} · retest (lighter week)` : s.title,
          start: date,
          end: date,
          exercises: s.exercises,
          detail: `${head}. ${job === "baselines" ? "One all-out set per lift to find your numbers, once the foundation check is saved. " : job === "testweek" ? "Lighter working sets, then one all-out set per lift to retest, rested and after your usual warm-up. " : `Working sets built from your week ${n("baselines")} test. `}${s.detail}`,
          steps: [
            { id: "w1", name: "Easy jog, bike or row", section: "warmup", seconds: 300, target: "5 min" },
            { id: "w2", name: "Dynamic stretches for the muscles you'll train", section: "warmup", target: "3 rounds" },
            { id: "f1", name: "Easy walk + held stretches", section: "finish", seconds: 300, target: "5 min" },
          ],
        });
      }
    }
    const sun = addDays(wMon, 6);
    out.push({ ...base, id: `s0w${w}sun`, kind: "session", area: "Review", title: "Weekly check-in", start: sun, end: sun, detail: "Look at the week on Today and answer the check-in." });
  });
  if (holiday) {
    out.push({ ...base, id: "s0break", kind: "milestone", area: "Plan", title: "Holiday break", start: holiday.start, end: holiday.end, detail: "Easy movement only. The foundation check and test days come after." });
  }
  return out;
}
