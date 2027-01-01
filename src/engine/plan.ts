import type { Goal, LogEntry, PlanItem } from "../data/model";
import { dailyReadings, isStale, latestAverage, type DayValue } from "./body";

const freshValue = (a: DayValue | null, today: string) => (a && !isStale(a, today) ? a.value : null);
import { addDays, daysBetween, inRange, weekStart } from "./dates";
import { itemQualities, QUALITIES, type Quality } from "./qualities";
import { stateAfterRemovingFind } from "./progression";
import type { Exercise, ExerciseState } from "./types";
import { pullupNumber } from "./tests";

// ---------- PL-2 week balance ----------

const DEFAULT_MINUTES: Record<string, number> = { Strength: 50, Run: 35, Morning: 15, Mobility: 20 };

/** Planned minutes for a session: its own, else a run's miles × 10, else a default by area. */
export function sessionMinutes(item: PlanItem): number {
  if (item.minutes && item.minutes > 0) return item.minutes;
  if (item.area === "Run") {
    const m = /(\d+(?:\.\d+)?)\s*(?:mi|mile)/i.exec(item.title);
    if (m) return Math.round(Number(m[1]) * 10);
  }
  return DEFAULT_MINUTES[item.area] ?? 0;
}

/**
 * Minutes per quality for the 7 days from `weekStart`. A multi-day session (Morning 15) counts once per day.
 * A session's minutes split evenly across its qualities.
 */
export function weekBalance(items: PlanItem[], weekStart: string, sessionExercises: (i: PlanItem) => Exercise[]): { minutes: Record<Quality, number>; total: number } {
  const minutes = Object.fromEntries(QUALITIES.map((q) => [q, 0])) as Record<Quality, number>;
  for (let d = 0; d < 7; d++) {
    const day = addDays(weekStart, d);
    for (const s of items) {
      if (s.kind !== "session" || skippedOn(s, day) || !inRange(day, s.start, s.end)) continue;
      const qs = itemQualities(s, s.area === "Strength" ? sessionExercises(s) : []);
      if (!qs.length) continue;
      const each = sessionMinutes(s) / qs.length;
      for (const q of qs) minutes[q] += each;
    }
  }
  for (const q of QUALITIES) minutes[q] = Math.round(minutes[q]);
  return { minutes, total: QUALITIES.reduce((t, q) => t + minutes[q], 0) };
}

/** Share of the week's minutes per quality, as whole percents. */
export function balanceShares(minutes: Record<Quality, number>): Record<Quality, number> {
  const total = QUALITIES.reduce((t, q) => t + minutes[q], 0);
  return Object.fromEntries(QUALITIES.map((q) => [q, total ? Math.round((minutes[q] / total) * 100) : 0])) as Record<Quality, number>;
}

// ---------- PL-3 move, swap, skip ----------

/** Move a session to start on `toDate`, keeping its length. */
export function moveSession(item: PlanItem, toDate: string): Pick<PlanItem, "start" | "end"> {
  const len = daysBetween(item.start, item.end);
  return { start: toDate, end: addDays(toDate, len) };
}

/** Swap two sessions' days. Returns the patches for a and b. */
export function swapSessions(a: PlanItem, b: PlanItem): [Pick<PlanItem, "start" | "end">, Pick<PlanItem, "start" | "end">] {
  return [moveSession(a, b.start), moveSession(b, a.start)];
}

// ---------- PR-1 one headline per quality ----------

export interface Headline {
  quality: Quality;
  value: string;
  label: string;
}

const LADDER = /(band|negative|knee|elevated|full|archer|weighted)/i;
/** The ladder step as a short name for the Progress chip. */
const STEP_NAME: Record<string, string> = { band: "Band-assisted", negative: "Negatives", knee: "Knee", elevated: "Elevated", full: "Full", archer: "Archer", weighted: "Weighted", test: "Test first" };

/** PR-1: the one number per quality worth watching. Empty strings mean "no data yet". */
export function qualityHeadlines(logs: LogEntry[], exercises: Exercise[], today: string): Headline[] {
  const pull = exercises.find((e) => e.isPullup);
  const dips = exercises.find((e) => e.id === "dips");
  const since = (days: number) => addDays(today, -(days - 1));
  const runs = logs.filter((l) => l.kind === "run" && (l.distanceMi ?? 0) > 0);
  const recentRuns = runs.filter((l) => l.date >= since(28));
  const longest = recentRuns.reduce((m, l) => Math.max(m, l.distanceMi ?? 0), 0);
  const paced = recentRuns.filter((l) => (l.durationMin ?? 0) > 0);
  const bestPace = paced.length ? Math.min(...paced.map((l) => (l.durationMin as number) / (l.distanceMi as number))) : null;
  const weekRunMin = runs.filter((l) => l.date >= since(7)).reduce((t, l) => t + (l.durationMin ?? 0), 0);
  const mobilityDays = new Set(logs.filter((l) => l.kind === "mobility" && l.date >= since(7)).map((l) => l.date)).size;
  const bwMax = (e?: Exercise) => (e?.state.method === "bodyweight" ? e.state.testedMax : null);
  // Round to whole seconds first, so 7.995 min/mi reads 8:00, not 7:60.
  const pace = (p: number) => {
    const secs = Math.round(p * 60);
    return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  };
  // A ladder choice ("Your ladder step: band-assisted, negatives… or full") isn't a step yet: it waits for the test.
  const step =
    pull?.state.method === "bodyweight"
      ? /^\s*your ladder step/i.test(pull.state.variation) && pull.state.testedMax == null
        ? "test"
        : (LADDER.exec(pull.state.variation)?.[1] ?? pull.state.variation)
      : pull?.state.method === "two-set"
        ? "weighted"
        : "";

  return [
    {
      quality: "strength",
      // "6 pull-ups" until dips are tested too, then "6 / 12" (the label says which is which).
      value:
        pull?.state.method === "two-set"
          ? "2-Set"
          : bwMax(pull) != null && bwMax(dips) != null
            ? `${bwMax(pull)} / ${bwMax(dips)} reps`
            : bwMax(pull) != null
              ? `${bwMax(pull)} pull-ups`
              : bwMax(dips) != null
                ? `${bwMax(dips)} dips`
                : "",
      label: pull?.state.method === "two-set" ? "method unlocked" : "pull-up / dip max · goal 15 / 20",
    },
    { quality: "hypertrophy", value: "", label: "muscle index · tested from Block 2" },
    { quality: "gymnastics", value: step ? STEP_NAME[step.toLowerCase()] ?? step : "", label: step === "test" ? "pull-up step: set at your test" : "pull-up step" },
    { quality: "mobility", value: `${mobilityDays}/7 days`, label: "mobility days this week" },
    { quality: "power", value: "", label: "not in this block" },
    { quality: "speed", value: bestPace ? `${pace(bestPace)}/mi` : "", label: "best pace · 4 wk" },
    { quality: "agility", value: "", label: "5-10-5 shuttle · tested from Block 2" },
    { quality: "anaerobic", value: "", label: "60 s all-out · tested from Block 2" },
    { quality: "cardio", value: weekRunMin ? `${Math.round(weekRunMin)} min` : "", label: "running this week" },
    { quality: "endurance", value: longest ? `${Math.round(longest * 10) / 10} mi` : "", label: "longest run · 4 wk" },
  ];
}

// ---------- PR-2 race readiness ----------

/** A race's distance in miles: the milestone's own, else read from its title. */
export function raceMiles(m: PlanItem): number | null {
  if (m.distanceMi && m.distanceMi > 0) return m.distanceMi;
  const t = m.title.toLowerCase();
  const mi = /(\d+(?:\.\d+)?)\s*(?:-?\s*mile|mi\b)/.exec(t);
  if (mi) return Number(mi[1]);
  const km = /(\d+(?:\.\d+)?)\s*k(?:m)?\b/.exec(t);
  if (km) return Math.round(Number(km[1]) * 0.621371 * 10) / 10;
  if (/beast/.test(t)) return 13.1;
  if (/super/.test(t)) return 6.2;
  if (/sprint/.test(t)) return 3.1;
  if (/half/.test(t)) return 13.1;
  if (/marathon/.test(t)) return 26.2;
  if (/redbud/.test(t)) return 10;
  return null;
}

/** Longest run in the last 28 days against each upcoming race's distance. */
export function raceReadiness(logs: LogEntry[], items: PlanItem[], today: string): { id: string; title: string; miles: number; longest: number; pct: number; days: number }[] {
  const from = addDays(today, -27);
  const longest = logs.filter((l) => l.kind === "run" && l.date >= from && l.date <= today).reduce((m, l) => Math.max(m, l.distanceMi ?? 0), 0);
  return items
    .filter((i) => i.kind === "milestone" && i.area === "Race" && i.start >= today)
    .sort((a, b) => a.start.localeCompare(b.start))
    .flatMap((r) => {
      const miles = raceMiles(r);
      if (!miles) return [];
      return [{ id: r.id, title: r.title, miles, longest: Math.round(longest * 10) / 10, pct: Math.min(100, Math.round((longest / miles) * 100)), days: daysBetween(today, r.start) }];
    });
}

// ---------- PR-4 goals ----------

/** Measures the app can read itself; "manual" goals carry their own current value. */
export const GOAL_MEASURES: { id: Goal["measure"]; label: string; unit: string; lowerIsBetter?: boolean }[] = [
  { id: "pullups-max", label: "Pull-up max", unit: "reps" },
  { id: "dips-max", label: "Dip max", unit: "reps" },
  { id: "pushups-max", label: "Push-up max", unit: "reps" },
  { id: "bodyfat", label: "Body fat (7-day avg)", unit: "%", lowerIsBetter: true },
  { id: "weight", label: "Weight (7-day avg)", unit: "lb", lowerIsBetter: true },
  { id: "longest-run", label: "Longest run, 4 wk", unit: "mi" },
  { id: "manual", label: "Other (I'll update it)", unit: "" },
];

/** The goal's current value and progress (0–100). `start` is the value when the goal was set, for lower-is-better goals. */
export function goalProgress(goal: Goal, logs: LogEntry[], exercises: Exercise[], today: string): { current: number | null; pct: number } {
  const measure = GOAL_MEASURES.find((m) => m.id === goal.measure);
  const bw = (id: string) => {
    const e = exercises.find((x) => x.id === id);
    return e?.state.method === "bodyweight" ? e.state.testedMax : null;
  };
  let current: number | null = null;
  switch (goal.measure) {
    case "pullups-max":
      // The one pull-up number (page review, Dec 19): newer of the counted test and the tested max.
      current = pullupNumber(logs, exercises, today)?.value ?? null;
      break;
    case "dips-max":
      current = bw("dips");
      break;
    case "pushups-max":
      current = bw("pushups");
      break;
    case "bodyfat":
      current = freshValue(latestAverage(dailyReadings(logs, "bodyFatPct")), today);
      break;
    case "weight":
      current = freshValue(latestAverage(dailyReadings(logs, "weightLb")), today);
      break;
    case "longest-run": {
      const from = addDays(today, -27);
      const m = logs.filter((l) => l.kind === "run" && l.date >= from).reduce((x, l) => Math.max(x, l.distanceMi ?? 0), 0);
      current = m || null;
      break;
    }
    default:
      current = goal.current ?? null;
  }
  if (current == null || !goal.target) return { current, pct: 0 };
  if (measure?.lowerIsBetter) {
    // Page review (Dec 17, Settings fix 1): with no reading when the goal was made, it starts from the first
    // reading after — so the bar moves from the second weigh-in on.
    const field = goal.measure === "bodyfat" ? "bodyFatPct" : goal.measure === "weight" ? "weightLb" : null;
    const made = goal.createdAt?.slice(0, 10);
    const first = field ? dailyReadings(logs, field).find((d) => !made || d.date >= made)?.value ?? null : null;
    const start = goal.start ?? first ?? current;
    if (start <= goal.target) return { current, pct: 100 };
    return { current, pct: Math.max(0, Math.min(100, Math.round(((start - current) / (start - goal.target)) * 100))) };
  }
  return { current, pct: Math.max(0, Math.min(100, Math.round((current / goal.target) * 100))) };
}

// ---------- LG-3 edit a strength log and re-run its progression ----------

/**
 * A strength log's sets can be edited (and its progression re-run) only when it is the exercise's latest
 * strength log and the exercise is still in the state that log produced. Older logs: later sessions
 * already built on them, so only date and note can change.
 */
export function canRerun(log: LogEntry, exercise: Exercise | undefined, logs: LogEntry[]): boolean {
  if (log.kind !== "strength" || !exercise || !log.prevState || !log.resultState) return false;
  const latest = logs
    .filter((l) => l.kind === "strength" && l.exerciseId === log.exerciseId)
    .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))[0];
  if (latest?.id !== log.id) return false;
  return sameState(exercise.state, log.resultState);
}

/**
 * The exercise's state once this log is deleted: back to what it was before, when this is the lift's latest log and
 * nothing changed since. Otherwise the same state object, unchanged.
 */
export function stateAfterRemoving(log: LogEntry, ex: Exercise, logs: LogEntry[]): ExerciseState {
  if (log.sessionKind === "find") return stateAfterRemovingFind(ex.state, log);
  return canRerun(log, ex, logs) && !sameState(log.prevState!, ex.state) ? log.prevState! : ex.state;
}

/** What the delete question adds about the lift's next session, or "" when the log never moved it. */
export function removeNote(log: LogEntry, ex: Exercise | undefined, logs: LogEntry[]): string {
  if (log.kind !== "strength" || !ex) return "";
  if (stateAfterRemoving(log, ex, logs) !== ex.state) return ` ${ex.name} goes back to its numbers from before this entry.`;
  const moved = !!log.prevState && !!log.resultState && !sameState(log.prevState, log.resultState);
  return moved ? ` ${ex.name}'s next numbers stay as they are; change them in Settings if they're wrong.` : "";
}

function sameState(a: ExerciseState, b: ExerciseState): boolean {
  return JSON.stringify(a, Object.keys(a).sort()) === JSON.stringify(b, Object.keys(b).sort());
}

/** A session counts as skipped on `day`: skipped as a whole, or that one day of a multi-day routine. */
export function skippedOn(item: PlanItem, day: string): boolean {
  return item.status === "skipped" || !!item.skippedDays?.includes(day);
}

// ---------- First run: where Plan opens ----------

/**
 * The week Plan opens on: this week if it has a session, else the week of the next session
 * (a plan made Thursday starts next Monday, so opening on an empty week is a dead end).
 * Returns null when there is no session from this week on.
 */
export function openingWeek(items: PlanItem[], today: string): { week: string; startsOn: string | null } | null {
  const thisWeek = weekStart(today);
  const end = addDays(thisWeek, 6);
  const sessions = items.filter((i) => i.kind === "session" && i.end >= thisWeek);
  if (!sessions.length) return null;
  if (sessions.some((i) => i.start <= end)) return { week: thisWeek, startsOn: null };
  const first = sessions.reduce((a, b) => (b.start < a.start ? b : a)).start;
  return { week: weekStart(first), startsOn: first };
}

/** The next race on the calendar (for the Plan tab's season view), else null. */
export function nextRace(items: PlanItem[], today: string): PlanItem | null {
  return items.filter((i) => i.kind === "milestone" && i.area === "Race" && i.end >= today).sort((a, b) => a.start.localeCompare(b.start))[0] ?? null;
}

/** Within a day, the main training session leads (page review, Dec 17, Today fix 1): strength, then runs, then the rest. */
const AREA_RANK: Record<string, number> = { Strength: 0, Run: 1, Mobility: 2, Review: 3 };

/**
 * Order of a day's sessions on Today: morning routines first (they're done first), then single-day sessions with
 * strength ahead of runs (the hero is the session that loads), then multi-day routines; ties by title.
 */
export function bySessionOrder(a: PlanItem, b: PlanItem): number {
  const group = (i: PlanItem) => (i.area === "Morning" ? 0 : i.start === i.end ? 1 : 2);
  const rank = (i: PlanItem) => AREA_RANK[i.area] ?? 4;
  return group(a) - group(b) || rank(a) - rank(b) || a.title.localeCompare(b.title);
}
