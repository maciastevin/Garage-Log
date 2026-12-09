import { describe, expect, it } from "vitest";
import { toGray, verticalRoll } from "./roll";

/** A wall with door-frame edges at the given x positions, the picture rolled `deg` clockwise (+ = tops lean right). */
function wall(deg: number, edges = [60, 110, 290, 340], w = 400, h = 600) {
  const data = new Uint8ClampedArray(w * h);
  const t = Math.tan((deg * Math.PI) / 180);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // Undo the roll about the bottom-centre to find which band of the real (upright) wall this pixel shows.
    const ux = x - (h - y) * t;
    let v = 200;
    for (let i = 0; i < edges.length; i += 2) if (ux >= edges[i] && ux < edges[i + 1]) v = 60;
    data[y * w + x] = v;
  }
  return { data, width: w, height: h };
}

describe("phone roll from vertical edges", () => {
  for (const deg of [0, 2, -3.5, 5]) {
    it(`reads a ${deg}° roll within 0.3°`, () => {
      const r = verticalRoll(wall(deg), { x0: 150, x1: 250, yMax: 600 })!;
      expect(r).not.toBeNull();
      expect(Math.abs(r.roll - deg)).toBeLessThan(0.3);
    });
  }
  it("a plain wall with no edges gives no answer rather than a guess", () => {
    expect(verticalRoll(wall(0, []))).toBeNull();
  });
  it("the person's box is ignored: their edges can't tip the reading", () => {
    // Only "person" edges (inside the box), slanted 6°: nothing left to read.
    expect(verticalRoll(wall(6, [180, 220]), { x0: 140, x1: 300, yMax: 600 })).toBeNull();
  });
  it("converts RGBA to grey", () => {
    const g = toGray([255, 255, 255, 255, 0, 0, 0, 255], 2, 1);
    expect([...g.data as Uint8ClampedArray]).toEqual([255, 0]);
  });
});
