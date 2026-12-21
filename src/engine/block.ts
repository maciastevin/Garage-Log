/**
 * A training block seen through the philosophy (mockup C1): each week of the current phase gets its job —
 * break, evaluate, correct and build, or test week — read from what the plan holds that week.
 * Rules: docs/barseagle-rules.md, "Block weeks".
 */
import type { PlanItem } from "../data/model";
import { addDays, inRange, weekStart } from "./dates";
import { skippedOn } from "./plan";
import { planBreaks } from "./planEdit";

export type WeekJob = "open" | "break" | "evaluate" | "baselines" | "correct" | "build" | "lighter" | "test";

export const JOB_LABEL: Record<WeekJob, string> = {
  open: "Not planned yet",
  break: "Break · easy movement",
  evaluate: "Evaluate · screen and baselines",
  baselines: "Evaluate · baselines",
  correct: "Correct and build",
  build: "Build",
  lighter: "Lighter week",
  test: "Test week · lighter",
};

export interface BlockWeek {
  n: number;
  start: string;
  end: string;
  job: WeekJob;
  /** What the block card shows (page review, Dec 19): JOB_LABEL, refined by what the week holds. */
  label: string;
  current: boolean;
}

const TEST = /\b(test|benchmark|retest)\b/i;
const EVAL = /\b(screen|baseline|evaluate)\b/i;
const BREAK = /\b(break|easy movement|holiday)\b/i;
const LIGHTER = /\b(easier|lighter|deload)\b/i;

function overlapDays(aStart: string, aEnd: string, bStart: string, bEnd: string): number {
  const from = aStart > bStart ? aStart : bStart;
  const to = aEnd < bEnd ? aEnd : bEnd;
  return to < from ? 0 : Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
}

/** Page review (Dec 18), Plan fix 1: a test day waits for a saved foundation check; starting one before opens the screen. */
export function testNeedsScreen(title: string, screened: boolean): boolean {
  // Only test days and max tests: a planned benchmark (a 2-mile run, a carry) isn't a quality test.
  return !screened && /\btest day\b|\bmax test\b/i.test(title);
}

/** Page review (Dec 18), Today fix 1: the plan's foundation screen session, which starts the screen itself. */
export function isScreenSession(title: string): boolean {
  return /\bfoundation (screen|check)\b/i.test(title) && !/\bretest\b/i.test(title);
}

/** Page review (Dec 19), Start fix 1: the plan's screen sessions on `date` still to do, which any saved screen finishes. */
export function screenSessionsDue(items: PlanItem[], date: string): PlanItem[] {
  return items.filter((i) => i.kind === "session" && i.start <= date && i.end >= date && i.status !== "done" && isScreenSession(i.title));
}

/** The weeks of the phase holding `today` (or the next one), each with its job. `correcting` = an area is at Correct. */
export function blockWeeks(items: PlanItem[], today: string, correcting: boolean, screened = true): { phase: PlanItem; weeks: BlockWeek[] } | null {
  const phases = items.filter((i) => i.kind === "phase").sort((a, b) => a.start.localeCompare(b.start));
  const phase = phases.find((p) => inRange(today, p.start, p.end)) ?? phases.find((p) => p.start > today);
  if (!phase) return null;
  const breaks = planBreaks(items);
  const weeks: BlockWeek[] = [];
  for (let s = weekStart(phase.start), n = 1; s <= phase.end && n <= 8; s = addDays(s, 7), n++) {
    const e = addDays(s, 6);
    const sessions = items.filter((i) => i.kind === "session" && i.start <= e && i.end >= s && i.area !== "Morning" && !skippedOn(i, i.start));
    const titles = sessions.map((i) => i.title);
    // A break phase or milestone covering most of the week (4+ days) makes it a break week (page review, Dec 18).
    const breakDays = breaks.reduce((n, b) => Math.max(n, overlapDays(b.start, b.end, s, e)), 0);
    const hasTests = titles.some((t) => TEST.test(t));
    const prev = weeks[weeks.length - 1]?.job;
    let job: WeekJob;
    if (titles.some((t) => EVAL.test(t))) job = "evaluate";
    // Test days straight after the screen are the baselines; test days later in the block are the lighter test week.
    else if (hasTests) job = prev === "evaluate" ? "baselines" : "test";
    else if (breakDays >= 4) job = "break";
    else if (!sessions.length) job = "open";
    else if (sessions.filter((i) => i.area !== "Review").every((i) => BREAK.test(i.title))) job = "break";
    else if (sessions.some((i) => i.area === "Strength") && sessions.filter((i) => i.area === "Strength").every((i) => LIGHTER.test(`${i.title} ${i.detail ?? ""}`))) job = "lighter";
    else job = correcting ? "correct" : "build";
    // Before the first screen a build week can't know yet whether an area needs correcting.
    const label = job === "evaluate" && !hasTests ? "Evaluate · screen" : job === "build" && !screened ? "Correct / Build · the screen decides" : JOB_LABEL[job];
    weeks.push({ n, start: s < phase.start ? phase.start : s, end: e > phase.end ? phase.end : e, job, label, current: inRange(today, s, e) });
  }
  return { phase, weeks };
}

// ---------- H2 Season: each block on the ladder ----------

/** The ladder step a block aims at, read from its title and description (null when it doesn't say). */
export function phaseStep(p: Pick<PlanItem, "title" | "detail">): 2 | 3 | 4 | 5 | null {
  const t = `${p.title} ${p.detail ?? ""}`;
  if (/\b(peak|taper|race prep|specialis|specializ)/i.test(t)) return 5;
  if (/\b(intensity|weighted|intervals?|power)\b/i.test(t)) return 4;
  if (/\b(correct|evaluate|screen)\b/i.test(t)) return 2;
  if (/\b(build|base|starter)\b/i.test(t)) return 3;
  return null;
}

/**
 * The Season footnote: a coming block that plans intensity or race work while an area is still at Correct stays
 * at Build for that area until it passes (the screen decides, not the calendar).
 */
export function seasonNote(phases: PlanItem[], correctAreas: string[], today: string): string {
  const ahead = phases.filter((p) => p.end >= today && (phaseStep(p) ?? 0) >= 4);
  if (correctAreas.length && ahead.length) {
    return `${ahead[0].title} plans heavier work. Still at Correct: ${correctAreas.join(" and ")}. ${correctAreas.length === 1 ? "That area stays at Build in it until it passes" : "Those areas stay at Build in it until they pass"}, and race prep adjusts.`;
  }
  return "Intensity blocks start only when the screen says the foundation is ready; an area still at Correct stays at Build and race prep adjusts.";
}
