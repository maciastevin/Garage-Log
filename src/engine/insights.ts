import type { LogEntry, PlanItem } from "../data/model";
import { KG_PER_LB } from "../data/model";
import { changeOver, dailyReadings, isStale, latestAverage, weekChange } from "./body";
import { addDays, daysBetween } from "./dates";
import { strengthSeries, weekCompletion, weeklyMiles } from "./stats";
import type { Exercise } from "./types";

/** "in 5 days", "in 2 weeks". */
export function span(days: number): string {
  if (days < 7) return `in ${days} day${days === 1 ? "" : "s"}`;
  const w = Math.round(days / 7);
  return `in ${w} week${w === 1 ? "" : "s"}`;
}

/** The biggest strength gain over the last 4 weeks, as a sentence. */
export function strengthInsight(logs: LogEntry[], exercises: Exercise[], today: string, unit: "lb" | "kg"): string | null {
  let best: { score: number; text: string } | null = null;
  for (const ex of exercises) {
    const { work, tests } = strengthSeries(logs, ex.id);
    const from = addDays(today, -28);
    const weighted = ex.state.method === "two-set";
    const pts = (weighted ? work.filter((p) => p.value > 0) : work).filter((p) => p.date >= from && p.date <= today);
    if (pts.length >= 2) {
      const a = pts[0];
      const b = pts[pts.length - 1];
      const d = b.value - a.value;
      if (d > 0) {
        const shown = weighted ? (unit === "lb" ? Math.round(d / KG_PER_LB) : Math.round(d * 2) / 2) : d;
        const text = weighted
          ? `${ex.name} top set up ${shown} ${unit} ${span(daysBetween(a.date, b.date))}.`
          : `${ex.name} up ${d} rep${d === 1 ? "" : "s"} per set ${span(daysBetween(a.date, b.date))}.`;
        const score = d / Math.max(1, a.value);
        if (!best || score > best.score) best = { score, text };
      }
    }
    const t = tests.filter((p) => p.date >= from && p.date <= today);
    if (t.length >= 2 && t[t.length - 1].value > t[0].value) {
      const d = t[t.length - 1].value - t[0].value;
      const score = d / Math.max(1, t[0].value);
      if (!best || score > best.score) best = { score, text: `${ex.name} max up ${d} rep${d === 1 ? "" : "s"} ${span(daysBetween(t[0].date, t[t.length - 1].date))}.` };
    }
  }
  return best?.text ?? null;
}

/** Up to three plain sentences for the top of Progress: this week, strength, weight, running. */
export function progressInsights(
  input: { logs: LogEntry[]; items: PlanItem[]; exercises: Exercise[]; today: string; weightUnit: "lb" | "kg"; distanceUnit: "mi" | "km" },
): string[] {
  const { logs, items, exercises, today, weightUnit, distanceUnit } = input;
  const out: string[] = [];

  const wk = weekCompletion(items, logs, today);
  // Midweek, judge against what was due by today, not the whole week.
  if (wk.planned > 0) {
    const left = wk.planned - wk.due;
    if (wk.done >= wk.planned) out.push(`Every session this week is done (${wk.done}).`);
    else if (wk.done >= wk.due) out.push(`On track: ${wk.done} done${left > 0 ? `, ${left} still to come this week` : ""}.`);
    else out.push(`${wk.due - wk.done} behind: ${wk.done} of ${wk.due} sessions due so far are done${left > 0 ? `, ${left} still to come` : ""}.`);
  }

  const s = strengthInsight(logs, exercises, today, weightUnit);
  if (s) out.push(s);

  // Same number Fuel shows ("vs a week ago"); before there's a week of weigh-ins, the change since the first.
  const readings = dailyReadings(logs.filter((l) => l.date <= today), "weightLb");
  const wc = weekChange(readings, today);
  const w = wc != null ? { delta: wc, days: 7 } : isStale(latestAverage(readings), today) ? null : changeOver(readings);
  if (w && w.delta !== 0) {
    const v = weightUnit === "kg" ? Math.round(Math.abs(w.delta) * KG_PER_LB * 10) / 10 : Math.abs(w.delta);
    out.push(`Weight ${w.delta < 0 ? "down" : "up"} ${v} ${weightUnit} ${wc != null ? "vs a week ago" : span(w.days)} (7-day average).`);
  }

  const miles = weeklyMiles(logs, today, 2);
  const [last, now] = [miles[0]?.miles ?? 0, miles[1]?.miles ?? 0];
  if (now > 0) {
    const f = (mi: number) => (distanceUnit === "km" ? `${Math.round(mi * 1.609344 * 10) / 10} km` : `${Math.round(mi * 10) / 10} mi`);
    const diff = now - last;
    out.push(`${f(now)} run this week${last > 0 && Math.abs(diff) >= 0.1 ? `, ${f(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than last week` : ""}.`);
  }
  return out.slice(0, 3);
}
