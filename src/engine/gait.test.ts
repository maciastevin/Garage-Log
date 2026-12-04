import { describe, expect, it } from "vitest";
import bp3d from "../../public/anatomy/bp3d.json";
import { LM, muscleStates, segmentTransforms, transformPoint, type FindingInput, type Vec3 } from "./anatomy";
import { ACTIVITY, activeDeviations, ARCH_ROLL, CURVES, curve, gaitDeviations, gaitPose, muscleActivity, walkTransforms, WEIGHT_SHIFT, withFootPosture } from "./gait";
import { MUSCLES, skinWeights, tendonEnds } from "./anatomy";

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
    Math.min(transformPoint(m[`foot-${s}`], model[`heel-${s}`])[1], transformPoint(m[`foot-${s}`], model[`mtp-${s}`])[1], transformPoint(m[`toes-${s}`], model[`toe-${s}`])[1]);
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

describe("gait: feet", () => {
  const pts = onModel();
  const standing = segmentTransforms(model, pts);
  const flatLeft: FindingInput[] = [{ key: "archLow", severity: "notable", detail: "Your left arch sits flat and the foot rolls in (pronates).", label: "Left arch" }];

  it("a flat left arch rolls the foot in during left stance and takes the knee with it", () => {
    const devs = gaitDeviations(flatLeft, muscleStates(flatLeft));
    expect(devs.some((d) => d.kind === "pronate" && d.side === "left")).toBe(true);
    const p = gaitPose(0.8, devs); // left stance
    expect(p.footRoll.left).toBeGreaterThan(8);
    expect(p.kneeIn.left).toBeGreaterThan(3);
    expect(gaitPose(0.3, devs).footRoll.left).toBe(0); // left swing
    // The weak left glute med it names also shows as a hip drop.
    expect(devs.some((d) => d.kind === "hipDrop" && d.side === "left")).toBe(true);
  });
  it("standing: the flat foot's arch sits lower and its heel stays on the floor", () => {
    const m = withFootPosture(standing, model, flatLeft);
    const arch = (x: Record<string, number[]>) => transformPoint(x["foot-left"], model["arch-left"]);
    expect(arch(standing)[1] - arch(m)[1]).toBeGreaterThan(0.001);
    expect(transformPoint(m["foot-left"], model["heel-left"])[1]).toBeCloseTo(transformPoint(standing["foot-left"], model["heel-left"])[1], 6);
    expect(m["foot-right"]).toBe(standing["foot-right"]);
    expect(ARCH_ROLL.notable).toBeGreaterThan(ARCH_ROLL.mild);
  });
  it("a high arch rolls the other way; a turned-out foot rolls off the big toe at push-off", () => {
    const hi: FindingInput[] = [{ key: "archHigh", severity: "mild", detail: "Your right arch sits high and the foot stays rolled out (supinated).", label: "Right arch" }];
    expect(gaitPose(0.25, gaitDeviations(hi, muscleStates(hi))).footRoll.right).toBeLessThan(-3);
    const out: FindingInput[] = [{ key: "footOut", severity: "mild", detail: "Your right foot turns out.", label: "Right foot" }];
    const devs = gaitDeviations(out, muscleStates(out));
    expect(gaitPose(0.5, devs).footRoll.right).toBeGreaterThan(2);
    expect(gaitPose(0.2, devs).footRoll.right).toBe(0);
  });
  it("toes bend at push-off so they stay down while the heel lifts", () => {
    const m = walkTransforms(standing, model, pts, gaitPose(0.58, [])); // right foot, late stance
    const heel = transformPoint(m["foot-right"], model["heel-right"])[1], ball = transformPoint(m["foot-right"], model["mtp-right"])[1];
    const tipBent = transformPoint(m["toes-right"], model["toe-right"])[1], tipRigid = transformPoint(m["foot-right"], model["toe-right"])[1];
    expect(heel - ball).toBeGreaterThan(0.02);
    expect(tipBent).toBeGreaterThan(tipRigid + 0.005);
  });
});

describe("gait: how the body works in a step", () => {
  const pts = onModel();
  const standing = segmentTransforms(model, pts);
  it("muscles fire when they should: calf at push-off, shin muscle in swing, glute med on the standing leg", () => {
    const pushOff = muscleActivity(0.42); // right leg at 42 %
    expect(pushOff["calf-right"]).toBeGreaterThan(0.5);
    expect(pushOff["tibAnt-right"]).toBeUndefined();
    const swing = muscleActivity(0.8); // right leg mid-swing, left leg at 30 %
    expect(swing["tibAnt-right"]).toBeGreaterThan(0.5);
    expect(swing["calf-right"]).toBeUndefined();
    expect(swing["gluteMed-left"]).toBeGreaterThan(0.5);
    expect(muscleActivity(0.02)["quad-right"]).toBeGreaterThan(0.5); // wraps past heel strike
    for (const g of Object.keys(ACTIVITY)) expect(g in MUSCLES).toBe(true);
  });
  it("a muscle flagged weak works less", () => {
    const weak = { "gluteMed-left": { state: "weak" as const, why: "" } };
    expect(muscleActivity(0.8, weak)["gluteMed-left"]).toBeCloseTo(muscleActivity(0.8)["gluteMed-left"] * 0.6, 6);
  });
  it("weight shifts over the standing leg and the head stays more level than the trunk", () => {
    expect(gaitPose(0.3, []).shift).toBeLessThan(-WEIGHT_SHIFT * 0.8); // right stance: toward the right
    expect(gaitPose(0.8, []).shift).toBeGreaterThan(WEIGHT_SHIFT * 0.8);
    const devs = gaitDeviations(weakRightGluteMed, muscleStates(weakRightGluteMed));
    const m = walkTransforms(standing, model, pts, gaitPose(0.3, devs, 2.5));
    const tilt = (seg: string, a: string, b: string) => { const p = transformPoint(m[seg], model[a]), q = transformPoint(m[seg], model[b]); return Math.abs(Math.atan2(p[1] - q[1], Math.hypot(p[0] - q[0], p[2] - q[2]))); };
    expect(tilt("head", "ear-left", "ear-right")).toBeLessThan(tilt("trunk", "sc-left", "sc-right") + tilt("girdle-left", "shoulder-left", "sc-left") * 0 + 0.2);
    const ears = tilt("head", "ear-left", "ear-right"), hips = tilt("pelvis-left", "hip-left", "hip-right");
    expect(ears).toBeLessThan(hips);
  });
  it("the kneecap follows the shin; limb muscles pale toward their tendons", () => {
    const pos = new Float32Array([0, model["knee-left"][1], 0]);
    expect(skinWeights("patella-left", "thigh-left", pos, model)).toMatchObject({ a: "thigh-left", b: "shank-left" });
    const ends = tendonEnds("calf-left", new Float32Array([0, 0, 0, 0, 0.2, 0, 0, 0.4, 0]))!;
    expect(ends[0]).toBe(1);
    expect(ends[1]).toBe(0);
    expect(tendonEnds("gluteMax-left", pos)).toBeNull();
  });
});
