import { KG_PER_LB } from "../data/model";
import type { LogEntry, Settings } from "../data/model";
import { dailyReadings, rollingAverage } from "./body";
import { addDays, weekStart } from "./dates";
import { PACES, loggedDays, measuredTdee } from "./targets";

/**
 * Weekly check-in (audit R5): last week's trend, intake and a calorie proposal, shown on Sundays.
 * Proposal rules (adaptive, like MacroFactor's): with measured maintenance, target = maintenance minus the
 * pace's deficit; without it, nudge by 100 kcal when the loss is under half or over 1.5× the pace.
 * A change is never more than 200 kcal a week. Without measured maintenance nothing changes while intake is
 * far off the target (hit the target first); days that look partly logged are left out of intake. Intake = the 7 days before today (today is still being logged). Rounded to 25 kcal.
 */

export const MAX_STEP = 200;
const r25 = (n: number) => Math.round(n / 25) * 25;

export interface CheckIn {
  weekOf: string;
  weightNow: number | null;
  weightChange: number | null;
  goalChange: number | null;
  intakeAvg: number | null;
  intakeDays: number;
  currentKcal: number | null;
  proposedKcal: number | null;
  reason: string;
}

/** The week a check-in on `today` covers: the Monday of today's week. */
export const checkinWeek = (today: string) => weekStart(today);

export function weeklyCheckIn(logs: LogEntry[], settings: Settings, today: string, weekOf = checkinWeek(today)): CheckIn {
  const avg = rollingAverage(dailyReadings(logs, "weightLb"));
  const at = (d: string) => [...avg].reverse().find((a) => a.date <= d && a.date > addDays(d, -4));
  const now = at(today);
  const before = at(addDays(today, -7));
  const weightChange = now && before ? Math.round((now.value - before.value) * 10) / 10 : null;
  const calc = settings.targets?.calc;
  const goalChange = now && calc ? -Math.round(now.value * PACES[calc.pace] * 10) / 10 : null;

  // The 7 finished days before today: today is still being logged, and a half-logged day reads as a low one.
  const from = addDays(today, -7), to = addDays(today, -1);
  const days = loggedDays(logs, from, to); // partly logged days are left out
  const intakeDays = days.size;
  const intakeAvg = intakeDays ? Math.round([...days.values()].reduce((a, b) => a + b, 0) / intakeDays) : null;
  const currentKcal = settings.targets?.kcal ?? null;

  const base = { weekOf, weightNow: now ? Math.round(now.value * 10) / 10 : null, weightChange, goalChange, intakeAvg, intakeDays, currentKcal };
  const keep = (reason: string) => ({ ...base, proposedKcal: null, reason });

  // Shown in the user's unit; stored and computed in lb.
  const u = settings.weightUnit;
  const conv = (n: number) => (u === "kg" ? Math.round(n * KG_PER_LB * 10) / 10 : n);
  const fw = (n: number) => fmt(conv(n));
  const aw = (n: number) => Math.abs(conv(n));
  if (currentKcal == null) return keep("No calorie target yet. Set one with the calculator in Settings → Targets.");
  if (intakeDays < 4) return keep(`Only ${intakeDays} day${intakeDays === 1 ? "" : "s"} of meals logged this week. Log 4+ days to adjust.`);
  if (weightChange == null) return keep("Not enough weigh-ins to see a trend. Weigh in most mornings.");
  const clamp = (k: number) => r25(Math.max(currentKcal - MAX_STEP, Math.min(currentKcal + MAX_STEP, k)));
  const tdee = measuredTdee(logs, today);
  // Measured maintenance already uses what you actually ate, so it can adjust even when intake is off target.
  // Without it, the nudge rules assume the target was eaten, so they wait until it is.
  if (!(tdee && goalChange != null) && intakeAvg != null && Math.abs(intakeAvg - currentKcal) > currentKcal * 0.1) {
    return keep(`You averaged ${intakeAvg.toLocaleString("en-US")} kcal against ${currentKcal.toLocaleString("en-US")}. Hit the target for a week before changing it.`);
  }
  if (tdee && goalChange != null) {
    const target = clamp(tdee.tdee + (goalChange * 3500) / 7);
    if (Math.abs(target - currentKcal) < 50) return keep(`On pace (${fw(weightChange)} ${u} vs ${fw(goalChange)} ${u} goal). Measured maintenance ≈ ${tdee.tdee.toLocaleString("en-US")} kcal.`);
    return { ...base, proposedKcal: target, reason: `Measured maintenance ≈ ${tdee.tdee.toLocaleString("en-US")} kcal over ${tdee.intakeDays} logged days; ${target.toLocaleString("en-US")} keeps your ${fw(goalChange)} ${u}/week pace.` };
  }
  if (goalChange == null || goalChange >= 0) return keep(`Weight ${fw(weightChange)} ${u} this week. No pace set, so the target stays.`);
  if (weightChange > goalChange * 0.5) {
    return { ...base, proposedKcal: clamp(currentKcal - 100), reason: weightChange >= 0 ? `Weight ${fw(weightChange)} ${u} vs a ${aw(goalChange)} ${u}/week loss goal: 100 kcal less.` : `Lost ${aw(weightChange)} ${u} vs a ${aw(goalChange)} ${u} goal: 100 kcal less.` };
  }
  if (weightChange < goalChange * 1.5) {
    return { ...base, proposedKcal: clamp(currentKcal + 100), reason: `Lost ${aw(weightChange)} ${u}, faster than the ${aw(goalChange)} ${u} goal: 100 kcal more to protect muscle.` };
  }
  return keep(`On pace: ${fw(weightChange)} ${u} vs ${fw(goalChange)} ${u} goal. Same target.`);
}

const fmt = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");

/** The check-in decision for a week, if made. */
export function checkinDone(logs: LogEntry[], weekOf: string): LogEntry | undefined {
  return logs.find((l) => l.kind === "checkin" && l.checkin?.weekOf === weekOf);
}

/**
 * Show the check-in on Sunday, and on Monday if last week's wasn't done. A week with nothing logged in it
 * (a brand-new user) gets no check-in: there's nothing to review yet.
 */
export function checkinDue(logs: LogEntry[], today: string): string | null {
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay();
  const week = dow === 0 ? checkinWeek(today) : dow === 1 ? checkinWeek(addDays(today, -1)) : null;
  if (!week || checkinDone(logs, week)) return null;
  const end = addDays(week, 6);
  return logs.some((l) => l.kind !== "checkin" && l.date >= week && l.date <= end) ? week : null;
}
