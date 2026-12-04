import { describe, expect, it } from "vitest";
import bp3d from "../../public/anatomy/bp3d.json";
import { LM, type FindingInput, type Vec3 } from "./anatomy";
import { boneOffsets, cmPerUnit, EFFECTS, effectsFor, painAnchor, painSpots, type PainArea } from "./postureEffects";

const model = (bp3d as unknown as { joints: Record<string, Vec3> }).joints;
const onModel = (): Vec3[] => {
  const p: Vec3[] = Array.from({ length: 33 }, () => [0, 0, 0] as Vec3);
  const put: [string, number][] = [["hip-left", LM.lHip], ["hip-right", LM.rHip], ["knee-left", LM.lKnee], ["knee-right", LM.rKnee], ["ankle-left", LM.lAnkle], ["ankle-right", LM.rAnkle], ["heel-left", LM.lHeel], ["heel-right", LM.rHeel], ["toe-left", LM.lFoot], ["toe-right", LM.rFoot], ["shoulder-left", LM.lShoulder], ["shoulder-right", LM.rShoulder], ["elbow-left", LM.lElbow], ["elbow-right", LM.rElbow], ["wrist-left", LM.lWrist], ["wrist-right", LM.rWrist], ["ear-left", LM.lEar], ["ear-right", LM.rEar], ["nose", LM.nose]];
  for (const [k, i] of put) p[i] = model[k];
  return p;
};
const both = { lateral: "front", depth: "side" };

describe("pain areas and causes", () => {
  it("every finding with a drill has effects", () => {
    for (const k of ["forwardHead", "roundedShoulders", "hipsForward", "kneeHyperextension", "shoulderTilt", "hipTilt", "headTilt", "lateralShift", "kneeIn", "kneeOut", "archLow", "archHigh", "footOut", "footIn"]) {
      expect(EFFECTS[k].areas.length).toBeGreaterThan(0);
      expect(EFFECTS[k].causes.length).toBeGreaterThan(0);
    }
  });
  it("resolves sides: a high right hip means a sore right low back and left outer hip", () => {
    const [e] = effectsFor([{ key: "hipTilt", severity: "mild", detail: "Your right hip sits higher.", label: "Hip height" }]);
    expect(e.spots.find((s) => s.area === "lowBack")?.side).toBe("right");
    expect(e.spots.find((s) => s.area === "hipSide")?.side).toBe("left");
  });
  it("skips OK findings and merges repeated spots", () => {
    const f: FindingInput[] = [
      { key: "forwardHead", severity: "notable", detail: "", label: "Head position" },
      { key: "roundedShoulders", severity: "mild", detail: "", label: "Shoulder position" },
      { key: "kneeIn", severity: "ok", detail: "", label: "Left knee" },
    ];
    const e = effectsFor(f);
    expect(e.map((x) => x.key)).toEqual(["forwardHead", "roundedShoulders"]);
    const spots = painSpots(e);
    expect(spots.filter((s) => s.area === "neck")).toHaveLength(1);
    expect(spots.filter((s) => s.area === "shoulderTop").map((s) => s.side).sort()).toEqual(["left", "right"]);
  });
  it("every area has a marker on a real segment, on the named side", () => {
    const areas = Object.values(EFFECTS).flatMap((e) => e.areas.map((a) => a.area));
    for (const a of new Set<PainArea>(areas)) {
      const l = painAnchor(a, "left", model), r = painAnchor(a, "right", model);
      expect(l.p.every(Number.isFinite)).toBe(true);
      if (l.seg.endsWith("-left")) expect(l.p[0]).toBeGreaterThan(r.p[0]); // model x = person's left
    }
  });
});

describe("feet in the chain", () => {
  it("a flat right arch: pain up the chain on that side, and a row in the offsets", () => {
    const f: FindingInput[] = [{ key: "archLow", severity: "notable", detail: "Your right arch sits flat and the foot rolls in (pronates).", label: "Right arch", value: "flat arch, heel leans in" }];
    const [e] = effectsFor(f);
    const areas = e.spots.map((s) => s.area);
    for (const a of ["arch", "heelUnder", "ankleInside", "shin", "kneeInside", "hipSide", "lowBack"]) expect(areas).toContain(a);
    expect(e.spots.find((s) => s.area === "heelUnder")?.side).toBe("right");
    const row = boneOffsets(onModel(), model, both, f).find((o) => o.id === "archLow-right")!;
    expect(row.show).toBe("flat arch, heel leans in");
    expect(row.severity).toBe("notable");
  });
});

describe("bone offsets", () => {
  it("the reference body itself has no offsets", () => {
    const o = boneOffsets(onModel(), model, both, []);
    expect(o.length).toBe(9);
    for (const x of o) expect(Math.abs(x.value)).toBeLessThan(0.05);
  });
  it("measures a forward head and a low left shoulder in cm", () => {
    const p = onModel();
    p[LM.lEar] = [p[LM.lEar][0], p[LM.lEar][1], p[LM.lEar][2] + 0.04];
    p[LM.rEar] = [p[LM.rEar][0], p[LM.rEar][1], p[LM.rEar][2] + 0.04];
    p[LM.lShoulder] = [p[LM.lShoulder][0], p[LM.lShoulder][1] - 0.015, p[LM.lShoulder][2]];
    const o = boneOffsets(p, model, both, [{ key: "forwardHead", severity: "mild", detail: "", label: "" }]);
    const head = o.find((x) => x.id === "head")!;
    expect(head.value).toBeCloseTo(4, 1);
    expect(head.severity).toBe("mild");
    expect(head.text).toMatch(/4 cm forward/);
    const sh = o.find((x) => x.id === "shoulderLevel")!;
    expect(sh.value).toBeCloseTo(1.5, 1);
    expect(sh.text).toMatch(/left shoulder sits 1.5 cm lower/);
  });
  it("leaves out directions no photo saw", () => {
    expect(boneOffsets(onModel(), model, { lateral: "front", depth: "model" }, []).some((x) => x.id === "head")).toBe(false);
    expect(boneOffsets(onModel(), model, { lateral: "model", depth: "side" }, []).some((x) => x.id === "shoulderLevel")).toBe(false);
  });
  it("scales to your height", () => {
    expect(cmPerUnit(model)).toBe(100);
    expect(cmPerUnit(model, 70)).toBeGreaterThan(100);
  });
});
