import type { LogEntry } from "../data/model";
import { addDays, daysBetween } from "./dates";

/** Photo sets, oldest first. */
export function photoSets(logs: LogEntry[]): LogEntry[] {
  return logs.filter((l) => l.kind === "photo-set" && l.photos).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

/** BD-2 reminder: due when there's no set yet, or the last one is `everyDays` or more old. */
export function photoDue(logs: LogEntry[], today: string, everyDays = 14): { due: boolean; lastDate: string | null; nextDate: string; daysLeft: number } {
  const sets = photoSets(logs);
  const last = sets.length ? sets[sets.length - 1].date : null;
  if (!last) return { due: true, lastDate: null, nextDate: today, daysLeft: 0 };
  const next = addDays(last, everyDays);
  const left = daysBetween(today, next);
  return { due: left <= 0, lastDate: last, nextDate: next, daysLeft: Math.max(0, left) };
}

export interface MealEstimate {
  name: string;
  kcal: number;
  proteinG: number;
  carbsG?: number;
  fatG?: number;
  confidence?: "low" | "medium" | "high";
}

/** FU-4: check Claude's JSON estimate. Null when it isn't usable. */
export function parseMealEstimate(v: unknown): MealEstimate | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.round(x) : typeof x === "string" && x.trim() !== "" && Number.isFinite(Number(x)) ? Math.round(Number(x)) : undefined);
  const kcal = num(o.kcal ?? o.calories);
  const name = typeof o.name === "string" && o.name.trim() ? o.name.trim().slice(0, 80) : null;
  if (!name || kcal == null || kcal > 5000) return null;
  const conf = o.confidence;
  return {
    name,
    kcal,
    proteinG: num(o.proteinG ?? o.protein) ?? 0,
    carbsG: num(o.carbsG ?? o.carbs),
    fatG: num(o.fatG ?? o.fat),
    confidence: conf === "low" || conf === "medium" || conf === "high" ? conf : undefined,
  };
}

/** Estimate from words ("2 eggs, toast, coffee with milk") instead of a photo. */
export function mealTextPrompt(text: string): string {
  return `Estimate this meal for a calorie and protein log. The person wrote: """${text.slice(0, 400)}"""
Use typical portions unless they give amounts. Return only JSON: {"name": short plain name, "kcal": number, "proteinG": number, "carbsG": number, "fatG": number, "confidence": "low"|"medium"|"high"}.
If it is not food, return {"name": "", "kcal": 0}.`;
}

export const MEAL_PROMPT = `Estimate this meal from the photo for a calorie and protein log.
Return only JSON: {"name": short plain name, "kcal": number, "proteinG": number, "carbsG": number, "fatG": number, "confidence": "low"|"medium"|"high"}.
Estimate the whole plate as shown. If the photo is not food, return {"name": "", "kcal": 0}.`;

export function photoNotePrompt(firstDate: string, newDate: string): string {
  return `These are progress photos of the same person: front, side and back from ${firstDate} (first three images), then front, side and back from ${newDate} (last three).
Write a short note (3 sentences max) on visible changes in body composition between the two dates: shoulders, arms, waist, back, legs.
Be plain and specific; say "hard to tell" where lighting or pose makes it unclear. No praise, no advice, no guesses about weight or body fat numbers.`;
}
