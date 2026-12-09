import { describe, expect, it } from "vitest";
import { craniovertebralAngle, neckPoints, TRAGUS_SHARE } from "./neck";
import { analyzePosture, type Body, type Pt } from "./posture";
import { compareMoments } from "./compare";

/**
 * A side-view outline facing +x: head (back of head at x=100, nose at 200, rows 50–150), a neck whose back edge
 * runs straight down at x=120 to row 200, then an upper back that slopes away 1 px per px down to row 260.
 */
function outline(): { data: Uint8Array; width: number; height: number } {
  const w = 300, h = 300, data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let inside = false;
    if (y >= 50 && y <= 150) inside = x >= 100 && x <= 200;
    else if (y > 150 && y <= 200) inside = x >= 120 && x <= 170;
    else if (y > 200) inside = x >= 120 - (y - 200) && x <= 200;
    data[y * w + x] = inside ? 255 : 0;
  }
  return { data, width: w, height: h };
}

describe("neck angle from the outline", () => {
  it("finds the tragus 47 % from the back of the head and C7 where the back of the neck turns", () => {
    const r = neckPoints(outline(), { x: 160, y: 110 }, { x: 200, y: 120 }, { x: 140, y: 230 })!;
    expect(r.tragus.x).toBeCloseTo(100 + TRAGUS_SHARE * 100, 5);
    expect(r.tragus.y).toBe(110);
    expect(Math.abs(r.c7.y - 200)).toBeLessThanOrEqual(6);
    expect(Math.abs(r.c7.x - 120)).toBeLessThanOrEqual(6);
  });
  it("mirrors for a person facing left", () => {
    const o = outline();
    const m = new Uint8Array(o.data.length);
    for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) m[y * o.width + (o.width - 1 - x)] = o.data[y * o.width + x];
    const r = neckPoints({ ...o, data: m }, { x: 139, y: 110 }, { x: 99, y: 120 }, { x: 159, y: 230 })!;
    expect(r.tragus.x).toBeCloseTo(299 - (100 + TRAGUS_SHARE * 100), 5);
    expect(Math.abs(r.c7.x - 179)).toBeLessThanOrEqual(6);
  });
  it("no outline, no answer", () => {
    expect(neckPoints({ data: new Uint8Array(300 * 300), width: 300, height: 300 }, { x: 160, y: 110 }, { x: 200, y: 120 }, { x: 140, y: 230 })).toBeNull();
  });
  it("angle at C7: 45° on a diagonal, 90° straight above", () => {
    expect(craniovertebralAngle({ x: 10, y: 0 }, { x: 0, y: 10 })).toBe(45);
    expect(craniovertebralAngle({ x: 0, y: 0 }, { x: 0, y: 10 })).toBe(90);
  });
});

const p = (x: number, y: number, v = 1): Pt => ({ x, y, v });
function side(over: Partial<Body> = {}): Body {
  return {
    nose: p(540, 100), lEar: p(500, 100), rEar: p(500, 100, 0.2),
    lShoulder: p(500, 220), rShoulder: p(505, 220, 0.2), lHip: p(500, 520), rHip: p(505, 520, 0.2),
    lKnee: p(505, 760), rKnee: p(505, 760, 0.2), lAnkle: p(495, 1000), rAnkle: p(495, 1000, 0.2),
    lHeel: p(470, 1010), lFoot: p(600, 1010), ...over,
  };
}

describe("side check uses the neck angle when the outline gave C7", () => {
  it("normal angle: OK, replaces the shoulder→ear line", () => {
    const r = analyzePosture(side({ tragus: p(480, 100), c7: p(430, 170) }), "side", 0); // atan(70/50) ≈ 54.5°
    const f = r.findings.find((x) => x.key === "cva")!;
    expect(f.value).toBe("54.5°");
    expect(f.severity).toBe("ok");
    expect(r.findings.find((x) => x.key === "forwardHead")).toBeUndefined();
  });
  it("grades by the published cut-offs", () => {
    const sev = (tx: number) => analyzePosture(side({ tragus: p(tx, 100), c7: p(430, 170) }), "side", 0).findings.find((x) => x.key === "cva")!.severity;
    expect(sev(495)).toBe("mild"); // ≈ 47°
    expect(sev(510)).toBe("notable"); // ≈ 41°
  });
  it("without an outline it falls back to the shoulder→ear line", () => {
    expect(analyzePosture(side(), "side", 0).findings.find((x) => x.key === "forwardHead")).toBeTruthy();
  });
  it("before and after: a bigger neck angle is better", () => {
    const check = (date: string, value: string) => ({ id: date, date, createdAt: `${date}T10:00:00Z`, kind: "posture", title: "", posture: { view: "side", source: "device", findings: [{ key: "cva", label: "Head position (neck angle)", severity: "mild", value, detail: "" }] } }) as never;
    const rows = compareMoments({ date: "2026-12-01", views: { side: { date: "2026-12-01", posture: (check("2026-12-01", "46°") as { posture: never }).posture } } }, { date: "2026-12-20", views: { side: { date: "2026-12-20", posture: (check("2026-12-20", "48.5°") as { posture: never }).posture } } });
    expect(rows[0].change).toBe("better");
  });
});

describe("set-up checks from the Dec 9 photos", () => {
  const back = (earY: number): Body => ({
    nose: p(500, earY + 5), lEar: p(470, earY), rEar: p(530, earY),
    lShoulder: p(400, 200), rShoulder: p(600, 200), lHip: p(440, 500), rHip: p(560, 500),
    lKnee: p(440, 750), rKnee: p(560, 750), lAnkle: p(440, 1000), rAnkle: p(560, 1000),
  });
  it("a bowed head in a back photo is a warning; standing tall isn't", () => {
    expect(analyzePosture(back(90), "back", 0).warnings.join(" ")).not.toMatch(/bowed/); // 0.55 shoulder-widths up
    expect(analyzePosture(back(125), "back", 0).warnings.join(" ")).toMatch(/bowed/); // 0.375
  });
  it("a side check says which side faced the camera", () => {
    expect(analyzePosture(side(), "side", 0).nearSide).toBe("left");
  });
});
