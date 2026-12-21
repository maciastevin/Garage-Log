import type { Food, LogEntry } from "../data/model";
import { addDays } from "./dates";

export interface Totals {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  meals: number;
}

const isMeal = (l: LogEntry) => l.kind === "meal";

/** Meals logged on a date, in time order. */
export function mealsOn(logs: LogEntry[], date: string): LogEntry[] {
  return logs
    .filter((l) => isMeal(l) && l.date === date)
    .sort((a, b) => (a.time ?? "").localeCompare(b.time ?? "") || a.createdAt.localeCompare(b.createdAt));
}

export function dayTotals(logs: LogEntry[], date: string): Totals {
  return mealsOn(logs, date).reduce(
    (t, m) => ({
      kcal: t.kcal + (m.kcal ?? 0),
      proteinG: t.proteinG + (m.proteinG ?? 0),
      carbsG: t.carbsG + (m.carbsG ?? 0),
      fatG: t.fatG + (m.fatG ?? 0),
      meals: t.meals + 1,
    }),
    { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, meals: 0 }
  );
}

/**
 * Average daily intake over the `days` days ending the day before `today` (today is still open).
 * Only days with at least one meal count, so a day you didn't log doesn't read as a fast.
 */
export function averageIntake(logs: LogEntry[], today: string, days = 7): { kcal: number; proteinG: number; daysLogged: number } | null {
  let kcal = 0;
  let protein = 0;
  let n = 0;
  for (let i = 1; i <= days; i++) {
    const t = dayTotals(logs, addDays(today, -i));
    if (t.meals === 0) continue;
    kcal += t.kcal;
    protein += t.proteinG;
    n++;
  }
  return n ? { kcal: Math.round(kcal / n), proteinG: Math.round(protein / n), daysLogged: n } : null;
}

export type MealSlot = "Breakfast" | "Lunch" | "Dinner" | "Snack";

/** Meal slot from a HH:MM time: before 10:30 breakfast, 10:30–15:00 lunch, 17:00–21:30 dinner, else snack. */
export function mealSlot(time: string | undefined): MealSlot {
  if (!time) return "Snack";
  const [h, m] = time.split(":").map(Number);
  const mins = h * 60 + (m || 0);
  if (mins < 10 * 60 + 30) return "Breakfast";
  if (mins < 15 * 60) return "Lunch";
  if (mins >= 17 * 60 && mins <= 21 * 60 + 30) return "Dinner";
  return "Snack";
}

/** Yesterday's meals grouped by slot, for one-tap repeats (FU-3). */
export function yesterdaysSlots(logs: LogEntry[], today: string): { slot: MealSlot; meals: LogEntry[]; kcal: number; proteinG: number }[] {
  const meals = mealsOn(logs, addDays(today, -1));
  const order: MealSlot[] = ["Breakfast", "Lunch", "Dinner", "Snack"];
  return order
    .map((slot) => {
      const ms = meals.filter((m) => mealSlot(m.time) === slot);
      return {
        slot,
        meals: ms,
        kcal: ms.reduce((s, m) => s + (m.kcal ?? 0), 0),
        proteinG: ms.reduce((s, m) => s + (m.proteinG ?? 0), 0),
      };
    })
    .filter((g) => g.meals.length > 0);
}

/** Saved foods, most used first, then most recent. */
export function rankFoods(foods: Food[]): Food[] {
  return [...foods].sort((a, b) => (b.uses ?? 0) - (a.uses ?? 0) || (b.lastUsedAt ?? "").localeCompare(a.lastUsedAt ?? ""));
}

/** Copy a meal's food fields (no id, date or time): used to repeat a meal or log a saved food. */
export function mealFields(m: Pick<LogEntry, "title" | "kcal" | "proteinG" | "carbsG" | "fatG"> | Food) {
  const name = "name" in m ? m.name : m.title;
  return { title: name ?? "Meal", kcal: m.kcal ?? 0, proteinG: m.proteinG ?? 0, carbsG: m.carbsG, fatG: m.fatG };
}

/** Day order of the meal groups on Fuel, with the time a new meal in that group gets. */
export const SLOTS: { slot: MealSlot; time: string }[] = [
  { slot: "Breakfast", time: "07:30" },
  { slot: "Lunch", time: "12:30" },
  { slot: "Snack", time: "15:30" },
  { slot: "Dinner", time: "18:30" },
];

/** A day's meals grouped Breakfast / Lunch / Snack / Dinner, with subtotals. Every slot is listed, empty or not. */
export function mealsBySlot(meals: LogEntry[]): { slot: MealSlot; time: string; meals: LogEntry[]; kcal: number; proteinG: number }[] {
  return SLOTS.map(({ slot, time }) => {
    const ms = meals.filter((m) => mealSlot(m.time) === slot).sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
    return { slot, time, meals: ms, kcal: ms.reduce((s, m) => s + (m.kcal ?? 0), 0), proteinG: ms.reduce((s, m) => s + (m.proteinG ?? 0), 0) };
  });
}

/**
 * Meals that look copied onto another day: same name, same minute and same calories within 2 days,
 * AND entered as a batch (both saved within 10 minutes of each other, or either came in from the Sheet).
 * Eating the same breakfast every morning, or tapping "Same as yesterday", is not a duplicate.
 * Returns the later copy with the one it matches. Pairs marked `dupOk` are left alone.
 */
export function likelyDuplicates(logs: LogEntry[]): { meal: LogEntry; matches: LogEntry }[] {
  const meals = logs.filter((l) => l.kind === "meal" && l.time && !l.dupOk).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const out: { meal: LogEntry; matches: LogEntry }[] = [];
  const key = (m: LogEntry) => `${(m.title ?? "").trim().toLowerCase()}|${m.time}|${m.kcal ?? ""}`;
  for (let i = 0; i < meals.length; i++) {
    for (let j = 0; j < i; j++) {
      const a = meals[j];
      const b = meals[i];
      const batch = a.via === "sheet" || b.via === "sheet" || Math.abs(Date.parse(b.createdAt) - Date.parse(a.createdAt)) <= 10 * 60 * 1000;
      if (a.date !== b.date && batch && key(a) === key(b) && Math.abs(Date.parse(b.date) - Date.parse(a.date)) <= 2 * 864e5) {
        out.push({ meal: b, matches: a });
        break;
      }
    }
  }
  return out;
}

/**
 * Calories the macro goals add up to (4 kcal/g protein and carbs, 9 kcal/g fat), and whether that is more than 5%
 * over the calorie goal, so Settings can warn that they can't all be hit. Null when there's nothing to compare.
 */
export function macroGoalCheck(t: { kcal?: number; proteinG?: number; carbsG?: number; fatG?: number }): { kcal: number; over: boolean } | null {
  if (!t.kcal || (!t.carbsG && !t.fatG)) return null;
  const kcal = Math.round((t.proteinG ?? 0) * 4 + (t.carbsG ?? 0) * 4 + (t.fatG ?? 0) * 9);
  return { kcal, over: kcal > t.kcal * 1.05 };
}

/** Portions offered when logging or changing a meal: share of the serving actually eaten. */
export const PORTIONS: { value: number; label: string }[] = [
  { value: 0.25, label: "¼" },
  { value: 0.5, label: "½" },
  { value: 0.75, label: "¾" },
  { value: 1, label: "1" },
  { value: 1.5, label: "1½" },
  { value: 2, label: "2" },
];

export function portionLabel(p: number | undefined): string | null {
  if (p == null || p === 1) return null;
  const known = PORTIONS.find((x) => x.value === p)?.label;
  return `${known ?? formatPortion(p)} serving${p > 1 ? "s" : ""}`;
}

function formatPortion(p: number): string {
  return String(Math.round(p * 100) / 100);
}

export interface MealNumbers { kcal: number; proteinG: number; carbsG?: number; fatG?: number }

/**
 * Change how much of a meal was eaten. `from` is the portion the numbers are for now (1 for a fresh estimate,
 * the stored `portion` for a logged meal), `to` the new one. Numbers scale from the full serving and round to
 * whole kcal and grams; missing carbs or fat stay missing.
 */
export function scaleMeal(m: MealNumbers, from: number, to: number): MealNumbers {
  const f = to / (from > 0 ? from : 1);
  const r = (v: number | undefined) => (v == null ? undefined : Math.round(v * f));
  return { kcal: Math.round(m.kcal * f), proteinG: Math.round(m.proteinG * f), carbsG: r(m.carbsG), fatG: r(m.fatG) };
}

/**
 * A logged meal at a new portion (audit, Dec 2026): scales from the stored full serving, so ¼ then back to 1 gives
 * the original numbers again. Meals logged before `serving` existed derive it once from their numbers.
 */
export function mealAtPortion(m: { kcal?: number; proteinG?: number; carbsG?: number; fatG?: number; portion?: number; serving?: MealNumbers }, to: number): MealNumbers & { portion: number; serving: MealNumbers } {
  const from = m.portion ?? 1;
  const serving: MealNumbers = m.serving ?? (() => {
    const f = 1 / (from > 0 ? from : 1);
    const r = (v: number | undefined) => (v == null ? undefined : Math.round(v * f * 10) / 10);
    return { kcal: Math.round((m.kcal ?? 0) * f * 10) / 10, proteinG: r(m.proteinG ?? 0)!, carbsG: r(m.carbsG), fatG: r(m.fatG) };
  })();
  return { ...scaleMeal(serving, 1, to), portion: to, serving };
}

/**
 * When the calorie goal moves (weekly check-in), move carbs by the same calories so the macro goals still add up;
 * fat takes it if there's no carb goal. Protein stays. Returns only the fields that change.
 */
export function rebalanceMacros(t: { kcal?: number; carbsG?: number; fatG?: number }, newKcal: number): { carbsG?: number; fatG?: number } {
  const delta = newKcal - (t.kcal ?? newKcal);
  if (!delta) return {};
  if (t.carbsG != null) return { carbsG: Math.max(0, Math.round(t.carbsG + delta / 4)) };
  if (t.fatG != null) return { fatG: Math.max(0, Math.round(t.fatG + delta / 9)) };
  return {};
}

/** Same words in any order, no punctuation: "Crackers (1 serving, 14 crackers)" = "Crackers (14 crackers, 1 serving)". */
export function foodKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9.]+/g, " ").trim().split(/\s+/).sort().join(" ");
}

export interface CalorieConflict {
  food: Food;
  /** Other values logged for the same food in the last 30 days, newest first. */
  others: { kcal: number; date: string; meal: LogEntry }[];
}

/**
 * A saved food whose name matches meals logged at clearly different calories (over 20% apart) since it was last
 * confirmed: one of them is wrong, and every quick-add repeats it (crackers at 130 and 260 kcal, Dec 2026).
 */
export function calorieConflicts(logs: LogEntry[], foods: Food[], today: string): CalorieConflict[] {
  const since = addDays(today, -30);
  const out: CalorieConflict[] = [];
  for (const f of foods) {
    const key = foodKey(f.name);
    const others = logs
      .filter((l) => l.kind === "meal" && l.kcal && l.date >= since && (!f.confirmedAt || l.createdAt > f.confirmedAt) && foodKey(l.title ?? "") === key && (l.portion ?? 1) === 1)
      .filter((l) => Math.abs((l.kcal as number) - f.kcal) > Math.max(f.kcal, l.kcal as number) * 0.2)
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((l) => ({ kcal: l.kcal as number, date: l.date, meal: l }));
    if (others.length) out.push({ food: f, others });
  }
  return out;
}

export type FuelStep = "weigh-in" | "targets" | "same" | "photo" | "add";

/**
 * Fuel's one amber next step (page review, Dec 19): no weigh-in → log one; no targets → work them out; else the
 * current slot's "Same as yesterday" when it's empty and yesterday had it; else a photo of the meal (B4), or
 * Quick add where photos aren't available.
 */
export function fuelNextStep(o: { weighedIn: boolean; hasTargets: boolean; slotEmpty: boolean; sameYesterday: boolean; canPhoto: boolean }): FuelStep {
  if (!o.weighedIn) return "weigh-in";
  if (!o.hasTargets) return "targets";
  if (o.slotEmpty && o.sameYesterday) return "same";
  return o.canPhoto ? "photo" : "add";
}
