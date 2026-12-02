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
