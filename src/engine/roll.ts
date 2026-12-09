/**
 * Phone roll from the photo's background (app rule, Dec 9 2026; replaces levelling on the floor line under the feet).
 *
 * Door frames, wall corners and cupboard edges are vertical in the real world, so the angle their edges lean in the
 * photo is how far the phone was rolled. Tested on Tevin's Dec 9 photos: the door frame read 0.0–0.1° in every
 * photo, while the heel-to-heel line read 3–7° because the feet weren't exactly side by side in depth, and
 * "correcting" that swung shoulder height by up to 12° and weight shift by up to 57 points between photos.
 *
 * Input: a grey image (0–255, one value per pixel), small is fine (about 600 px tall). The person is masked out by
 * the caller's box, and everything below the ankles (floorboards, which converge in perspective) is ignored.
 * Output: degrees the image is rotated clockwise (+ = a vertical edge's top leans right), the same sign as the old
 * floor-line tilt, or null when there aren't enough long vertical edges to trust.
 * Rules: docs/barseagle-rules.md, "Camera angle".
 */
export interface Gray { data: ArrayLike<number>; width: number; height: number }
export interface RollResult { roll: number; support: number }

/** Edges within this many degrees of vertical count as candidate verticals. */
export const ROLL_RANGE = 10;
/** Straight vertical edge needed in the three strongest lines, as a share of the image height. */
export const MIN_SUPPORT = 0.6;

export function verticalRoll(img: Gray, mask?: { x0: number; x1: number; yMax: number }): RollResult | null {
  const { data, width: w, height: h } = img;
  const at = (x: number, y: number) => data[y * w + x];
  const yEnd = Math.min(h - 1, mask ? Math.floor(mask.yMax) : h - 1);
  // Strong, mostly-horizontal gradients = mostly-vertical edges.
  const xs: number[] = [], ys: number[] = [];
  let maxGx = 0;
  const gxs = new Float32Array(w * h), gys = new Float32Array(w * h);
  for (let y = 1; y < yEnd; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (mask && x >= mask.x0 && x <= mask.x1) continue;
      const gx = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1);
      const gy = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1);
      gxs[y * w + x] = gx; gys[y * w + x] = gy;
      if (Math.abs(gx) > maxGx) maxGx = Math.abs(gx);
    }
  }
  if (!maxGx) return null;
  const lim = Math.tan((15 * Math.PI) / 180);
  for (let y = 1; y < yEnd; y++) for (let x = 1; x < w - 1; x++) {
    const gx = Math.abs(gxs[y * w + x]), gy = Math.abs(gys[y * w + x]);
    if (gx > maxGx * 0.15 && gy < gx * lim) { xs.push(x); ys.push(y); }
  }
  if (xs.length < h * MIN_SUPPORT) return null;
  // Projection profile: shear the edge points by each candidate lean; true verticals pile into the fewest columns.
  const pad = Math.ceil(h * Math.tan((ROLL_RANGE * Math.PI) / 180)) + 2;
  const cols = new Float64Array(w + 2 * pad);
  const lean = (idx: number[]): { deg: number; support: number; x: number } | null => {
    if (idx.length < h * MIN_SUPPORT * 0.5) return null;
    const score = (deg: number): number => {
      cols.fill(0);
      const t = Math.tan((deg * Math.PI) / 180);
      // Lean + : the top of a vertical sits right of its bottom, so x grows as y shrinks.
      for (const i of idx) cols[Math.round(xs[i] + (ys[i] - h) * t) + pad]++;
      let sum = 0;
      for (let i = 0; i < cols.length; i++) sum += cols[i] * cols[i];
      return sum;
    };
    let best = 0, bestS = -1;
    for (let d = -ROLL_RANGE; d <= ROLL_RANGE + 1e-9; d += 0.2) { const v = score(d); if (v > bestS) { bestS = v; best = d; } }
    for (let d = best - 0.2; d <= best + 0.2 + 1e-9; d += 0.05) { const v = score(d); if (v > bestS) { bestS = v; best = d; } }
    score(best);
    // Support: edge pixels in the three strongest columns at that lean, as a share of the image height.
    let top: number[] = [0, 0, 0], topX = [0, 0, 0];
    for (let i = 0; i < cols.length; i++) {
      const k = top.indexOf(Math.min(...top));
      if (cols[i] > top[k]) { top[k] = cols[i]; topX[k] = i - pad; }
    }
    const sup = top.reduce((a, b) => a + b, 0);
    const x = sup ? top.reduce((a, v, i) => a + v * topX[i], 0) / sup : w / 2;
    return { deg: best, support: sup / h, x };
  };
  // A phone pitched up or down makes verticals converge (left ones lean one way, right ones the other), so the lean
  // is read on each side of the picture and taken where the centre would be.
  const cx = w / 2;
  const L = lean(xs.map((_, i) => i).filter((i) => xs[i] < cx));
  const R = lean(xs.map((_, i) => i).filter((i) => xs[i] >= cx));
  const ok = [L, R].filter((v): v is NonNullable<typeof v> => !!v && v.support >= MIN_SUPPORT * 0.5);
  if (!ok.length) return null;
  const support = ok.reduce((a, v) => a + v.support, 0);
  if (support < MIN_SUPPORT) return null;
  let roll: number;
  if (ok.length === 2 && Math.abs(ok[1].x - ok[0].x) > w * 0.2) {
    const [a, b] = ok;
    roll = a.deg + ((b.deg - a.deg) * (cx - a.x)) / (b.x - a.x);
  } else roll = ok.reduce((s, v) => s + v.deg * v.support, 0) / support;
  return { roll: Math.round(roll * 10) / 10, support: Math.round(support * 100) / 100 };
}

/** RGBA pixels (canvas ImageData) → grey, for verticalRoll. */
export function toGray(rgba: ArrayLike<number>, width: number, height: number): Gray {
  const out = new Uint8ClampedArray(width * height);
  for (let i = 0, j = 0; i < out.length; i++, j += 4) out[i] = (rgba[j] * 299 + rgba[j + 1] * 587 + rgba[j + 2] * 114) / 1000;
  return { data: out, width, height };
}
