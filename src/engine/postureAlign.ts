/**
 * Drawing aids for the posture photo (app feature, not from the program):
 * - alignedBody: where your joints would sit if every line were on target, so the overlay can move your skeleton
 *   toward it ("Show aligned").
 * - ghostBody: your last check of the same view, scaled and placed over this photo at the feet, so you can see
 *   which way the lines moved since then.
 * Both are pictures, not measurements: the numbers always come from analyzePosture on the photo itself.
 * Rules: docs/barseagle-rules.md, "Posture check: last check and aligned figure".
 */
import { bodyFromLandmarks, type Body, type Pt, type View } from "./posture";

const PAIRS: [keyof Body, keyof Body][] = [["lEar", "rEar"], ["lShoulder", "rShoulder"], ["lHip", "rHip"], ["lKnee", "rKnee"], ["lAnkle", "rAnkle"]];
const mid = (a: Pt, b: Pt) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function clone(b: Body): Body {
  const out = {} as Body;
  for (const [k, p] of Object.entries(b) as [keyof Body, Pt | undefined][]) if (p) out[k] = { ...p };
  return out;
}

/**
 * The same body with its lines on target.
 * Front/back: each left–right pair level at its own average height and centred over the feet; knees on the
 * straight hip–ankle line; head over the feet. Feet stay where they are.
 * Side: ear, shoulder, hip and knee stacked on one plumb line just ahead of the ankle; the far side moves with
 * the near side so the body keeps its depth.
 */
export function alignedBody(b: Body, view: View): Body {
  const o = clone(b);
  const feet = mid(b.lAnkle, b.rAnkle);
  if (view === "side") {
    const vis = (ks: (keyof Body)[]) => ks.reduce((t, x) => t + (b[x]?.v ?? 1), 0);
    const left = vis(["lEar", "lShoulder", "lHip", "lKnee", "lAnkle"]) >= vis(["rEar", "rShoulder", "rHip", "rKnee", "rAnkle"]);
    const ear = left ? b.lEar : b.rEar;
    const ankle = left ? b.lAnkle : b.rAnkle;
    const dir = b.nose.x >= ear.x ? 1 : -1;
    const height = Math.abs(ankle.y - Math.min(ear.y, b.nose.y)) || 1;
    // Textbook plumb line: through the ear, shoulder and hip, just in front of the knee, a little ahead of the ankle bone.
    const lineX = ankle.x + dir * height * 0.02;
    for (const [l, r] of PAIRS.slice(0, 4)) {
      const near = left ? b[l]! : b[r]!;
      const dx = lineX - near.x;
      o[l] = { ...b[l]!, x: b[l]!.x + dx };
      o[r] = { ...b[r]!, x: b[r]!.x + dx };
      if (l === "lEar") o.nose = { ...b.nose, x: b.nose.x + dx };
    }
    return o;
  }
  for (const [l, r] of PAIRS) {
    if (l === "lKnee" || l === "lAnkle") continue;
    const a = b[l]!, c = b[r]!;
    const y = (a.y + c.y) / 2;
    const half = (a.x - c.x) / 2;
    o[l] = { ...a, x: feet.x + half, y };
    o[r] = { ...c, x: feet.x - half, y };
  }
  o.nose = { ...b.nose, x: feet.x + (b.nose.x - mid(b.lEar, b.rEar).x) };
  for (const side of ["l", "r"] as const) {
    const hip = o[`${side}Hip`]!, ankle = b[`${side}Ankle`]!, knee = b[`${side}Knee`]!;
    const t = (knee.y - hip.y) / ((ankle.y - hip.y) || 1e-6);
    o[`${side}Knee`] = { ...knee, x: hip.x + t * (ankle.x - hip.x) };
  }
  return o;
}

/** A point part-way from a to b (t = 0 → a, 1 → b), for every joint both have. */
export function lerpBody(a: Body, b: Body, t: number): Body {
  const out = {} as Body;
  for (const [k, p] of Object.entries(a) as [keyof Body, Pt | undefined][]) {
    const q = b[k];
    if (p && q) out[k] = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, v: p.v };
    else if (p) out[k] = p;
  }
  return out;
}

/**
 * Last check's joints placed on this photo: saved photo landmarks (packImage: 33 × x, y in image-height units)
 * scaled so its shoulder-to-feet height matches this photo's, with the feet on the same spot. Null when the
 * saved check has no landmarks or either body's height can't be read.
 */
export function ghostBody(saved: number[] | undefined, cur: Body): Body | null {
  if (!saved || saved.length < 66) return null;
  const pts = Array.from({ length: 33 }, (_, i) => ({ x: saved[i * 2], y: saved[i * 2 + 1] }));
  const prevFeet = mid(pts[27], pts[28]);
  const prevH = prevFeet.y - mid(pts[11], pts[12]).y;
  const curFeet = mid(cur.lAnkle, cur.rAnkle);
  const curH = curFeet.y - mid(cur.lShoulder, cur.rShoulder).y;
  if (!(prevH > 0) || !(curH > 0)) return null;
  const s = curH / prevH;
  const placed = pts.map((p) => ({ x: curFeet.x + (p.x - prevFeet.x) * s, y: curFeet.y + (p.y - prevFeet.y) * s, visibility: 1 }));
  return bodyFromLandmarks(placed, 1, 1);
}
