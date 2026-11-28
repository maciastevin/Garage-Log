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
