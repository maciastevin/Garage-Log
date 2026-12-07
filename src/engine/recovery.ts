import type { RecoveryDay } from "../data/model";

/**
 * Garmin recovery numbers for the readiness check (audit R12 / D9). Advice only: the check's own answers
 * still decide the day; these prefill sleep and add a line when HRV or resting heart rate look off.
 */

/** Hours slept → the readiness check's sleep chips (≤5, 6, 7, 8+). */
export function sleepChip(hours: number | undefined): 5 | 6 | 7 | 8 | undefined {
  if (hours == null || !(hours > 0)) return undefined;
  if (hours < 5.5) return 5;
  if (hours < 6.5) return 6;
  if (hours < 7.5) return 7;
  return 8;
}

// Round to whole minutes first, so 6.995 h reads 7 h 00 m, not 6 h 60 m.
const hm = (h: number) => {
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} m`;
};

export interface RecoveryNote {
  day: RecoveryDay;
  /** "Garmin: 6 h 30 m sleep · score 72 · HRV 48 (balanced) · resting HR 55" */
  line: string;
  /** Reasons to lean easier today, if any. */
  flags: string[];
  /** One plain sentence: the day in a word, the way a coach would say it. */
  verdict: string;
}

/** Today's numbers vs the 7 days before. Resting HR 5+ above its average, or HRV LOW/POOR/UNBALANCED, is a flag. */
export function recoveryNote(days: RecoveryDay[], date: string): RecoveryNote | null {
  const day = days.find((d) => d.date === date);
  if (!day) return null;
  const parts: string[] = [];
  if (day.sleepH != null) parts.push(`${hm(day.sleepH)} sleep`);
  if (day.sleepScore != null) parts.push(`score ${day.sleepScore}`);
  if (day.hrvAvg != null) parts.push(`HRV ${day.hrvAvg}${day.hrvStatus ? ` (${day.hrvStatus.toLowerCase()})` : ""}`);
  if (day.restingHr != null) parts.push(`resting HR ${day.restingHr}`);
  if (!parts.length) return null;
  const flags: string[] = [];
  const status = day.hrvStatus?.toUpperCase();
  if (status === "LOW" || status === "POOR" || status === "UNBALANCED") flags.push(`HRV is ${status.toLowerCase()} against your baseline: lean toward "Slightly off".`);
  else if (day.hrvAvg != null && day.hrvWeeklyAvg && day.hrvAvg < day.hrvWeeklyAvg * 0.85) flags.push(`HRV ${day.hrvAvg} is well under your 7-day ${day.hrvWeeklyAvg}: lean toward "Slightly off".`);
  if (day.sleepH != null && day.sleepH < 6) flags.push(`Under 6 hours of sleep: keep today's sets honest, no grinding.`);
  const before = days.filter((d) => d.date < date && d.date >= shift(date, -7) && d.restingHr != null);
  if (day.restingHr != null && before.length >= 3) {
    const avg = before.reduce((t, d) => t + d.restingHr!, 0) / before.length;
    if (day.restingHr >= avg + 5) flags.push(`Resting HR ${day.restingHr} is ${Math.round(day.restingHr - avg)} above your week: possible fatigue or illness coming on.`);
  }
  const verdict = flags.length
    ? flags.length > 1 ? "Recovery looks low today. Go a little easier." : "One sign of fatigue today. Train, but don't push extra."
    : day.hrvAvg != null || day.restingHr != null ? "Recovery looks normal: train as planned." : "Sleep logged; no heart data yet.";
  return { day, line: `Garmin: ${parts.join(" · ")}`, flags, verdict };
}

function shift(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// ---------- daily movement: steps and calories burned ----------

export interface Movement {
  date: string;
  steps?: number;
  stepGoal?: number;
  /** Steps as a share of the goal, 0–100+. */
  stepPct?: number;
  activeKcal?: number;
  totalKcal?: number;
  /** Average steps over the 7 days before `date` that have a count (needs 3+). */
  avgSteps?: number;
}

/** The day's Garmin steps and calories, plus the week-before step average. Null when Garmin sent neither. */
export function movementOn(days: RecoveryDay[], date: string): Movement | null {
  const day = days.find((d) => d.date === date);
  if (!day || (day.steps == null && day.activeKcal == null && day.totalKcal == null)) return null;
  const before = days.filter((d) => d.date < date && d.date >= shift(date, -7) && d.steps != null);
  const m: Movement = { date, steps: day.steps, stepGoal: day.stepGoal, activeKcal: day.activeKcal, totalKcal: day.totalKcal };
  if (day.steps != null && day.stepGoal) m.stepPct = Math.round((day.steps / day.stepGoal) * 100);
  if (before.length >= 3) m.avgSteps = Math.round(before.reduce((t, d) => t + d.steps!, 0) / before.length / 10) * 10;
  return m;
}

/**
 * Eaten vs burned for the Fuel screen. Advice only: the calorie target already allows for training, so the
 * burn is never added back to the budget. Today's burn is "so far" (it grows through the day).
 */
/**
 * "Garmin: burned 1,270 kcal as of 2:15 PM (105 active)". Today's total is only as fresh as Garmin's cloud,
 * which lags the watch until it syncs, so today names the time (`asOf`, local "YYYY-MM-DDTHH:MM") when known.
 */
export function burnLine(eatenKcal: number, totalKcal: number | undefined, activeKcal: number | undefined, isToday: boolean, asOf?: string): string | null {
  if (totalKcal == null || totalKcal <= 0) return null;
  const so = isToday ? (asOf ? ` as of ${clockTime(asOf)}` : " so far") : "";
  const active = activeKcal != null ? ` (${activeKcal.toLocaleString("en-US")} active)` : "";
  const gap = totalKcal - eatenKcal;
  const net = isToday ? "" : gap >= 0 ? ` · ${gap.toLocaleString("en-US")} under what you burned` : ` · ${Math.abs(gap).toLocaleString("en-US")} over what you burned`;
  return `Garmin: burned ${totalKcal.toLocaleString("en-US")} kcal${so}${active}${net}`;
}

/** "2026-12-05T14:15" → "2:15 PM" (wall-clock time as written, no time-zone shift). */
export function clockTime(local: string): string {
  const h = Number(local.slice(11, 13)), m = local.slice(14, 16);
  return `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`;
}

/**
 * Garmin freshness line for Today (Dec 2026). Garage Log only sees what the watch has synced to Garmin Connect,
 * so when last night's sleep or today's run isn't in yet, say so and how to fix it instead of showing blanks.
 */
export function garminFreshness(o: { asOf?: string; fetchedAt?: string; sleepMissing: boolean; runMissing: boolean }): { line: string; waiting: boolean } {
  const when = o.asOf ? `Garmin updated ${clockTime(o.asOf)}` : o.fetchedAt ? "Garmin checked" : "No Garmin data for today yet";
  const missing = [o.sleepMissing ? "last night's sleep" : "", o.runMissing ? "today's run" : ""].filter(Boolean);
  if (!missing.length) return { line: `${when}.`, waiting: false };
  return { line: `${when}. Waiting on ${missing.join(" and ")}: open Garmin Connect to sync your watch, then Sync now.`, waiting: true };
}
