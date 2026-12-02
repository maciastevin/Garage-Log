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

const hm = (h: number) => `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, "0")} m`;

export interface RecoveryNote {
  day: RecoveryDay;
  /** "Garmin: 6 h 30 m sleep · score 72 · HRV 48 (balanced) · resting HR 55" */
  line: string;
  /** Reasons to lean easier today, if any. */
  flags: string[];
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
  const before = days.filter((d) => d.date < date && d.date >= shift(date, -7) && d.restingHr != null);
  if (day.restingHr != null && before.length >= 3) {
    const avg = before.reduce((t, d) => t + d.restingHr!, 0) / before.length;
    if (day.restingHr >= avg + 5) flags.push(`Resting HR ${day.restingHr} is ${Math.round(day.restingHr - avg)} above your week: possible fatigue or illness coming on.`);
  }
  return { day, line: `Garmin: ${parts.join(" · ")}`, flags };
}

function shift(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
