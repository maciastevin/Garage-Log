import type { LogEntry } from "../data/model";
import { KG_PER_LB } from "../data/model";
import { dailyReadings, rollingAverage, weekChange } from "./body";
import { addDays, daysBetween, formatDay } from "./dates";

/** Fat-loss pace as a share of bodyweight per week. */
export const PACES = { gentle: 0.005, steady: 0.0075, fast: 0.01 } as const;
export type Pace = keyof typeof PACES;

/** Daily movement outside training. */
export const JOBS = { desk: 1.2, mixed: 1.3, "on-feet": 1.4 } as const;
export type DayJob = keyof typeof JOBS;

/** Each weekly training day adds this much to the activity multiplier. */
const PER_TRAINING_DAY = 0.06;
const KCAL_PER_LB = 3500;

export interface TargetInput {
  weightLb: number;
  bodyFatPct: number;
  goalBodyFatPct: number;
  pace: Pace;
  trainingDays: number;
  job: DayJob;
  today: string;
  /** Maintenance measured from logs; used instead of the formula when given. */
  measuredTdee?: number | null;
  /** A dated body fat goal (Goals and races): when set, the pace is what reaches the goal by then (pace still caps it). */
  byDate?: string;
}

export interface TargetPlan {
  leanLb: number;
  goalWeightLb: number;
  toLoseLb: number;
  bmr: number;
  tdee: number;
  source: "formula" | "logs";
  kcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  lbPerWeek: number;
  weeks: number;
  date: string | null;
  /** The pace's deficit was trimmed (kept at or above BMR and within 25% of maintenance). */
  trimmed: boolean;
}

const r5 = (n: number) => Math.round(n / 5) * 5;
const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Calories and macros to reach a body fat goal while keeping lean mass.
 * BMR: Katch-McArdle (370 + 21.6 × lean kg). Maintenance: BMR × (job + 0.06 per training day), or measured from logs.
 * Deficit: pace × bodyweight per week (3,500 kcal per lb), never below BMR or more than 25% under maintenance.
 * Protein: the higher of 1 g per lb of goal weight and 2.3 g per kg of lean mass. Fat: 0.3 g per lb. Carbs: the rest.
 */
export function planTargets(i: TargetInput): TargetPlan {
  const leanLb = i.weightLb * (1 - i.bodyFatPct / 100);
  const goalWeightLb = i.goalBodyFatPct < i.bodyFatPct ? leanLb / (1 - i.goalBodyFatPct / 100) : i.weightLb;
  const toLoseLb = Math.max(0, i.weightLb - goalWeightLb);
  const leanKg = leanLb * KG_PER_LB;
  const bmr = 370 + 21.6 * leanKg;
  const formula = bmr * (JOBS[i.job] + PER_TRAINING_DAY * Math.min(7, Math.max(0, i.trainingDays)));
  const tdee = i.measuredTdee ?? formula;

  // Page review (Dec 17), Fuel fix 1: a dated goal sets the pace — just enough to arrive by the date, never more
  // than the chosen pace (B4: about 0.5 lb a week keeps strength rising).
  const capLbPerWeek = i.weightLb * PACES[i.pace];
  const weeksLeft = i.byDate ? daysBetween(i.today, i.byDate) / 7 : 0;
  const wantedLbPerWeek = toLoseLb <= 0 ? 0 : weeksLeft >= 1 ? Math.min(capLbPerWeek, toLoseLb / weeksLeft) : capLbPerWeek;
  const wantedDeficit = (wantedLbPerWeek * KCAL_PER_LB) / 7;
  const maxDeficit = Math.max(0, Math.min(tdee * 0.25, tdee - bmr));
  const deficit = Math.min(wantedDeficit, maxDeficit);
  const kcal = r5(tdee - deficit);
  const lbPerWeek = (deficit * 7) / KCAL_PER_LB;

  const proteinG = r5(Math.max(goalWeightLb * 1.0, leanKg * 2.3));
  const fatG = r5(i.weightLb * 0.3);
  const carbsG = Math.max(0, r5((kcal - proteinG * 4 - fatG * 9) / 4));
  // Arriving on the goal date when it set the pace (and nothing trimmed it), else whole weeks from today.
  const onDate = !!i.byDate && weeksLeft >= 1 && toLoseLb > 0 && wantedLbPerWeek < capLbPerWeek && deficit >= wantedDeficit - 1;
  const weeks = onDate ? Math.ceil(weeksLeft) : lbPerWeek > 0 ? Math.ceil(toLoseLb / lbPerWeek) : 0;
  return {
    leanLb: r1(leanLb),
    goalWeightLb: r1(goalWeightLb),
    toLoseLb: r1(toLoseLb),
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    source: i.measuredTdee != null ? "logs" : "formula",
    kcal,
    proteinG,
    fatG,
    carbsG,
    lbPerWeek: r1(lbPerWeek),
    weeks,
    date: onDate ? i.byDate! : weeks > 0 ? addDays(i.today, weeks * 7) : null,
    trimmed: deficit < wantedDeficit - 1,
  };
}

/**
 * Maintenance measured from the last `days` days: average logged intake minus the energy in the
 * 7-day-average weight change. Needs at least 14 days with meals logged and a week of weigh-in span.
 */
/**
 * Daily kcal for days from `from` to `to` (inclusive) that look fully logged. A day under half the median of the
 * logged days is a partial log (one snack entered), not a low-calorie day, so it's left out (audit, Dec 2026).
 */
export function loggedDays(logs: LogEntry[], from: string, to: string): Map<string, number> {
  const byDay = new Map<string, number>();
  for (const l of logs) {
    if (l.kind !== "meal" || l.date < from || l.date > to || !l.kcal) continue;
    byDay.set(l.date, (byDay.get(l.date) ?? 0) + l.kcal);
  }
  const sorted = [...byDay.values()].sort((a, b) => a - b);
  if (sorted.length < 3) return byDay;
  const median = sorted[Math.floor(sorted.length / 2)];
  for (const [d, k] of byDay) if (k < median * 0.5) byDay.delete(d);
  return byDay;
}

/** Slope of a least-squares line through dated values, per day (one noisy endpoint can't swing it). */
export function slopePerDay(points: { date: string; value: number }[]): number {
  if (points.length < 2) return 0;
  const x0 = points[0].date;
  const xs = points.map((p) => daysBetween(x0, p.date));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = points.reduce((a, p) => a + p.value, 0) / points.length;
  let num = 0, den = 0;
  points.forEach((p, i) => {
    num += (xs[i] - mx) * (p.value - my);
    den += (xs[i] - mx) ** 2;
  });
  return den ? num / den : 0;
}

export function measuredTdee(logs: LogEntry[], today: string, days = 21): { tdee: number; intakeDays: number; spanDays: number } | null {
  const from = addDays(today, -(days - 1));
  const byDay = loggedDays(logs, from, addDays(today, -1)); // today is still being logged
  if (byDay.size < 14) return null;
  const intake = [...byDay.values()].reduce((s, v) => s + v, 0) / byDay.size;
  const avg = rollingAverage(dailyReadings(logs, "weightLb")).filter((a) => a.date >= from && a.date <= today);
  if (avg.length < 2) return null;
  const spanDays = daysBetween(avg[0].date, avg[avg.length - 1].date);
  if (spanDays < 7) return null;
  // A fitted trend, not the two 7-day-average endpoints: a water-heavy first or last week skews endpoints.
  const lbPerDay = slopePerDay(avg);
  return { tdee: Math.round(intake - lbPerDay * KCAL_PER_LB), intakeDays: byDay.size, spanDays };
}

/**
 * B4 "Why these numbers": the targets explained in plain lines, from the calculator's own rules and the latest
 * 7-day weight and body fat. Hand-set targets that differ from the calculator say so.
 */
export function fuelWhy(
  targets: { kcal?: number; proteinG?: number; carbsG?: number; fatG?: number; calc?: { goalBodyFatPct: number; pace: Pace; job: DayJob; trainingDays: number; setOn: string } },
  logs: LogEntry[],
  today: string,
  /** The body fat goal from Goals and races (else the target); its date names the pace. */
  goal?: { pct: number; date?: string } | null,
): string[] {
  if (!targets.kcal) return [];
  const lastOf = <T,>(a: T[]) => a[a.length - 1];
  const w = lastOf(rollingAverage(dailyReadings(logs, "weightLb"), 7))?.value;
  const f = lastOf(rollingAverage(dailyReadings(logs, "bodyFatPct"), 7))?.value;
  const c = targets.calc;
  const out: string[] = [];
  const goalPct = goal?.pct ?? c?.goalBodyFatPct;
  const toward = goalPct ? `toward ${goalPct}% body fat${goal?.date ? ` by ${formatDay(goal.date, false)}` : ""}` : "";
  if (c && w && f) {
    const m = measuredTdee(logs, today);
    const p = planTargets({ weightLb: w, bodyFatPct: f, goalBodyFatPct: goalPct!, pace: c.pace, trainingDays: c.trainingDays, job: c.job, today, measuredTdee: m?.tdee ?? null, byDate: goal?.date });
    // Page review (Dec 18), Fuel fix 1: the pace comes from this target's deficit (3,500 kcal ≈ 1 lb), not the calculator's plan.
    const under = Math.max(0, p.tdee - targets.kcal);
    const pace = Math.round(((under * 7) / KCAL_PER_LB) * 10) / 10;
    out.push(
      `${targets.kcal.toLocaleString("en-US")} kcal: you burn about ${p.tdee.toLocaleString("en-US")} a day (${p.source === "logs" ? "measured from your meals and weigh-ins" : "estimated from your lean mass and activity"}), so about ${under.toLocaleString("en-US")} under that loses roughly ${pace} lb a week ${toward}.`,
    );
    // The scale beside it once there's a week of weigh-ins; 0.3 lb or more apart, say what happens next.
    const wc = weekChange(dailyReadings(logs.filter((l) => l.date <= today), "weightLb"), today);
    if (wc != null) {
      const scale = wc === 0 ? "The scale shows no change vs a week ago (7-day average)" : `The scale shows ${Math.abs(wc)} lb ${wc < 0 ? "down" : "up"} vs a week ago (7-day average)`;
      out.push(Math.abs(-wc - pace) >= 0.3 ? `${scale}. If they stay this far apart, the weekly check-in moves the target.` : `${scale}.`);
    }
    if (Math.abs(p.kcal - targets.kcal) >= 100) out.push(`With today's numbers the calculator would say ${p.kcal.toLocaleString("en-US")} kcal; Claude or the weekly check-in can move it.`);
    if (targets.proteinG) out.push(`Protein ${targets.proteinG} g: about 1 g per lb of your goal weight (${Math.round(p.goalWeightLb)} lb), so muscle stays while fat comes off.`);
  } else {
    out.push(`${targets.kcal.toLocaleString("en-US")} kcal${targets.proteinG ? ` and ${targets.proteinG} g protein` : ""} were set by hand or by Claude${toward ? `, ${toward}` : ""}. Work them out from your body fat goal to see the reasoning.`);
  }
  if (targets.fatG || targets.carbsG) out.push(`${targets.fatG ? `Fat ${targets.fatG} g keeps hormones and joints healthy` : ""}${targets.fatG && targets.carbsG ? "; " : ""}${targets.carbsG ? `carbs ${targets.carbsG} g fill the rest and fuel training` : ""}.`);
  out.push("Food follows the goals in order: on a lighter or very sore day, eat to target rather than cutting further. Pain free and healthy come before lean.");
  return out;
}
