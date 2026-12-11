/**
 * A training block seen through the philosophy (mockup C1): each week of the current phase gets its job —
 * break, evaluate, correct and build, or test week — read from what the plan holds that week.
 * Rules: docs/barseagle-rules.md, "Block weeks".
 */
import type { PlanItem } from "../data/model";
import { addDays, inRange, weekStart } from "./dates";
import { skippedOn } from "./plan";

export type WeekJob = "open" | "break" | "evaluate" | "correct" | "build" | "test";

export const JOB_LABEL: Record<WeekJob, string> = {
  open: "Not planned yet",
  break: "Break · easy movement",
  evaluate: "Evaluate · screen and baselines",
  correct: "Correct and build",
  build: "Build",
  test: "Test week · lighter",
};

export interface BlockWeek {
  n: number;
  start: string;
  end: string;
  job: WeekJob;
  current: boolean;
}

const TEST = /\b(test|benchmark|retest)\b/i;
const EVAL = /\b(screen|baseline|evaluate)\b/i;
const BREAK = /\b(break|easy movement|holiday)\b/i;

/** The weeks of the phase holding `today` (or the next one), each with its job. `correcting` = an area is at Correct. */
export function blockWeeks(items: PlanItem[], today: string, correcting: boolean): { phase: PlanItem; weeks: BlockWeek[] } | null {
  const phases = items.filter((i) => i.kind === "phase").sort((a, b) => a.start.localeCompare(b.start));
  const phase = phases.find((p) => inRange(today, p.start, p.end)) ?? phases.find((p) => p.start > today);
  if (!phase) return null;
  const weeks: BlockWeek[] = [];
  for (let s = weekStart(phase.start), n = 1; s <= phase.end && n <= 8; s = addDays(s, 7), n++) {
    const e = addDays(s, 6);
    const sessions = items.filter((i) => i.kind === "session" && i.start <= e && i.end >= s && i.area !== "Morning" && !skippedOn(i, i.start));
    const titles = sessions.map((i) => i.title);
    let job: WeekJob;
    if (titles.some((t) => EVAL.test(t))) job = "evaluate";
    else if (titles.some((t) => TEST.test(t))) job = "test";
    else if (!sessions.length) job = "open";
    else if (titles.every((t) => BREAK.test(t))) job = "break";
    else job = correcting ? "correct" : "build";
    weeks.push({ n, start: s < phase.start ? phase.start : s, end: e > phase.end ? phase.end : e, job, current: inRange(today, s, e) });
  }
  return { phase, weeks };
}
