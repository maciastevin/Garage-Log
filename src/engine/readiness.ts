import type { LogEntry, Settings } from "../data/model";
import { roundToStep, twoSetTargets, warmupWeights } from "./progression";
import type { Exercise } from "./types";
import type { Workout, WorkoutLift } from "./workout";

/**
 * Readiness check (audit R4), using the program's rules:
 * - Session intensity by readiness: 100% normal, 80–90% slightly off, ~60% clearly fatigued.
 * - ≤ 6 h sleep → no intense skill session (the app also moves max tests to a better-rested day).
 * - Pain or a "weird" feeling after the warm-up: fine once warm → −5 kg; last warm-up set felt off → −10 kg;
 *   bad → −15–20 kg (the app uses −15). Train lighter; don't skip. Only train where pain stays ≤ 2–3/10.
 * Pure functions; the Today card saves a "readiness" log and Start workout applies the advice.
 */

export type Feel = "good" | "off" | "fatigued";
export type Pain = "none" | "niggle" | "warmup-off" | "bad";

export interface Readiness {
  sleepH?: number;
  feel: Feel;
  pain: Pain;
  /** Where it hurts, free text ("left elbow"). */
  painWhere?: string;
  /** Muscle soreness from earlier training (48 h rule): very sore → a lighter day. Missing = not asked (checks before Dec 11, 2026). */
  sore?: "no" | "some" | "very";
  /** "garmin" when the sleep hours were filled in after the check, once the watch synced. */
  sleepFrom?: "garmin";
}

const FEEL_TEXT: Record<Feel, string> = { good: "Good", off: "Slightly off", fatigued: "Fatigued" };

/** A readiness Log row (page review, Dec 19): "Good · niggle at left elbow · some soreness · 7 h sleep". */
export function readinessLine(r: Readiness): string {
  const at = r.painWhere?.trim() ? ` at ${r.painWhere.trim()}` : "";
  const pain = r.pain === "niggle" ? `niggle${at}` : r.pain === "warmup-off" ? `warm-up felt off${at}` : r.pain === "bad" ? `pain${at}` : "";
  const sore = r.sore === "some" ? "some soreness" : r.sore === "very" ? "very sore" : "";
  return [FEEL_TEXT[r.feel] ?? "Checked in", pain, sore, r.sleepH != null ? `${r.sleepH} h sleep` : ""].filter(Boolean).join(" · ");
}

export interface Advice {
  /** Program intensity for the day, in percent. */
  intensity: 100 | 85 | 60;
  /** Kilograms off 2-Set working weights for pain (0 when none). */
  kgOff: number;
  /** Move max tests and hard skill work to another day. */
  noMaxTest: boolean;
  /** One line per rule that fired, in plain words (R9: every automatic change says why). */
  reasons: string[];
  /** Short headline for the card. */
  headline: string;
}

export const PAIN_KG: Record<Pain, number> = { none: 0, niggle: 5, "warmup-off": 10, bad: 15 };
export const FEEL_INTENSITY: Record<Feel, Advice["intensity"]> = { good: 100, off: 85, fatigued: 60 };

export function adviceFor(r: Readiness): Advice {
  const reasons: string[] = [];
  let intensity = FEEL_INTENSITY[r.feel];
  const shortSleep = r.sleepH != null && r.sleepH <= 6;
  if (r.feel === "off") reasons.push("Slightly off: weights about 10% lighter today. Same plan, nothing to failure on extras.");
  if (r.feel === "fatigued") reasons.push("Clearly tired: an easy day. 2-Set lifts become a deload (7.5 kg lighter, stop about 5 reps short); Bodyweight sets about 40% fewer reps; runs easy and short.");
  if (shortSleep) reasons.push(`${r.sleepH} h sleep: no max tests or hard skill work today.`);
  const kgOff = PAIN_KG[r.pain];
  const where = r.painWhere?.trim() ? ` (${r.painWhere.trim()})` : "";
  if (r.pain === "niggle") reasons.push(`Niggle${where}: 5 kg lighter than last time on lifts that load it.`);
  if (r.pain === "warmup-off") reasons.push(`Last warm-up set felt off${where}: 10 kg lighter than planned.`);
  if (r.pain === "bad") {
    reasons.push(`Bad pain${where}: 15–20 kg lighter. Stop any lift where pain goes above 3/10.`);
    reasons.push("Skip training it and get it checked if there's numbness or tingling, swelling, pain at rest or at night, or a pop when it started.");
  }
  if (r.sore === "very") reasons.push("Very sore: lighter today, and skip anything that loads the sore muscles hard. Sore muscles need about 48 h.");
  if ((shortSleep || r.sore === "very") && intensity === 100) intensity = 85;
  const headline =
    intensity === 100 && !kgOff ? "Good to go: full session." : intensity === 60 ? "Easy day: train lighter, don't skip." : "Train, a bit lighter.";
  return { intensity, kgOff, noMaxTest: shortSleep || intensity === 60, reasons, headline };
}

/** Today's check, if done. */
export function readinessOn(logs: LogEntry[], date: string): (LogEntry & { readiness: Readiness }) | undefined {
  return logs
    .filter((l): l is LogEntry & { readiness: Readiness } => l.kind === "readiness" && l.date === date && !!l.readiness)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

/** R10 "Not feeling 100%": active easy mode on this date. */
export function easyModeOn(settings: Settings, date: string): Settings["easyMode"] | undefined {
  const m = settings.easyMode;
  return m && date >= m.from && date <= m.until ? m : undefined;
}

export const EASY_REASON_TEXT: Record<NonNullable<Settings["easyMode"]>["reason"], string> = {
  sick: "sick",
  "run-down": "run down",
  injury: "niggle or injury",
  busy: "busy stretch",
  medical: "labs or doctor",
};

/** One line for an active lighter-sessions stretch, e.g. "Lighter sessions today · labs or doctor". */
export function easyModeLine(m: NonNullable<Settings["easyMode"]>, date: string, untilText: string): string {
  const when = m.until === date ? "today" : `until ${untilText}`;
  return `Lighter sessions ${when} · ${EASY_REASON_TEXT[m.reason] ?? m.reason}`;
}

/** Advice for a day: the check if done, else easy mode's default (fatigued), else nothing. */
export function adviceForDay(logs: LogEntry[], settings: Settings, date: string): Advice | null {
  const r = readinessOn(logs, date)?.readiness;
  const easy = easyModeOn(settings, date);
  if (!r && !easy) return null;
  const a = adviceFor(r ?? { feel: "fatigued", pain: "none" });
  if (easy && a.intensity === 100) {
    return { ...a, intensity: 85, noMaxTest: true, reasons: [`Lighter sessions${easy.until === date ? " today" : ` until ${easy.until}`}: no max tests.`, ...a.reasons], headline: "Train, a bit lighter." };
  }
  if (easy && !r) return { ...a, reasons: [`Lighter sessions${easy.until === date ? " today" : ` until ${easy.until}`}.`, ...a.reasons] };
  return a;
}

/** Deload numbers from the 2-Set rule: 5–10 kg lighter (the app uses 7.5), about 5 reps short of failure. */
export const DELOAD_KG = 7.5;
export const DELOAD_REPS_SHORT = 5;

/**
 * Apply the day's advice to a new workout (pure). 2-Set work sets get lighter, with the reason on the lift;
 * a max test is kept but its instruction says to move it when sleep was short. The lift is marked `light`
 * so finishing it never moves the working weight up from a lighter day.
 */
export function applyAdvice(w: Workout, advice: Advice | null, exercises: Exercise[], unit: "lb" | "kg" = "kg"): Workout {
  if (!advice) return w;
  const blocks = w.blocks.map((b) => {
    if (b.type !== "lift") return b;
    if (b.kind === "test" && advice.noMaxTest) {
      return { ...b, instruction: `Short sleep or a tired day: do this max test on a better-rested day if you can. ${b.instruction}` };
    }
    if (b.kind === "work" && b.method === "bodyweight") return bodyweightAdvice(b, advice);
    if (b.kind !== "work" || b.method !== "two-set") return b;
    const ex = exercises.find((e) => e.id === b.exerciseId);
    const deload = advice.intensity === 60;
    const off = Math.max(advice.kgOff, deload ? DELOAD_KG : 0);
    // Both cuts stack: a slightly-off day is 10% lighter, and pain takes its kilos off on top (never heavier).
    const pct = advice.intensity === 85 ? 0.9 : 1;
    if (!off && pct === 1) return b;
    const targets = twoSetTargets(!!ex?.isPullup, ex?.targets);
    let wi = 0;
    const sets = b.sets.map((s) => {
      if (s.tag !== "work" || s.weightKg == null) return s;
      const t = targets[wi++] ?? s.targetReps;
      const kg = Math.max(0, roundToStep(s.weightKg * pct - off));
      return { ...s, weightKg: kg, targetReps: deload && t != null ? Math.max(1, t - DELOAD_REPS_SHORT) : s.targetReps };
    });
    // Warm-ups follow the new first working weight (50/70%, legs 20/50/70%).
    const firstKg = sets.find((s) => s.tag === "work")?.weightKg;
    if (ex && firstKg != null) {
      const warm = warmupWeights(firstKg, ex.movement);
      let k = 0;
      for (let i = 0; i < sets.length; i++) if (sets[i].tag === "warmup") sets[i] = { ...sets[i], weightKg: warm[k++] ?? sets[i].weightKg };
    }
    // In the user's unit, rounded to a plate step (the "how much lighter" a person loads).
    const lb = (kg: number) => (unit === "lb" ? `${Math.max(5, Math.round(kg / 0.45359237 / 5) * 5)} lb` : `${kg} kg`);
    const why = deload
      ? `Easy day: deload, ${lb(off)} lighter, stop about ${DELOAD_REPS_SHORT} reps short.`
      : off
        ? pct < 1
          ? `Slightly off and a niggle: 10% lighter, then ${lb(off)} off.`
          : `Pain check: ${lb(off)} lighter today.`
        : "Slightly off: about 10% lighter today.";
    return { ...b, sets, light: { why, deload } } as WorkoutLift;
  });
  return { ...w, blocks };
}

/**
 * Bodyweight Method on a lighter day (Dec 2026): there is no weight to take off, so the cut is in reps.
 * Slightly off or a pain cut → 1 rep fewer per working set; wiped → about 40% fewer. Marked `light`.
 */
function bodyweightAdvice(b: WorkoutLift, advice: Advice): WorkoutLift {
  const deload = advice.intensity === 60;
  if (!deload && advice.intensity === 100 && !advice.kgOff) return b;
  const cut = (t: number) => Math.max(1, deload ? Math.round(t * 0.6) : t - 1);
  const sets = b.sets.map((s) => (s.tag === "work" && s.targetReps != null ? { ...s, targetReps: cut(s.targetReps) } : s));
  const pain = advice.kgOff ? " Use an easier ladder step on anything that loads the sore spot." : "";
  const why = deload ? `Easy day: about 40% fewer reps per set.${pain}` : `Lighter day: 1 rep fewer per set.${pain}`;
  return { ...b, sets, light: { why, deload } };
}

/** What a lighter day means for a run, or null on a normal day (shown on the run on Today). */
export function runAdvice(advice: Advice | null): string | null {
  if (!advice) return null;
  if (advice.intensity === 60) return "Easy day: swap this for an easy 20–30 min walk or jog, or rest.";
  const sleep = advice.noMaxTest ? " Short sleep: no intervals or tempo today." : "";
  if (advice.intensity === 85) return `A bit off: keep it easy under your HR cap and cut it 10–20% if it feels hard.${sleep}`;
  return sleep ? sleep.trim() : null;
}

/**
 * In-session 2-Set deload (from the program): set 1 went badly → the rest of the lift 5–10 kg lighter (7.5), about
 * 5 reps short of failure, then 3 days' rest before training it again. "Badly" = 3+ reps under target.
 */
export function setOneWentBadly(b: WorkoutLift, isPullup: boolean, own?: [number, number]): boolean {
  if (b.method !== "two-set" || b.kind !== "work" || b.light) return false;
  const first = b.sets.find((s) => s.tag === "work");
  if (!first?.done || first.reps == null) return false;
  return first.reps <= twoSetTargets(isPullup, own)[0] - 3;
}

export function deloadRest(b: WorkoutLift, isPullup: boolean, own?: [number, number]): WorkoutLift {
  const [, t2] = twoSetTargets(isPullup, own);
  let seenFirst = false;
  const sets = b.sets.map((s) => {
    if (s.tag !== "work") return s;
    if (!seenFirst) {
      seenFirst = true;
      return s;
    }
    if (s.done) return s;
    const base = s.weightKg ?? 0;
    return { ...s, weightKg: Math.max(0, roundToStep(base - DELOAD_KG)), targetReps: Math.max(1, t2 - DELOAD_REPS_SHORT) };
  });
  return { ...b, sets, light: { why: `Set 1 went badly: deloaded the rest (${DELOAD_KG} kg / 17 lb lighter, about ${DELOAD_REPS_SHORT} reps short). Rest 3 days before this lift again.`, deload: true } };
}

/**
 * Physical-therapy check: the same sore spot reported 3+ times in 14 days, or pain on 4+ of the last 7 checks,
 * is a pattern to get looked at, not a niggle to keep training through.
 */
export function painPattern(logs: LogEntry[], date: string): string | null {
  const from = shiftDays(date, -13);
  const checks = logs
    .filter((l): l is LogEntry & { readiness: Readiness } => l.kind === "readiness" && !!l.readiness && l.date >= from && l.date <= date)
    .sort((a, b) => a.date.localeCompare(b.date));
  const painful = checks.filter((c) => c.readiness.pain !== "none");
  const spots = new Map<string, number>();
  for (const c of painful) {
    const w = c.readiness.painWhere?.trim().toLowerCase();
    if (w) spots.set(w, (spots.get(w) ?? 0) + 1);
  }
  const top = [...spots.entries()].sort((a, b) => b[1] - a[1])[0];
  if (top && top[1] >= 3) return `Pain in your ${top[0]} ${top[1]} times in 2 weeks. Get it checked by a physio or doctor; train around it, not through it.`;
  const week = checks.filter((c) => c.date >= shiftDays(date, -6));
  if (week.filter((c) => c.readiness.pain !== "none").length >= 4) return "Pain on most days this week. Worth getting checked by a physio or doctor before it becomes an injury.";
  return null;
}

function shiftDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/**
 * Pain during a lift (the program: "last warm-up set felt off" = 10 kg lighter): the sets not done yet get 10 kg
 * lighter, same reps, and the lift is logged as a lighter day.
 */
export function painDuringLift(b: WorkoutLift): WorkoutLift {
  const sets = b.sets.map((s) => (s.done || (s.tag !== "work" && s.tag !== "extra") || s.weightKg == null ? s : { ...s, weightKg: Math.max(0, roundToStep(s.weightKg - 10)) }));
  return { ...b, sets, light: { why: "Pain during this lift: the rest is 10 kg (22 lb) lighter. Stop if it goes above 3/10." } };
}
