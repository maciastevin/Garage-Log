import type { LogEntry } from "../data/model";
import { addDays } from "./dates";
import type { Workout } from "./workout";

/**
 * Training load (audit R3): session effort (0–10) × minutes, the session-RPE method.
 * A week more than 30% above the average of the 4 weeks before it gets a warning.
 * Sessions without an effort use a typical one, so old logs still count: strength 6, run 4, routine 2.
 */

export const DEFAULT_EFFORT = { strength: 6, run: 4, routine: 2 } as const;
export const LOAD_JUMP = 1.3;

export interface Session {
  date: string;
  minutes: number;
  effort: number;
  estimated: boolean;
  kind: "strength" | "run" | "routine";
}

const capMin = (m: number) => Math.max(0, Math.min(240, m));
const TYPICAL_MIN = { strength: 60, routine: 15 } as const;

/** Every training session with minutes and effort: finished workouts, runs, and routines logged without a workout. */
export function sessions(logs: LogEntry[], workouts: Workout[]): Session[] {
  const out: Session[] = [];
  const workoutIds = new Set<string>();
  for (const w of workouts) {
    if (w.status !== "finished" || !w.finishedAt) continue;
    workoutIds.add(w.id);
    const lifts = w.blocks.some((b) => b.type === "lift");
    const kind = lifts ? "strength" : "routine";
    const elapsed = (Date.parse(w.finishedAt) - Date.parse(w.startedAt)) / 60000;
    // A workout left open for hours (started, then finished the next day) isn't hours of training: past 3 h the
    // clock is ignored and a typical session length is used instead.
    const leftOpen = !w.garmin?.durationMin && elapsed > 180;
    const mins = w.garmin?.durationMin ?? (leftOpen ? TYPICAL_MIN[kind] : elapsed);
    out.push({ date: w.date, minutes: capMin(Math.round(mins)), effort: w.effort ?? DEFAULT_EFFORT[kind], estimated: w.effort == null || leftOpen, kind });
  }
  for (const l of logs) {
    if (l.kind === "run" && l.durationMin) {
      out.push({ date: l.date, minutes: capMin(l.durationMin), effort: l.effort ?? DEFAULT_EFFORT.run, estimated: l.effort == null, kind: "run" });
    } else if (l.kind === "mobility" && !(l.workoutId && workoutIds.has(l.workoutId))) {
      out.push({ date: l.date, minutes: 15, effort: l.effort ?? DEFAULT_EFFORT.routine, estimated: l.effort == null, kind: "routine" });
    }
  }
  return out;
}

export const sessionLoad = (s: Pick<Session, "minutes" | "effort">) => Math.round(s.minutes * s.effort);

/** Load in the 7 days ending on `end` (inclusive). */
export function loadIn(all: Session[], end: string): number {
  const from = addDays(end, -6);
  return all.filter((s) => s.date >= from && s.date <= end).reduce((t, s) => t + sessionLoad(s), 0);
}

export interface LoadCheck {
  /** Last 7 days. */
  week: number;
  /** Average of the 4 weeks before. */
  base: number;
  ratio: number | null;
  warn: boolean;
  /** Load per 7-day block, oldest first (5 blocks, the last is this week). */
  history: number[];
  estimated: number;
  line: string;
}

export function loadCheck(logs: LogEntry[], workouts: Workout[], today: string): LoadCheck {
  const all = sessions(logs, workouts);
  const history = [4, 3, 2, 1, 0].map((k) => loadIn(all, addDays(today, -7 * k)));
  const week = history[4];
  const prior = history.slice(0, 4);
  const filled = prior.filter((v) => v > 0);
  const base = filled.length >= 2 ? Math.round(filled.reduce((a, b) => a + b, 0) / filled.length) : 0;
  const ratio = base > 0 ? Math.round((week / base) * 100) / 100 : null;
  const warn = ratio != null && ratio > LOAD_JUMP;
  const estimated = all.filter((s) => s.estimated && s.date >= addDays(today, -6) && s.date <= today).length;
  const line =
    ratio == null
      ? "Building a baseline: two weeks of sessions give a comparison."
      : warn
        ? `This week is ${Math.round((ratio - 1) * 100)}% above your usual. Keep the next hard day easy.`
        : ratio < 0.7
          ? "Lighter week than usual."
          : "In your usual range.";
  return { week, base, ratio, warn, history, estimated, line };
}
