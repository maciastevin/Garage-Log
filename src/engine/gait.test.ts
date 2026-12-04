import { describe, expect, it } from "vitest";
import bp3d from "../../public/anatomy/bp3d.json";
import { LM, muscleStates, segmentTransforms, transformPoint, type FindingInput, type Vec3 } from "./anatomy";
import { activeDeviations, CURVES, curve, gaitDeviations, gaitPose, walkTransforms } from "./gait";

const model = (bp3d as unknown as { joints: Record<string, Vec3> }).joints;
const onModel = (): Vec3[] => {
  const p: Vec3[] = Array.from({ length: 33 }, () => [0, 0, 0] as Vec3);
  const put: [string, number][] = [["hip-left", LM.lHip], ["hip-right", LM.rHip], ["knee-left", LM.lKnee], ["knee-right", LM.rKnee], ["ankle-left", LM.lAnkle], ["ankle-right", LM.rAnkle], ["heel-left", LM.lHeel], ["heel-right", LM.rHeel], ["toe-left", LM.lFoot], ["toe-right", LM.rFoot], ["shoulder-left", LM.lShoulder], ["shoulder-right", LM.rShoulder], ["elbow-left", LM.lElbow], ["elbow-right", LM.rElbow], ["wrist-left", LM.lWrist], ["wrist-right", LM.rWrist], ["ear-left", LM.lEar], ["ear-right", LM.rEar], ["nose", LM.nose]];
  for (const [k, i] of put) p[i] = model[k];
  return p;
};
const weakRightGluteMed: FindingInput[] = [{ key: "hipTilt", severity: "notable", detail: "Your left hip sits higher.", label: "Hip height" }];

describe("gait: curves", () => {
  it("passes through its keyframes and wraps smoothly", () => {
    expect(curve(CURVES.hipFlex, 0)).toBeCloseTo(21, 5);
    expect(curve(CURVES.kneeFlex, 70)).toBeCloseTo(63, 5);
    expect(Math.abs(curve(CURVES.hipFlex, 99.9) - curve(CURVES.hipFlex, 0.1))).toBeLessThan(0.5);
  });
  it("a normal step is symmetric: left half a cycle behind right", () => {
    for (const t of [0.1, 0.3, 0.7]) {
      const a = gaitPose(t, []), b = gaitPose(t + 0.5, []);
      expect(a.hipFlex.right).toBeCloseTo(b.hipFlex.left, 6);
      expect(a.kneeFlex.right).toBeCloseTo(b.kneeFlex.left, 6);
      expect(a.pelvisDrop).toBeCloseTo(-b.pelvisDrop, 6);
    }
  });
});

describe("gait: what the findings change", () => {
  it("weak right glute med (from a high left hip): left hip drops further in right stance, trunk leans right", () => {
    const devs = gaitDeviations(weakRightGluteMed, muscleStates(weakRightGluteMed));
    expect(devs.map((d) => [d.kind, d.side])).toEqual([["hipDrop", "right"]]);
    const base = gaitPose(0.3, []), with_ = gaitPose(0.3, devs);
    expect(with_.pelvisDrop - base.pelvisDrop).toBeGreaterThan(5);
    expect(with_.trunkLean).toBeLessThan(-3);
    // Nothing extra in left stance.
    expect(gaitPose(0.8, devs).pelvisDrop).toBeCloseTo(gaitPose(0.8, []).pelvisDrop, 6);
    expect(activeDeviations(0.3, devs)).toHaveLength(1);
    expect(activeDeviations(0.8, devs)).toHaveLength(0);
  });
  it("locked-back knees go past straight at midstance", () => {
    const f: FindingInput[] = [{ key: "kneeHyperextension", severity: "mild", detail: "Your knees lock back past straight.", label: "Knees" }];
    const p = gaitPose(0.3, gaitDeviations(f, muscleStates(f)));
    expect(p.kneeFlex.right).toBeLessThan(0);
  });
  it("a left knee that drifts in caves in under load", () => {
    const f: FindingInput[] = [{ key: "kneeIn", severity: "mild", detail: "Your left knee drifts in from the hip–ankle line.", label: "Left knee" }];
    const devs = gaitDeviations(f, muscleStates(f));
    expect(devs.some((d) => d.kind === "valgus" && d.side === "left")).toBe(true);
    expect(gaitPose(0.8, devs).kneeIn.left).toBeGreaterThan(4); // left stance
  });
  it("exaggerate scales the change", () => {
    const devs = gaitDeviations(weakRightGluteMed, muscleStates(weakRightGluteMed));
    const extra = (amp: number) => gaitPose(0.3, devs, amp).pelvisDrop - gaitPose(0.3, []).pelvisDrop;
    expect(extra(2.5)).toBeCloseTo(extra(1) * 2.5, 6);
  });
});

describe("gait: posing the figure", () => {
  const pts = onModel();
  const standing = segmentTransforms(model, pts);
  const footY = (m: Record<string, number[]>, s: "left" | "right") =>
    Math.min(transformPoint(m[`foot-${s}`], model[`heel-${s}`])[1], transformPoint(m[`foot-${s}`], model[`toe-${s}`])[1]);
  const floor = Math.min(footY(standing, "left"), footY(standing, "right"));

  it("the lowest foot is always on the floor and the swing foot clears it", () => {
    for (let i = 0; i < 20; i++) {
      const m = walkTransforms(standing, model, pts, gaitPose(i / 20, []));
      expect(Math.min(footY(m, "left"), footY(m, "right"))).toBeCloseTo(floor, 6);
    }
    const mid = walkTransforms(standing, model, pts, gaitPose(0.2, [])); // right stance, left mid-swing
    expect(footY(mid, "left") - floor).toBeGreaterThan(0.01);
    expect(footY(mid, "right") - floor).toBeLessThan(0.01);
  });
  it("the swinging leg moves forward of the standing one", () => {
    const m = walkTransforms(standing, model, pts, gaitPose(0.4, []));
    const kneeZ = (s: "left" | "right") => transformPoint(m[`thigh-${s}`], model[`knee-${s}`])[2];
    expect(kneeZ("left")).toBeGreaterThan(kneeZ("right")); // model faces +z
  });
  it("hip drop shows on the bones: left hip sits lower in right stance with a weak right glute med", () => {
    const devs = gaitDeviations(weakRightGluteMed, muscleStates(weakRightGluteMed));
    const hipGap = (d: typeof devs) => {
      const m = walkTransforms(standing, model, pts, gaitPose(0.3, d));
      return transformPoint(m["pelvis-right"], model["hip-right"])[1] - transformPoint(m["pelvis-left"], model["hip-left"])[1];
    };
    expect(hipGap(devs)).toBeGreaterThan(hipGap([]) + 0.01);
  });
});
