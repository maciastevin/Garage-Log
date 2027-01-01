/**
 * Ten-quality tests (Garage Log training philosophy, Dec 2026): one headline test per quality, run over a 3-day
 * test week, each saved with the conditions it was done under so retests compare like with like.
 * Pure functions; Progress and the test day show what these return.
 *
 * Rules: docs/training-rules.md, "Quality tests". Tests and targets: the Training Philosophy doc (a published
 * battery; marked targets are Garage Log's own).
 */
import type { LogEntry } from "../data/model";
import { QUALITIES, type Quality } from "./qualities";
import type { Exercise } from "./types";
import { ladder as ladderAt, type BodyArea, type Ladder } from "./foundation";
import { dailyReadings, latestAverage } from "./body";
import { addDays, formatDay } from "./dates";

export type TestUnit = "reps" | "seconds" | "time" | "m" | "score" | "ffmi";

export interface QualityTest {
  /** Saved as LogEntry.benchmarkId. */
  id: string;
  quality: Quality;
  name: string;
  how: string;
  unit: TestUnit;
  better: "higher" | "lower";
  /** Day of the test week (0 = not on a test day: computed from other data). */
  day: 0 | 1 | 2 | 3;
  /** Areas that must be past Correct before this test loads them. */
  needs: BodyArea[];
  /** Hours of rest the tested area needs first. */
  restHours: number;
  /** Target, if any (the unit's own number). */
  target?: number;
  targetText?: string;
}

export const QUALITY_TESTS: QualityTest[] = [
  { id: "t-broad-jump", quality: "power", name: "Broad jump", how: "Both feet, swing the arms, land and hold. Best of 3, measured to the back heel.", unit: "m", better: "higher", day: 1, needs: ["hips", "ankles"], restHours: 72, targetText: "≈ your height" },
  { id: "t-sprint-40", quality: "speed", name: "40 m sprint", how: "Standing start, flat ground. Best of 2, full rest between.", unit: "seconds", better: "lower", day: 1, needs: ["hips", "ankles"], restHours: 72 },
  { id: "t-shuttle-5105", quality: "agility", name: "5-10-5 shuttle", how: "Start at the middle cone: 5 yd one way, 10 back, 5 to the middle. Touch each line. Best of 2 each way: once turning left first, once right first.", unit: "seconds", better: "lower", day: 1, needs: ["hips", "ankles"], restHours: 72 },
  { id: "t-allout-60", quality: "anaerobic", name: "60 s all-out", how: "60 seconds as far as you can (run or bike), then stand still: heart rate at the finish and 1 minute later.", unit: "m", better: "higher", day: 1, needs: ["ankles"], restHours: 48, targetText: "HR drops 30+ in 1 min" },
  { id: "t-pullups-max", quality: "strength", name: "Strict pull-ups", how: "Dead hang, chin over the bar, no kip. One set to failure.", unit: "reps", better: "higher", day: 2, needs: [], restHours: 48, target: 15 },
  { id: "t-dips-max", quality: "strength", name: "Dips", how: "Shoulders below the elbows, lock out at the top. One set to failure.", unit: "reps", better: "higher", day: 2, needs: [], restHours: 48, target: 20 },
  { id: "t-lsit", quality: "gymnastics", name: "L-sit hold", how: "Parallettes or the floor, legs straight and level. Hold until the heels drop.", unit: "seconds", better: "higher", day: 2, needs: [], restHours: 48, target: 30 },
  { id: "t-pushups", quality: "endurance", name: "Push-ups nonstop", how: "Chest to the floor, lock out at the top, no pauses. Any break ends the test.", unit: "reps", better: "higher", day: 2, needs: [], restHours: 48, target: 25 },
  { id: "t-cooper", quality: "cardio", name: "12-minute run (Cooper)", how: "Flat course or track, even pace, as far as you can in 12 minutes. Distance in metres.", unit: "m", better: "higher", day: 3, needs: ["ankles"], restHours: 48, target: 50, targetText: "VO2 max 50+" },
  { id: "t-mobility", quality: "mobility", name: "Mobility screen", how: "The 8 mobility checks of the foundation screen.", unit: "score", better: "higher", day: 0, needs: [], restHours: 0, target: 24 },
  { id: "t-ffmi", quality: "hypertrophy", name: "Muscle index (FFMI)", how: "From your 7-day weight, body fat and height.", unit: "ffmi", better: "higher", day: 0, needs: [], restHours: 0, target: 20, targetText: "goal 20+" },
];

export const testById = (id: string) => QUALITY_TESTS.find((t) => t.id === id);

export const TEST_DAYS: { day: 1 | 2 | 3; title: string; note: string }[] = [
  { day: 1, title: "Day 1", note: "Screen retest, then fast and explosive tests while fresh, the 60 s all-out last" },
  { day: 2, title: "Day 2", note: "Upper-body max tests, then the L-sit and push-ups" },
  { day: 3, title: "Day 3", note: "The 12-minute run on its own day" },
];

/** Same-conditions checklist saved with every result. */
export const CONDITIONS = [
  { id: "rested", label: "Rested 48 h for this area (72 h for legs)" },
  { id: "warmup", label: "Same warm-up as last test" },
  { id: "clean", label: "Full range, count clean reps only" },
  { id: "video", label: "Filmed it" },
] as const;

/** How a ticked condition reads on a Log row (page review, Dec 19): "rested · same warm-up". */
export const CONDITION_SHORT: Record<string, string> = { rested: "rested", warmup: "same warm-up", clean: "clean reps", video: "filmed" };

export interface TestData {
  /** Condition ids ticked when the result was saved. */
  conditions: string[];
  /** 60 s all-out: heart rate at the finish and 1 minute later. */
  hrEnd?: number;
  hr1?: number;
  /** 5-10-5 shuttle: best time turning left first and right first (seconds). The result is the faster. */
  left?: number;
  right?: number;
}

/** A side gap this big (seconds) is worth a note: one way of changing direction is weaker. */
export const SIDE_GAP = 0.2;

/** The shuttle's two directions, the gap and the slower side; null without both. */
export function sideGap(d: TestData | undefined): { left: number; right: number; gap: number; slower: "left" | "right" } | null {
  if (!d?.left || !d?.right) return null;
  const gap = Math.round(Math.abs(d.left - d.right) * 100) / 100;
  return { left: d.left, right: d.right, gap, slower: d.left > d.right ? "left" : "right" };
}

/** VO2 max from a 12-minute run (Cooper): (metres − 504.9) / 44.73. */
export function cooperVo2(metres: number): number {
  return Math.round(((metres - 504.9) / 44.73) * 10) / 10;
}

/** Normalized FFMI: lean kg / height m² + 6.1 × (1.8 − height m). Null without all three. */
export function ffmi(weightLb: number | null | undefined, bodyFatPct: number | null | undefined, heightIn: number | null | undefined): number | null {
  if (!weightLb || bodyFatPct == null || !heightIn) return null;
  const kg = weightLb * 0.45359237;
  const m = heightIn * 0.0254;
  const lean = kg * (1 - bodyFatPct / 100);
  return Math.round((lean / (m * m) + 6.1 * (1.8 - m)) * 10) / 10;
}

export interface TestResult {
  test: QualityTest;
  /** Latest result (the unit's own number; Cooper = metres). */
  value: number | null;
  date: string | null;
  previous: number | null;
  /** Latest vs previous, signed so positive = better. */
  change: number | null;
  /** Shown value, e.g. "12 pull-ups", "VO2 max ≈ 46". */
  text: string;
  /** "goal 15", "≈ height 1.80 m". */
  targetLine: string;
  /** null = no target. */
  metTarget: boolean | null;
  /** `counted: false` = logged but not counted (conditions not met, or an unconfirmed drop). */
  history: { date: string; value: number; note?: string; counted?: boolean }[];
  /** Set when the newest result didn't become the headline: why, and what to do. */
  retest: string | null;
}

/** A result counts toward the headline only when the area was rested and warmed up the same (testing rules). */
export const COUNT_CONDITIONS = ["rested", "warmup"] as const;
/** A drop bigger than this share is retested once before it replaces the headline. */
export const DROP_SHARE = 0.1;

/**
 * Testing rules on the headline (page review, Dec 17, Progress fix 1; Training Philosophy: same conditions, retest
 * once before reacting to a drop over 10%). Results logged without "rested" and "same warm-up" are kept with a mark
 * and the previous counted result stays the headline. A counted result more than 10% worse than the headline waits
 * for one more counted result that confirms it. Results saved before conditions existed (no test data) count.
 */
export function countResults(
  history: { date: string; value: number; note?: string; conditions?: string[] }[],
  better: "higher" | "lower",
): { history: { date: string; value: number; note?: string; counted: boolean }[]; retest: string | null } {
  const out: { date: string; value: number; note?: string; counted: boolean }[] = [];
  let head: number | null = null;
  let pendingDrop = false;
  let retest: string | null = null;
  const worseBy = (v: number, h: number) => (better === "higher" ? (h - v) / h : (v - h) / h);
  for (const h of history) {
    const clean = !h.conditions || COUNT_CONDITIONS.every((c) => h.conditions!.includes(c));
    const drop = head != null && head > 0 && worseBy(h.value, head) > DROP_SHARE;
    let counted = clean;
    if (clean && drop && !pendingDrop) {
      counted = false;
      pendingDrop = true;
    } else if (clean) {
      pendingDrop = false;
    }
    if (counted) head = h.value;
    out.push({ date: h.date, value: h.value, note: h.note, counted });
  }
  const last = out[out.length - 1];
  if (last && !last.counted) {
    const h0 = history[history.length - 1];
    const clean = !h0.conditions || COUNT_CONDITIONS.every((c) => h0.conditions!.includes(c));
    retest = !clean
      ? `Not counted: rested and same warm-up weren't ticked.${head != null && worseBy(last.value, head) > DROP_SHARE ? " Retest on a better day." : ""}`
      : "More than 10% down: retest on a better day before it counts.";
  }
  return { history: out, retest };
}

function fmt(t: QualityTest, v: number): string {
  switch (t.unit) {
    case "reps":
      return `${v} ${t.id === "t-pullups-max" ? "pull-ups" : t.id === "t-dips-max" ? "dips" : t.id === "t-pushups" ? "push-ups" : "reps"}`;
    case "seconds":
      return `${Math.round(v * 100) / 100} s`;
    case "m":
      return t.id === "t-cooper" ? `VO2 max ≈ ${cooperVo2(v)}` : `${Math.round(v * 100) / 100} m`;
    case "score":
      return `${v} / 24`;
    case "ffmi":
      return `FFMI ${v}`;
    default:
      return String(v);
  }
}

export interface MeasureInput {
  logs: LogEntry[];
  today: string;
  heightIn?: number;
  ladder?: Ladder;
}

/** Every result of one test, oldest first (test-day logs only). */
function testLogs(logs: LogEntry[], id: string, today: string): LogEntry[] {
  return logs
    .filter((l) => l.kind === "benchmark" && l.benchmarkId === id && l.value != null && l.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

export function testResult(t: QualityTest, m: MeasureInput): TestResult {
  let history: { date: string; value: number; note?: string; conditions?: string[]; counted?: boolean }[];
  if (t.id === "t-mobility") {
    // Mobility comes from screens: the mobility checks' running total after each screen.
    // One point per screen (page review, Dec 19), so the change since the last screen shows.
    const days = [...new Set(m.logs.filter((l) => l.kind === "screen" && l.screen && l.date <= m.today).map((l) => l.date))].sort();
    history = m.ladder && m.ladder.screened ? days.map((d) => ({ date: d, value: ladderAt(m.logs, d).totals.mobility })) : [];
  } else if (t.id === "t-ffmi") {
    const w = latestAverage(dailyReadings(m.logs, "weightLb"));
    const f = latestAverage(dailyReadings(m.logs, "bodyFatPct"));
    const v = ffmi(w?.value, f?.value, m.heightIn);
    history = v != null && w ? [{ date: w.date, value: v }] : [];
  } else {
    history = testLogs(m.logs, t.id, m.today).map((l) => {
      const d = l.test;
      const g = t.id === "t-shuttle-5105" ? sideGap(d) : null;
      const note = t.id === "t-allout-60" && d?.hrEnd && d?.hr1 ? `HR −${d.hrEnd - d.hr1} at 1 min` : g ? `L ${g.left} s · R ${g.right} s` : undefined;
      return { date: l.date, value: l.value!, note, conditions: d?.conditions };
    });
  }
  const counted = countResults(history, t.better);
  history = counted.history;
  // With nothing counted yet, the newest result still shows (marked by `retest`) rather than an empty row.
  const counts = history.filter((h) => h.counted !== false);
  const kept = counts.length ? counts : history.slice(-1);
  const last = kept[kept.length - 1];
  const prev = kept.length >= 2 ? kept[kept.length - 2] : null;
  const value = last?.value ?? null;
  const change = value != null && prev ? Math.round((t.better === "higher" ? value - prev.value : prev.value - value) * 100) / 100 : null;

  let targetLine = t.targetText ?? (t.target != null ? `goal ${t.target}${t.unit === "seconds" ? " s" : t.unit === "reps" ? "+" : ""}` : "");
  let metTarget: boolean | null = null;
  if (t.id === "t-broad-jump" && m.heightIn) {
    const h = Math.round(m.heightIn * 0.0254 * 100) / 100;
    targetLine = `≈ height ${h} m`;
    if (value != null) metTarget = value >= h;
  } else if (t.id === "t-cooper") {
    if (value != null) metTarget = cooperVo2(value) >= 50;
  } else if (t.id === "t-allout-60") {
    const n = last?.note ? Number(/−(\d+)/.exec(last.note)?.[1]) : NaN;
    if (Number.isFinite(n)) metTarget = n >= 30;
  } else if (t.target != null && value != null) {
    metTarget = t.better === "higher" ? value >= t.target : value <= t.target;
  }
  const text = value == null ? "" : `${fmt(t, value)}${last?.note ? ` · ${last.note}` : ""}`;
  return { test: t, value, date: last?.date ?? null, previous: prev?.value ?? null, change, text, targetLine, metTarget, history, retest: counted.retest };
}

/** One result per quality for Progress: strength shows pull-ups (dips sit in its detail). */
export function qualityResults(m: MeasureInput): TestResult[] {
  return QUALITY_TESTS.filter((t) => t.id !== "t-dips-max")
    .sort((a, b) => QUALITIES.indexOf(a.quality) - QUALITIES.indexOf(b.quality))
    .map((t) => testResult(t, m));
}

/** A test waits while any area it loads is still at Evaluate or Correct. */
export function testLocked(t: QualityTest, l: Ladder | undefined): string | null {
  if (!l || !t.needs.length) return null;
  const weak = l.areas.filter((a) => t.needs.includes(a.area) && a.stage <= 2);
  if (!weak.length) return null;
  return `Waits until ${weak.map((a) => a.label.toLowerCase()).join(" and ")} ${weak.length === 1 ? "passes" : "pass"} ${weak[0].stage === 1 ? "the screen" : "the retest"}`;
}

/** Pain-free days: days with a readiness check that said no pain, out of days checked, over the last `days`. */
export function painFreeDays(logs: LogEntry[], today: string, days = 30): { free: number; checked: number } {
  const from = addDays(today, -(days - 1));
  const byDay = new Map<string, boolean>();
  for (const l of logs) {
    if (l.kind !== "readiness" || !l.readiness || l.date < from || l.date > today) continue;
    const ok = l.readiness.pain === "none";
    byDay.set(l.date, (byDay.get(l.date) ?? true) && ok);
  }
  return { free: [...byDay.values()].filter(Boolean).length, checked: byDay.size };
}

/**
 * One pull-up number everywhere (page review, Dec 19): the newer of the latest counted test-day result and the
 * Bodyweight Method's tested max. The tested max is dated by its workout max test; with no such log it is the
 * current working state, so it counts as the newest. Ten qualities, the goal card, Road to 2-Set and the test
 * screen all read this.
 */
export function pullupNumber(logs: LogEntry[], exercises: Exercise[], today: string): { value: number; date: string } | null {
  const t = QUALITY_TESTS.find((x) => x.id === "t-pullups-max")!;
  const tests = testLogs(logs, t.id, today);
  const { history } = countResults(tests.map((l) => ({ date: l.date, value: l.value!, conditions: l.test?.conditions })), t.better);
  const counted = history.filter((h) => h.counted !== false);
  const test = counted.length ? counted[counted.length - 1] : null;
  const pull = exercises.find((e) => e.isPullup);
  const max = pull?.state.method === "bodyweight" ? pull.state.testedMax : null;
  let fromMax: { value: number; date: string } | null = null;
  if (max != null) {
    const log = logs
      .filter((l) => l.kind === "strength" && l.exerciseId === pull!.id && l.sessionKind === "test" && l.date <= today && l.sets?.[0]?.reps === max)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    // A practice max (saved not counted, page review Dec 19) sets starting sets but isn't the number.
    if (!log?.notCounted) fromMax = { value: max, date: log?.date ?? today };
  }
  if (!test) return fromMax;
  if (!fromMax) return { value: test.value, date: test.date };
  return fromMax.date >= test.date ? fromMax : { value: test.value, date: test.date };
}

/** The strength row reads `pullupNumber`. */
export function strengthFromExercises(r: TestResult, exercises: Exercise[], logs: LogEntry[] = [], today = "9999-12-31"): TestResult {
  const n = pullupNumber(logs, exercises, today);
  if (!n || (r.value === n.value && r.date === n.date)) return r;
  if (r.value != null && r.date && r.date > n.date) return r;
  return { ...r, value: n.value, date: n.date, text: `${n.value} pull-ups`, metTarget: n.value >= 15 };
}

/** One line for the result in Log. */
/** Page review (Dec 18), Progress fix 1: a result without rested and same warm-up ticked asks "Count this result?" before it saves. */
export function needsCountChoice(conditions: string[]): boolean {
  return !COUNT_CONDITIONS.every((c) => conditions.includes(c));
}

/** "Yes, rested and warmed up": the conditions with both counting ones ticked. */
export function withCountConditions(conditions: string[]): string[] {
  return [...new Set([...conditions, ...COUNT_CONDITIONS])];
}

/**
 * A quality test's Log row (page review, Dec 17, Log fix 1): the result, then whether it counts under the testing
 * rules (`countResults`, the same call Progress uses) and the change since the last counted result:
 * "12 pull-ups · not counted: rested and same warm-up weren't ticked", "10 pull-ups · first test", "12 pull-ups · +2 since Nov 6".
 */
export function testLogLine(logs: LogEntry[], l: LogEntry): string | null {
  const t = testById(l.benchmarkId ?? "");
  const head = testSummary(l, false);
  if (!t || !head) return null;
  const all = testLogs(logs, t.id, "9999-12-31");
  const i = all.findIndex((x) => x.id === l.id);
  // Its ticked conditions follow (page review, Dec 19); "rested and same warm-up weren't ticked" isn't contradicted.
  const ticked = (only?: string[]) => CONDITIONS.filter((c) => l.test?.conditions?.includes(c.id) && (!only || only.includes(c.id))).map((c) => ` · ${CONDITION_SHORT[c.id]}`).join("");
  if (i < 0) return head + ticked();
  const { history } = countResults(all.map((x) => ({ date: x.date, value: x.value!, conditions: x.test?.conditions })), t.better);
  const me = history[i];
  if (!me.counted) {
    const clean = !l.test?.conditions || COUNT_CONDITIONS.every((c) => l.test!.conditions!.includes(c));
    return `${head} · ${clean ? "not counted: more than 10% down, retest on a better day" : "not counted: rested and same warm-up weren't ticked"}${ticked(clean ? undefined : ["clean", "video"])}`;
  }
  const prev = history.slice(0, i).reverse().find((h) => h.counted);
  if (!prev) return `${head} · first test${ticked()}`;
  const diff = Math.round((me.value - prev.value) * 100) / 100;
  if (diff === 0) return `${head} · same as ${formatDay(prev.date, false)}${ticked()}`;
  const unit = t.unit === "seconds" ? " s" : t.unit === "m" ? " m" : "";
  return `${head} · ${diff > 0 ? "+" : "−"}${Math.abs(diff)}${unit} since ${formatDay(prev.date, false)}${ticked()}`;
}

export function testSummary(l: LogEntry, named = true): string | null {
  const t = testById(l.benchmarkId ?? "");
  if (!t || l.value == null) return null;
  const note = t.id === "t-allout-60" && l.test?.hrEnd && l.test?.hr1 ? ` · HR −${l.test.hrEnd - l.test.hr1} at 1 min` : "";
  const extra = t.id === "t-cooper" ? ` · ${Math.round(l.value)} m` : "";
  return `${named ? `${t.name}: ` : ""}${fmt(t, l.value)}${extra}${note}`;
}
