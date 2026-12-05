import type { LogEntry } from "../data/model";
import { addDays, daysBetween, toDays } from "./dates";

/** The four scale values (GL-6, BD-1). Weight and muscle are stored in lb. */
export type ScaleField = "weightLb" | "bodyFatPct" | "waterPct" | "muscleMassLb";

export interface DayValue {
  /** YYYY-MM-DD */
  date: string;
  value: number;
}

/** One reading per day for a scale field (the latest weigh-in that day), oldest first. */
export function dailyReadings(logs: LogEntry[], field: ScaleField): DayValue[] {
  const byDay = new Map<string, LogEntry>();
  for (const l of logs) {
    if (l.kind !== "weigh-in") continue;
    const v = l[field];
    if (v == null || !Number.isFinite(v)) continue;
    const prev = byDay.get(l.date);
    if (!prev || prev.createdAt < l.createdAt) byDay.set(l.date, l);
  }
  return [...byDay.values()]
    .map((l) => ({ date: l.date, value: l[field] as number }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** 7-day trailing average on each day that has a reading: the mean of readings from day-6 to day. */
export function rollingAverage(readings: DayValue[], days = 7): DayValue[] {
  return readings.map((r) => {
    const from = addDays(r.date, -(days - 1));
    const win = readings.filter((x) => x.date >= from && x.date <= r.date);
    const mean = win.reduce((s, x) => s + x.value, 0) / win.length;
    return { date: r.date, value: Math.round(mean * 10) / 10 };
  });
}

/** The latest 7-day average, or null with no readings. */
export function latestAverage(readings: DayValue[], days = 7): DayValue | null {
  const avg = rollingAverage(readings, days);
  return avg.length ? avg[avg.length - 1] : null;
}

/**
 * When the 7-day average reaches `target`, from a straight-line fit over the last `windowDays` of averages.
 * Null when there is too little data (under 2 weeks of span or 5 readings) or the trend points away from the target.
 * Returns "reached" when the latest average is already at or past the target in the trend's direction.
 */
export function projectTarget(
  readings: DayValue[],
  target: number,
  windowDays = 28
): { date: string; perWeek: number } | "reached" | null {
  const avg = rollingAverage(readings);
  if (avg.length === 0) return null;
  const last = avg[avg.length - 1];
  const from = addDays(last.date, -(windowDays - 1));
  const pts = avg.filter((p) => p.date >= from);
  const span = toDays(last.date) - toDays(pts[0].date);
  if (pts.length < 5 || span < 14) return null;

  const xs = pts.map((p) => toDays(p.date));
  const ys = pts.map((p) => p.value);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  const sxx = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  if (sxx === 0) return null;
  const slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / sxx; // per day
  const perWeek = Math.round(slope * 7 * 100) / 100;

  const gap = target - last.value;
  if (gap === 0) return "reached";
  if (slope === 0 || Math.sign(gap) !== Math.sign(slope)) return null;
  const daysToGo = Math.ceil(gap / slope);
  if (daysToGo > 730) return null; // more than two years out: not a useful projection
  return { date: addDays(last.date, daysToGo), perWeek };
}

/** Weigh-ins that name a scale, oldest first. */
function scaled(logs: LogEntry[]): LogEntry[] {
  return logs
    .filter((l) => l.kind === "weigh-in" && l.scale?.trim())
    .sort((a, b) => (a.date + a.createdAt).localeCompare(b.date + b.createdAt));
}

/** Scales used so far, most recently used first, no duplicates (case-insensitive). */
export function scalesUsed(logs: LogEntry[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const l of scaled(logs).reverse()) {
    const name = l.scale!.trim();
    const key = name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(name);
    }
  }
  return out;
}

export interface ScaleChange {
  /** First day on the new scale. */
  date: string;
  from: string;
  to: string;
}

/** Each time the scale changed between named weigh-ins, oldest first. Weigh-ins with no scale are skipped. */
export function scaleChanges(logs: LogEntry[]): ScaleChange[] {
  const out: ScaleChange[] = [];
  let prev: string | null = null;
  for (const l of scaled(logs)) {
    const name = l.scale!.trim();
    if (prev != null && prev.toLowerCase() !== name.toLowerCase()) out.push({ date: l.date, from: prev, to: name });
    prev = name;
  }
  return out;
}

/**
 * How the 7-day average moved over about `days` days: latest average vs the average on or before
 * `days` earlier (or the first average, if there's at least a week of history). Null when too little data.
 */
export function changeOver(readings: DayValue[], days = 14): { delta: number; days: number } | null {
  const avg = rollingAverage(readings);
  if (avg.length < 2) return null;
  const last = avg[avg.length - 1];
  const cutoff = addDays(last.date, -days);
  const before = [...avg].reverse().find((a) => a.date <= cutoff);
  const base = before ?? (daysBetween(avg[0].date, last.date) >= 7 ? avg[0] : null);
  if (!base) return null;
  return { delta: Math.round((last.value - base.value) * 10) / 10, days: daysBetween(base.date, last.date) };
}

/**
 * R8: US Navy body-fat estimate for men from a tape: 86.010·log10(waist − neck) − 70.041·log10(height) + 36.76
 * (inches). Null when the numbers can't work.
 */
export function navyBodyFat(waistIn: number, neckIn: number, heightIn: number): number | null {
  if (!(waistIn > neckIn) || !(heightIn > 0)) return null;
  const v = 86.01 * Math.log10(waistIn - neckIn) - 70.041 * Math.log10(heightIn) + 36.76;
  return v > 2 && v < 60 ? Math.round(v * 10) / 10 : null;
}

export interface FatCheck {
  latest: number;
  /** Average of the earlier readings it's compared with (same scale, last 14 days). */
  usual: number | null;
  jump: number | null;
  navy: number | null;
  warn: boolean;
  line: string;
}

/**
 * R8: a sanity check on the latest scale body-fat reading. Smart scales swing with water; a jump of more
 * than 2 points from the same scale's recent average, or a gap of more than 3 points from the tape estimate,
 * means "trust the trend, not this number".
 */
export function bodyFatCheck(logs: LogEntry[], heightIn?: number): FatCheck | null {
  const readings = logs
    .filter((l) => l.kind === "weigh-in" && (l.bodyFatPct ?? 0) > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const last = readings[readings.length - 1];
  if (!last) return null;
  const scale = (l: LogEntry) => l.scale?.trim().toLowerCase() ?? "";
  const from = addDays(last.date, -14);
  const earlier = readings.filter((l) => l !== last && l.date >= from && l.date < last.date && scale(l) === scale(last));
  const usual = earlier.length ? Math.round((earlier.reduce((t, l) => t + l.bodyFatPct!, 0) / earlier.length) * 10) / 10 : null;
  const jump = usual != null ? Math.round((last.bodyFatPct! - usual) * 10) / 10 : null;
  const tape = [...logs].filter((l) => l.kind === "weigh-in" && l.waistIn && l.neckIn).sort((a, b) => b.date.localeCompare(a.date))[0];
  const navy = tape && heightIn ? navyBodyFat(tape.waistIn!, tape.neckIn!, heightIn) : null;
  const jumpy = jump != null && Math.abs(jump) > 2;
  const off = navy != null && Math.abs(navy - last.bodyFatPct!) > 3;
  const line = jumpy
    ? `${last.bodyFatPct}% is ${Math.abs(jump!)} points ${jump! > 0 ? "above" : "below"} this scale's recent average. Scales swing with water: trust the trend.`
    : off
      ? `The scale says ${last.bodyFatPct}%; your tape estimate says ${navy}%. Use one method and watch its trend.`
      : navy != null
        ? `Scale ${last.bodyFatPct}%, tape estimate ${navy}%: close enough.`
        : `Scale reads ${last.bodyFatPct}%. Add a waist and neck measurement to cross-check it.`;
  return { latest: last.bodyFatPct!, usual, jump, navy, warn: jumpy || off, line };
}

/**
 * 7-day average now vs the 7-day average a week ago: the one weight change Fuel and Progress both show.
 * Null when either average is stale (its last weigh-in is more than 3 days before its date), so a gap in
 * weigh-ins never shows a months-old difference as "this week".
 */
export function weekChange(readings: DayValue[], today: string): number | null {
  const now = latestAverage(readings.filter((r) => r.date <= today));
  const weekAgo = addDays(today, -7);
  const before = latestAverage(readings.filter((r) => r.date <= weekAgo));
  if (!now || !before) return null;
  if (now.date < addDays(today, -3) || before.date < addDays(weekAgo, -3)) return null;
  return Math.round((now.value - before.value) * 10) / 10;
}

/**
 * True when a 7-day average's latest reading is more than `maxDays` before today. A stale average is shown
 * as "last weigh-in <date>", never as the current 7-day average, and no trend is drawn from it.
 */
export function isStale(avg: DayValue | null | undefined, today: string, maxDays = 7): boolean {
  return !!avg && daysBetween(avg.date, today) > maxDays;
}
