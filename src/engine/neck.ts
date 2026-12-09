/**
 * Craniovertebral angle from a side photo (app rule, Dec 9 2026): the published forward-head measure, the angle at C7
 * between the horizontal and the line up to the ear's tragus. Under 50° is commonly read as a forward head, under
 * 45.5° as moderate to severe (Physiother Theory Pract 2022). Lower = further forward.
 *
 * The pose model has no C7 and puts its "ear" point about 3 cm in front of the tragus, so both points come from
 * the person's outline (MediaPipe's segmentation mask):
 * - Tragus: at the ear point's height, 47 % of the way from the back of the head to the nose tip. Placed by hand on
 *   Tevin's 3 side photos (Dec 9): 45–48 %; the rule put it within 3 px (≈4 mm) of the hand point.
 * - C7: on the back-of-neck outline, the first point below the neck's deepest curve where the outline turns back
 *   toward the upper back faster than 1 px per 2 px down (slope 0.5). Within 7 px (≈1 cm) of the hand point.
 * On those photos the angle came within 1.4–2.8° of the hand-placed angle. Three photos of one person: the
 * shares are a first calibration, checked again as more photos come in (docs/posture-tests.md).
 * Rules: docs/barseagle-rules.md, "Craniovertebral angle".
 */
import type { Pt } from "./posture";

export interface Mask { data: ArrayLike<number>; width: number; height: number }

export const TRAGUS_SHARE = 0.47;
export const C7_SLOPE = 0.5;
/** Published cut-offs: at or above 50° reads as normal; under 45.5° as moderate to severe. */
export const CVA_LIMITS = { mild: 50, notable: 45.5 } as const;

/**
 * Tragus and C7 in mask pixels, or null when the outline doesn't give a clear neck (hair over the neck, hood,
 * arms up). `ear`, `nose` and `shoulder` are the pose points in the same pixels; the person faces +x when the nose
 * is right of the ear.
 */
export function neckPoints(mask: Mask, ear: Pt, nose: Pt, shoulder: Pt): { tragus: Pt; c7: Pt } | null {
  const { data, width: w, height: h } = mask;
  let max = 0;
  for (let i = 0; i < data.length; i += 97) if (data[i] > max) max = data[i];
  if (!max) return null;
  const thr = max > 1.5 ? 127 : 0.5;
  const inside = (x: number, y: number) => data[y * w + x] > thr;
  const dir = nose.x >= ear.x ? 1 : -1;
  /** The back edge of the outline on row y: the outermost inside pixel on the side away from the face. */
  const backEdge = (y: number): number | null => {
    if (y < 0 || y >= h) return null;
    if (dir === 1) { for (let x = 0; x < w; x++) if (inside(x, y)) return x; }
    else { for (let x = w - 1; x >= 0; x--) if (inside(x, y)) return x; }
    return null;
  };
  const ey = Math.round(ear.y);
  const back = backEdge(ey);
  if (back == null || Math.abs(nose.x - back) < 5) return null;
  const tragus: Pt = { x: back + TRAGUS_SHARE * (nose.x - back), y: ear.y, v: 1 };

  // Back-of-neck outline from the ear's height to a little below the shoulder point, as "forward" distance.
  const y1 = Math.min(h - 1, Math.round(shoulder.y + 0.3 * (shoulder.y - ear.y)));
  if (y1 - ey < 20) return null;
  const ys: number[] = [], f: number[] = [];
  for (let y = ey; y <= y1; y++) {
    const x = backEdge(y);
    if (x == null) return null;
    ys.push(y); f.push(x * dir);
  }
  // Smooth over 5 rows.
  const sm = f.map((_, i) => {
    let s = 0, n = 0;
    for (let k = -2; k <= 2; k++) if (f[i + k] != null) { s += f[i + k]; n++; }
    return s / n;
  });
  // Deepest point of the neck's curve: the most forward back edge in the upper 80 %.
  let iv = 5;
  for (let i = 5; i < Math.floor(sm.length * 0.8); i++) if (sm[i] > sm[iv]) iv = i;
  const k = 4;
  for (let i = iv + k; i < sm.length - k; i++) {
    const slope = -(sm[i + k] - sm[i - k]) / (2 * k);
    if (slope > C7_SLOPE) return { tragus, c7: { x: f[i] * dir, y: ys[i], v: 1 } };
  }
  return null;
}

/** Angle at C7 between the horizontal and the line to the tragus, degrees (90 = ear straight above C7). */
export function craniovertebralAngle(tragus: Pt, c7: Pt): number {
  return Math.round(((Math.atan2(c7.y - tragus.y, Math.abs(tragus.x - c7.x)) * 180) / Math.PI) * 10) / 10;
}
