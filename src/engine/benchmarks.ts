import type { LogEntry } from "../data/model";

/**
 * Benchmarks (audit R2): four tests for Spartan races, repeated every 4 weeks.
 * Values: seconds for holds and times, kg per hand for the carry.
 */

export interface Benchmark {
  id: string;
  name: string;
  how: string;
  unit: "seconds" | "time" | "kg";
  better: "higher" | "lower";
}

export const BENCHMARKS: Benchmark[] = [
  { id: "dead-hang", name: "Dead hang", how: "Full hang from the bar, one go, until your grip opens.", unit: "seconds", better: "higher" },
  { id: "burpees-30", name: "30 burpees", how: "Chest to the floor, jump at the top. Time for all 30.", unit: "time", better: "lower" },
  { id: "farmer-50m", name: "Farmer carry 50 m", how: "Heaviest pair of dumbbells or kettlebells you can carry 50 m without putting them down. Weight per hand.", unit: "kg", better: "higher" },
  { id: "run-2mi", name: "2-mile run", how: "Flat course, all-out but even. Time.", unit: "time", better: "lower" },
];

export const benchmark = (id: string) => BENCHMARKS.find((b) => b.id === id);

export interface BenchmarkResult {
  benchmark: Benchmark;
  latest?: LogEntry;
  first?: LogEntry;
  /** Latest vs first, signed so positive = better. */
  better: number | null;
  count: number;
}

export function benchmarkResults(logs: LogEntry[]): BenchmarkResult[] {
  return BENCHMARKS.map((b) => {
    const list = logs
      .filter((l) => l.kind === "benchmark" && l.benchmarkId === b.id && (l.value ?? 0) > 0)
      .sort((x, y) => x.date.localeCompare(y.date) || x.createdAt.localeCompare(y.createdAt));
    const first = list[0];
    const latest = list[list.length - 1];
    const better = list.length >= 2 ? (b.better === "higher" ? latest.value! - first.value! : first.value! - latest.value!) : null;
    return { benchmark: b, latest, first, better, count: list.length };
  });
}

/** "1:45" for times, "45 s" for holds, kg shown by the caller in the user's unit. */
export function clockText(seconds: number): string {
  const s = Math.round(seconds);
  return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : `${s} s`;
}

/** Parses "1:45", "105" or "14:30" into seconds. */
export function parseClock(text: string): number | null {
  const t = text.trim();
  const m = /^(\d+):(\d{1,2})$/.exec(t);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  const n = parseFloat(t);
  return Number.isFinite(n) && n > 0 ? n : null;
}
