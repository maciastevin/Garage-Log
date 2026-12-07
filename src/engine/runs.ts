import type { LogEntry, PlanItem } from "../data/model";
import { addDays } from "./dates";

/**
 * Run coaching (audit R6): easy runs get a heart-rate cap, each logged run is checked against it, and
 * weekly mileage is checked against the week before (about 10% more at most).
 */

export const RAMP = 1.1;

/** Easy, recovery, zone 2 and long runs are run easy; tempo, intervals, hills and races aren't. */
export function isEasyRun(title: string): boolean {
  if (/tempo|interval|repeat|hill|race|fartlek|threshold|test|time trial|stride/i.test(title)) return false;
  return /easy|recovery|zone ?2|\bz2\b|long|base|aerobic|jog/i.test(title);
}

/** The target line for a planned run, or null. */
export function runTarget(item: Pick<PlanItem, "title">, cap: number | undefined): string | null {
  if (!cap || !isEasyRun(item.title)) return null;
  return `Easy: keep heart rate under ${cap}. Walk the hills if you need to.`;
}

/** After a run: how it did against the cap (needs avg HR). 3 beats of slack. */
export function runCheck(log: Pick<LogEntry, "avgHr" | "title">, cap: number | undefined): { ok: boolean; line: string } | null {
  if (!cap || !log.avgHr || (log.title && !isEasyRun(log.title))) return null;
  const over = log.avgHr - cap;
  if (over > 3) return { ok: false, line: `Avg HR ${log.avgHr}, ${over} over your easy cap. Slow down next time; easy should feel easy.` };
  return { ok: true, line: `Avg HR ${log.avgHr}: inside your easy cap.` };
}

const miles = (logs: LogEntry[], from: string, to: string) =>
  Math.round(logs.filter((l) => l.kind === "run" && l.date >= from && l.date <= to).reduce((t, l) => t + (l.distanceMi ?? 0), 0) * 10) / 10;

export interface Ramp {
  thisWeek: number;
  lastWeek: number;
  /** Most this 7-day block should reach: last week + 10%, at least +1 mile. */
  limit: number;
  warn: boolean;
}

/** Miles in the last 7 days vs the 7 before. Small bases get at least +1 mile of room. */
export function mileageRamp(logs: LogEntry[], today: string): Ramp {
  const thisWeek = miles(logs, addDays(today, -6), today);
  const lastWeek = miles(logs, addDays(today, -13), addDays(today, -7));
  const limit = Math.round(Math.max(lastWeek * RAMP, lastWeek + 1) * 10) / 10;
  return { thisWeek, lastWeek, limit, warn: lastWeek > 0 && thisWeek > limit };
}

/** Miles named in a planned run's title ("Long run 2.5 mi easy" → 2.5), or null. */
export function plannedMiles(title: string): number | null {
  const m = /(\d+(?:\.\d+)?)\s*(mi|mile|miles)\b/i.exec(title);
  return m ? Number(m[1]) : null;
}

/**
 * Title for a run logged against a planned one: the plan's title, with what was actually run when it's
 * more than 10% off ("Long run 2.5 mi easy (ran 1.7 mi)"), so the log and Sheet don't read as the plan.
 */
export function runLogTitle(planTitle: string, distanceMi: number | undefined, shown: (mi: number) => string): string {
  const planned = plannedMiles(planTitle);
  if (!planned || !distanceMi || Math.abs(distanceMi - planned) / planned <= 0.1) return planTitle;
  return `${planTitle} (ran ${shown(distanceMi)})`;
}
