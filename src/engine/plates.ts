/**
 * P2: plates per side for a loaded weight. `total` and `bar` are in the user's unit. Greedy from the
 * heaviest plate is exact for standard plate sets. What can't be made with the smallest plate is `left`.
 */
export const PLATES = { lb: [45, 35, 25, 10, 5, 2.5], kg: [25, 20, 15, 10, 5, 2.5, 1.25] } as const;

export function platesPerSide(total: number, unit: "lb" | "kg", bar = 0): { plates: number[]; left: number } | null {
  if (!(total > 0)) return null;
  let side = (total - bar) / 2;
  if (side <= 0) return { plates: [], left: 0 };
  const plates: number[] = [];
  for (const p of PLATES[unit]) {
    while (side >= p - 1e-9) {
      plates.push(p);
      side = Math.round((side - p) * 1000) / 1000;
    }
  }
  return { plates, left: Math.round(side * 2 * 100) / 100 };
}

/** "45 · 25 · 10" (repeats as "45 × 2", the same × as sets × reps). */
export function platesText(plates: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < plates.length; ) {
    let j = i;
    while (j < plates.length && plates[j] === plates[i]) j++;
    out.push(j - i > 1 ? `${plates[i]} × ${j - i}` : String(plates[i]));
    i = j;
  }
  return out.join(" · ");
}
