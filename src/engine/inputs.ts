/**
 * Plausibility checks for numbers people type. One place, so every form that logs the same thing (Today, Fuel, Log
 * add and Log edit) refuses the same typos. Values are in stored units (lb, miles, minutes, kcal, grams).
 */

export type Check = { error?: string; confirm?: string };

const bad = (v: number | undefined) => v != null && (!Number.isFinite(v) || v < 0);

/** A meal: 0–5,000 kcal (asks above 2,500), macros 0–300 g. */
export function checkMeal(m: { kcal?: number; proteinG?: number; carbsG?: number; fatG?: number }): Check {
  if (m.kcal == null) return { error: "Enter the calories." };
  if (bad(m.kcal) || bad(m.proteinG) || bad(m.carbsG) || bad(m.fatG)) return { error: "Calories and grams can't be negative." };
  if (m.kcal > 5000) return { error: "That's over 5,000 kcal for one meal. Check the number." };
  for (const [k, v] of [["Protein", m.proteinG], ["Carbs", m.carbsG], ["Fat", m.fatG]] as const)
    if (v != null && v > 300) return { error: `${k} over 300 g for one meal. Check the number.` };
  if (m.kcal > 2500) return { confirm: `${m.kcal.toLocaleString("en-US")} kcal is a big meal. Save it anyway?` };
  return {};
}

/** A weigh-in: 60–700 lb, body fat 2–70 %, water 20–90 %, muscle less than body weight. */
export function checkWeighIn(w: { weightLb?: number; bodyFatPct?: number; waterPct?: number; muscleMassLb?: number }): Check {
  if (w.weightLb == null) return { error: "Enter your weight." };
  if (!(w.weightLb >= 60 && w.weightLb <= 700)) return { error: "That weight looks off. Check the number and the unit." };
  if (w.bodyFatPct != null && !(w.bodyFatPct >= 2 && w.bodyFatPct < 70)) return { error: "Body fat is a percentage between 2 and 70. Check the number." };
  if (w.waterPct != null && !(w.waterPct >= 20 && w.waterPct < 90)) return { error: "Water is a percentage between 20 and 90. Check the number." };
  if (w.muscleMassLb != null && !(w.muscleMassLb > 0 && w.muscleMassLb < w.weightLb)) return { error: "Muscle mass should be less than your weight. Check the number and the unit." };
  return {};
}

/** A run: up to 100 mi and 24 hours, average heart rate 30–230. */
export function checkRun(r: { distanceMi?: number; durationMin?: number; avgHr?: number }): Check {
  if (r.distanceMi == null || !(r.distanceMi > 0)) return { error: "Enter the distance." };
  if (r.distanceMi > 100) return { error: "That distance looks off. Check the number and the unit." };
  if (r.durationMin != null && !(r.durationMin > 0 && r.durationMin <= 1440)) return { error: "Time looks off. Use minutes, or h:mm:ss." };
  if (r.avgHr != null && !(r.avgHr >= 30 && r.avgHr <= 230)) return { error: "Average heart rate should be between 30 and 230." };
  return {};
}
