import { describe, expect, it } from "vitest";
import { analyzePosture, type Body, type Pt } from "./posture";
import { combineShots, variedText } from "./postureSteady";
import { alignedBody, ghostBody, lerpBody } from "./postureAlign";
import { packImage } from "./anatomy";

const p = (x: number, y: number, v = 1): Pt => ({ x, y, v });
function front(over: Partial<Body> = {}): Body {
  return {
    nose: p(500, 100), lEar: p(530, 95), rEar: p(470, 95),
    lShoulder: p(600, 200), rShoulder: p(400, 200), lHip: p(560, 500), rHip: p(440, 500),
    lKnee: p(560, 750), rKnee: p(440, 750), lAnkle: p(560, 1000), rAnkle: p(440, 1000),
    ...over,
  };
}
const shift = (dx: number) => front({ lShoulder: p(600 + dx, 200), rShoulder: p(400 + dx, 200) });
const get = (r: { findings: { label: string; value: string; severity: string }[] }, label: string) => r.findings.find((f) => f.label === label);

describe("steady reading: combineShots", () => {
  it("signs each line so left and right don't average out", () => {
    const left = get(analyzePosture(front({ lShoulder: p(600, 215) }), "front"), "Shoulder height") as unknown as { n: number };
    const right = get(analyzePosture(front({ rShoulder: p(400, 215) }), "front"), "Shoulder height") as unknown as { n: number };
    expect(left.n).toBeGreaterThan(0);
    expect(right.n).toBeLessThan(0);
  });
  it("keeps the middle of three readings (the audit's 1%, 9%, 17% day → 9%)", () => {
    const shots = [shift(2), shift(18), shift(34)].map((b) => analyzePosture(b, "front"));
    const s = combineShots(shots)!;
    expect(shots.map((r) => get(r, "Weight shift")!.value)).toEqual(["1%", "9%", "17%"]);
    expect(get(s.result, "Weight shift")!.value).toBe("9%");
    expect(s.shown).toBe(1);
    expect(s.used).toBe(3);
    const line = s.lines.find((l) => l.label === "Weight shift")!;
    expect(line.spread).toBe(16);
    expect(line.varied).toBe(true);
    expect(variedText(line)).toBe("Weight shift read 1%, 9% and 17%");
  });
  it("with two photos keeps the gentler reading", () => {
    const s = combineShots([shift(34), shift(2)].map((b) => analyzePosture(b, "front")))!;
    expect(get(s.result, "Weight shift")!.value).toBe("1%");
  });
  it("a knee flagged in only one of three photos reads straight (dropped)", () => {
    const shots = [front({ lKnee: p(520, 750) }), front(), front()].map((b) => analyzePosture(b, "front"));
    expect(get(shots[0], "Left knee")).toBeTruthy();
    const s = combineShots(shots)!;
    expect(get(s.result, "Left knee")).toBeUndefined();
    expect(s.lines.find((l) => l.label === "Left knee")!.varied).toBe(true);
  });
  it("photos that measured nothing are skipped; none usable → null", () => {
    const bad = analyzePosture(front({ lKnee: p(700, 750), lAnkle: p(640, 1000), rAnkle: p(200, 1000), rKnee: p(300, 760) }), "front");
    expect(combineShots([bad])).toBeNull();
    const s = combineShots([bad, analyzePosture(front(), "front")])!;
    expect(s.used).toBe(1);
    expect(s.shown).toBe(1);
  });
  it("steady photos don't say varied", () => {
    const s = combineShots([shift(0), shift(2), shift(4)].map((b) => analyzePosture(b, "front")))!;
    expect(s.varied).toEqual([]);
  });
});

describe("aligned figure and last check", () => {
  it("front: levels pairs, centres over the feet, straightens knees", () => {
    const b = front({ lShoulder: p(640, 215), rShoulder: p(440, 200), lKnee: p(520, 750) });
    const a = alignedBody(b, "front");
    expect(a.lShoulder.y).toBe(a.rShoulder.y);
    expect((a.lShoulder.x + a.rShoulder.x) / 2).toBe(500);
    expect(a.lKnee.x).toBeCloseTo(560);
    expect(a.lAnkle).toEqual(b.lAnkle);
    const r = analyzePosture(a, "front");
    expect(r.findings.filter((f) => f.severity !== "ok")).toEqual([]);
  });
  it("side: stacks ear, shoulder and hip over the ankle", () => {
    const b: Body = {
      nose: p(600, 100), lEar: p(560, 100), rEar: p(560, 100, 0.2),
      lShoulder: p(530, 220), rShoulder: p(535, 220, 0.2), lHip: p(500, 520), rHip: p(505, 520, 0.2),
      lKnee: p(505, 760), rKnee: p(505, 760, 0.2), lAnkle: p(495, 1000), rAnkle: p(495, 1000, 0.2),
      lHeel: p(470, 1010), lFoot: p(600, 1010),
    };
    const a = alignedBody(b, "side");
    expect(a.lEar.x).toBeCloseTo(a.lShoulder.x);
    expect(a.lShoulder.x).toBeCloseTo(a.lHip.x);
    expect(a.rShoulder.x - a.lShoulder.x).toBeCloseTo(5);
    expect(analyzePosture(a, "side").findings.filter((f) => f.severity !== "ok")).toEqual([]);
  });
  it("lerpBody goes from one to the other", () => {
    const a = front(), b = alignedBody(front({ lShoulder: p(600, 240) }), "front");
    expect(lerpBody(a, b, 0).lShoulder).toEqual({ ...a.lShoulder });
    expect(lerpBody(a, b, 1).lShoulder.y).toBeCloseTo(b.lShoulder.y);
  });
  it("ghostBody scales the last check onto this photo at the feet", () => {
    const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5 }));
    lm[11] = { x: 0.55, y: 0.3 }; lm[12] = { x: 0.45, y: 0.3 };
    lm[27] = { x: 0.53, y: 0.8 }; lm[28] = { x: 0.47, y: 0.8 };
    const saved = packImage(lm, 1000, 1000);
    const g = ghostBody(saved, front())!;
    expect(g.lAnkle.x + g.rAnkle.x).toBeCloseTo(1000);
    expect(g.lAnkle.y).toBeCloseTo(1000);
    expect(g.lShoulder.y).toBeCloseTo(200);
    expect(ghostBody(undefined, front())).toBeNull();
  });
});
