import type { LogEntry, Settings } from "../data/model";
import { roundToStep, twoSetTargets, warmupWeights } from "./progression";
import type { Exercise } from "./types";
import type { Workout, WorkoutLift } from "./workout";

/**
 * Readiness check (audit R4), using the Barseagle rules:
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
}

export interface Advice {
  /** Barseagle intensity for the day, in percent. */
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
  if (r.feel === "off") reasons.push("Slightly off: about 85% today. Same plan, nothing to failure on extras.");
  if (r.feel === "fatigued") reasons.push("Clearly tired: about 60% today. 2-Set lifts become a deload (lighter, stop about 5 reps short).");
  if (shortSleep) reasons.push(`${r.sleepH} h sleep: no max tests or hard skill work today.`);
  const kgOff = PAIN_KG[r.pain];
  const where = r.painWhere?.trim() ? ` (${r.painWhere.trim()})` : "";
  if (r.pain === "niggle") reasons.push(`Niggle${where}: 5 kg lighter than last time on lifts that load it.`);
  if (r.pain === "warmup-off") reasons.push(`Last warm-up set felt off${where}: 10 kg lighter than planned.`);
  if (r.pain === "bad") reasons.push(`Bad pain${where}: 15–20 kg lighter. Stop any lift where pain goes above 3/10.`);
  if (shortSleep && intensity === 100) intensity = 85;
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

/** Advice for a day: the check if done, else easy mode's default (fatigued), else nothing. */
export function adviceForDay(logs: LogEntry[], settings: Settings, date: string): Advice | null {
  const r = readinessOn(logs, date)?.readiness;
  const easy = easyModeOn(settings, date);
  if (!r && !easy) return null;
  const a = adviceFor(r ?? { feel: "fatigued", pain: "none" });
  if (easy && a.intensity === 100) {
    return { ...a, intensity: 85, noMaxTest: true, reasons: [`Not-feeling-100% mode until ${easy.until}: lighter sessions, no max tests.`, ...a.reasons], headline: "Train, a bit lighter." };
  }
  if (easy && !r) return { ...a, reasons: [`Not-feeling-100% mode until ${easy.until}.`, ...a.reasons] };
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
export function applyAdvice(w: Workout, advice: Advice | null, exercises: Exercise[]): Workout {
  if (!advice) return w;
  const blocks = w.blocks.map((b) => {
    if (b.type !== "lift") return b;
    if (b.kind === "test" && advice.noMaxTest) {
      return { ...b, instruction: `Short sleep or a tired day: do this max test on a better-rested day if you can. ${b.instruction}` };
    }
    if (b.kind !== "work" || b.method !== "two-set") return b;
    const ex = exercises.find((e) => e.id === b.exerciseId);
    const deload = advice.intensity === 60;
    const off = Math.max(advice.kgOff, deload ? DELOAD_KG : 0);
    const pct = advice.intensity === 85 && !off ? 0.9 : 1;
    if (!off && pct === 1) return b;
    const targets = twoSetTargets(!!ex?.isPullup);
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
    const lb = (kg: number) => `${kg} kg (${Math.round(kg * 2.2046)} lb)`;
    const why = deload
      ? `Easy day: deload, ${lb(off)} lighter, stop about ${DELOAD_REPS_SHORT} reps short.`
      : off
        ? `Pain check: ${off} kg lighter today.`
        : "Slightly off: about 10% lighter today.";
    return { ...b, sets, light: { why, deload } } as WorkoutLift;
  });
  return { ...w, blocks };
}

/**
 * In-session 2-Set deload (Barseagle): set 1 went badly → the rest of the lift 5–10 kg lighter (7.5), about
 * 5 reps short of failure, then 3 days' rest before training it again. "Badly" = 3+ reps under target.
 */
export function setOneWentBadly(b: WorkoutLift, isPullup: boolean): boolean {
  if (b.method !== "two-set" || b.kind !== "work" || b.light) return false;
  const first = b.sets.find((s) => s.tag === "work");
  if (!first?.done || first.reps == null) return false;
  return first.reps <= twoSetTargets(isPullup)[0] - 3;
}

export function deloadRest(b: WorkoutLift, isPullup: boolean): WorkoutLift {
  const [, t2] = twoSetTargets(isPullup);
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
