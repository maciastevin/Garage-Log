import { KG_PER_LB, KM_PER_MI, type Settings } from "../data/model";

const r1 = (n: number) => Math.round(n * 10) / 10;

export function showDistance(mi: number, s: Settings): string {
  return s.distanceUnit === "km" ? `${r1(mi * KM_PER_MI)} km` : `${r1(mi)} mi`;
}
export function distanceToMi(value: number, s: Settings): number {
  return s.distanceUnit === "km" ? value / KM_PER_MI : value;
}
export function showWeight(lb: number, s: Settings): string {
  return s.weightUnit === "kg" ? `${r1(lb * KG_PER_LB)} kg` : `${r1(lb)} lb`;
}
export function weightToLb(value: number, s: Settings): number {
  return s.weightUnit === "kg" ? value / KG_PER_LB : value;
}
export function minutesLabel(min: number): string {
  const total = Math.round(min * 60);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}
/** Pace per mile or km, from canonical miles + minutes. */
export function paceLabel(mi: number, min: number, s: Settings): string {
  const dist = s.distanceUnit === "km" ? mi * KM_PER_MI : mi;
  if (!dist) return "";
  return `${minutesLabel(min / dist)}/${s.distanceUnit}`;
}
/** Parse "32:15", "1:02:03" or "32.5" into minutes. */
export function parseMinutes(input: string): number | undefined {
  const t = input.trim();
  if (!t) return undefined;
  if (t.includes(":")) {
    const parts = t.split(":").map(Number);
    if (parts.some((n) => Number.isNaN(n))) return undefined;
    return parts.reduce((a, n) => a * 60 + n, 0) / 60;
  }
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : undefined;
}
/** Lift weights are stored in kg; show them in the user's unit (whole pounds, or kg to 0.5). */
export function liftLabel(kg: number, unit: "lb" | "kg"): string {
  return unit === "lb" ? `${Math.round(kg / KG_PER_LB)} lb` : `${Math.round(kg * 2) / 2} kg`;
}
/** A prescribed weight, rounded to what a gym loads: 5 lb steps, or 0.5 kg. */
export function planLiftLabel(kg: number, unit: "lb" | "kg"): string {
  return unit === "lb" ? `${Math.round(kg / KG_PER_LB / 5) * 5} lb` : `${Math.round(kg * 2) / 2} kg`;
}
export function liftToKg(value: number, unit: "lb" | "kg"): number {
  return unit === "lb" ? value * KG_PER_LB : value;
}
export function kgToLiftUnit(kg: number, unit: "lb" | "kg"): number {
  return unit === "lb" ? Math.round(kg / KG_PER_LB) : Math.round(kg * 2) / 2;
}

/**
 * A lift weight after an edit form: unchanged text keeps the stored kilos exactly (a found weight is kept, not
 * rounded); changed text is converted from the display unit. Blank or invalid text keeps the stored value.
 */
export function editedLiftKg(storedKg: number, shownText: string, typedText: string, unit: "lb" | "kg"): number {
  if (typedText.trim() === shownText.trim()) return storedKg;
  const n = parseFloat(typedText);
  if (!Number.isFinite(n) || n < 0) return storedKg;
  return Math.round(liftToKg(n, unit) * 100) / 100;
}

/**
 * Any edited number shown in the user's unit: unchanged text keeps the stored value exactly (no lb → kg → lb drift),
 * blank clears it, changed text is converted back with `toStored`. NaN means the text isn't a number.
 */
export function editedNumber(stored: number | undefined, shownText: string, typedText: string, toStored: (n: number) => number = (n) => n): number | undefined {
  if (typedText.trim() === shownText.trim()) return stored;
  if (!typedText.trim()) return undefined;
  const n = parseFloat(typedText);
  return Number.isFinite(n) ? toStored(n) : NaN;
}

/** A stored number shown for editing in the user's unit, to 1 decimal place. */
export function shownNumber(stored: number | undefined, toShown: (n: number) => number = (n) => n): string {
  return stored == null ? "" : String(Math.round(toShown(stored) * 10) / 10);
}

/** The one number formatter: en-US grouping ("1,150"), at most `digits` decimals, never float noise. */
export function formatNum(n: number, digits = 0): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: digits });
}

/** A change with its sign: "+1.2", "−0.8" (a real minus, U+2212), "0". `show` formats the size. */
export function signed(n: number, show: (abs: number) => string = (a) => formatNum(a, 1)): string {
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${show(Math.abs(n))}`;
}
