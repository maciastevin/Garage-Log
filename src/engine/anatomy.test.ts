import { describe, expect, it } from "vitest";
import bp3d from "../../public/anatomy/bp3d.json";
import { bodyFrame, levelToFloor, LM, muscleName, musclesFor, muscleStates, packWorld, segmentTransforms, toScene, transformPoint, type Vec3 } from "./anatomy";

/** A standing person facing the camera, MediaPipe world style (metres, hips at origin, y down, z toward camera < 0). */
function standing(): { x: number; y: number; z: number }[] {
  const pts = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 }));
  const set = (i: number, x: number, y: number, z = 0) => { pts[i] = { x, y, z }; };
  set(LM.nose, 0, -0.62, -0.1); set(LM.lEar, 0.07, -0.6, 0); set(LM.rEar, -0.07, -0.6, 0);
  set(LM.lShoulder, 0.18, -0.48); set(LM.rShoulder, -0.18, -0.48);
  set(LM.lElbow, 0.21, -0.2); set(LM.rElbow, -0.21, -0.2); set(LM.lWrist, 0.22, 0.05); set(LM.rWrist, -0.22, 0.05);
  set(LM.lHip, 0.1, 0); set(LM.rHip, -0.1, 0); set(LM.lKnee, 0.1, 0.45); set(LM.rKnee, -0.1, 0.45);
  set(LM.lAnkle, 0.1, 0.88); set(LM.rAnkle, -0.1, 0.88); set(LM.lHeel, 0.1, 0.92, 0.04); set(LM.rHeel, -0.1, 0.92, 0.04);
  set(LM.lFoot, 0.11, 0.93, -0.15); set(LM.rFoot, -0.11, 0.93, -0.15);
  return pts;
}

describe("anatomy: which muscles a finding points to", () => {
  it("forward head: upper traps tight, deep neck flexors weak", () => {
    const m = musclesFor({ key: "forwardHead", severity: "notable", detail: "Your head sits forward of your shoulders.", label: "Head position" });
    expect(m["upperTrap-left"].state).toBe("tight");
    expect(m["upperTrap-right"].state).toBe("tight");
    expect(m.deepNeckFlexors.state).toBe("weak");
  });
  it("uses the side the finding names", () => {
    const m = musclesFor({ key: "hipTilt", severity: "mild", detail: "Your right hip sits higher.", label: "Hip height" });
    expect(m["ql-right"].state).toBe("tight");
    expect(m["gluteMed-left"].state).toBe("weak");
    expect(m["ql-left"]).toBeUndefined();
  });
  it("knee in uses the label's side", () => {
    const m = musclesFor({ key: "kneeIn", severity: "mild", detail: "Your left knee drifts in from the hip–ankle line.", label: "Left knee" });
    expect(Object.keys(m).sort()).toEqual(["adductor-left", "gluteMax-left", "gluteMed-left"]);
  });
  it("an OK finding marks nothing; the first finding wins a clash", () => {
    expect(musclesFor({ key: "forwardHead", severity: "ok", detail: "", label: "" })).toEqual({});
    const merged = muscleStates([
      { key: "kneeHyperextension", severity: "notable", detail: "", label: "Knees" }, // hamstrings weak
      { key: "hipsForward", severity: "mild", detail: "", label: "Hip position" }, // hamstrings tight
    ]);
    expect(merged["hamstring-left"].state).toBe("weak");
  });
  it("names read well", () => {
    expect(muscleName("gluteMed-left")).toBe("Glute med (side of hip), left");
    expect(muscleName("abs")).toBe("Abs (rectus abdominis)");
  });
});

describe("anatomy: geometry", () => {
  const model = (bp3d as unknown as { joints: Record<string, Vec3> }).joints;
  /** Landmarks placed exactly on the model's own joints (scene space). */
  const onModel = (): Vec3[] => {
    const p: Vec3[] = Array.from({ length: 33 }, () => [0, 0, 0] as Vec3);
    const put: [string, number][] = [["hip-left", LM.lHip], ["hip-right", LM.rHip], ["knee-left", LM.lKnee], ["knee-right", LM.rKnee], ["ankle-left", LM.lAnkle], ["ankle-right", LM.rAnkle], ["heel-left", LM.lHeel], ["heel-right", LM.rHeel], ["toe-left", LM.lFoot], ["toe-right", LM.rFoot], ["shoulder-left", LM.lShoulder], ["shoulder-right", LM.rShoulder], ["elbow-left", LM.lElbow], ["elbow-right", LM.rElbow], ["wrist-left", LM.lWrist], ["wrist-right", LM.rWrist], ["ear-left", LM.lEar], ["ear-right", LM.rEar], ["nose", LM.nose]];
    for (const [k, i] of put) p[i] = model[k];
    return p;
  };
  const near = (a: Vec3, b: Vec3, tol = 1e-6) => a.forEach((n, i) => expect(Math.abs(n - b[i])).toBeLessThan(tol));

  it("flips MediaPipe's y-down world to y-up and round-trips the saved form", () => {
    const w = standing();
    const s = toScene(w);
    expect(s[LM.lShoulder][1]).toBeGreaterThan(s[LM.lHip][1]);
    const back = toScene(packWorld(w));
    back.forEach((v, i) => v.forEach((n, j) => expect(n).toBeCloseTo(s[i][j], 3)));
    expect(packWorld(w)).toHaveLength(99);
  });
  it("the body frame points up the spine, toward the left side, and the way the nose faces", () => {
    const f = bodyFrame(toScene(standing()));
    expect(f.up[1]).toBeCloseTo(1, 3);
    expect(f.right[0]).toBeCloseTo(1, 3);
    expect(f.fwd[2]).toBeGreaterThan(0.99);
  });
  it("when you stand like the model, every segment stays where it is", () => {
    const t = segmentTransforms(model, onModel());
    for (const seg of ["trunk", "pelvis", "head", "thigh-left", "shank-right", "upperArm-left", "forearm-right", "foot-left"]) {
      near(transformPoint(t[seg], [0.03, 0.2, -0.05]), [0.03, 0.2, -0.05], 1e-6);
    }
  });
  it("each limb's model joints land on your measured joints", () => {
    const p = onModel().map((v) => [v[0] * 1.1, v[1] * 1.1, v[2] * 1.1] as Vec3); // a taller person
    p[LM.lKnee] = [p[LM.lKnee][0] + 0.06, p[LM.lKnee][1], p[LM.lKnee][2] + 0.03]; // knee off line
    const t = segmentTransforms(model, p);
    near(transformPoint(t["thigh-left"], model["hip-left"]), p[LM.lHip], 1e-9);
    near(transformPoint(t["thigh-left"], model["knee-left"]), p[LM.lKnee], 1e-9);
    near(transformPoint(t["shank-left"], model["ankle-left"]), p[LM.lAnkle], 1e-9);
  });
  /** The model lies with its toes pointed slightly; a standing person's heel and toe sit on the same floor. */
  const flatFeet = (): Vec3[] => {
    const p = onModel();
    for (const [h, t] of [[LM.lHeel, LM.lFoot], [LM.rHeel, LM.rFoot]]) p[t] = [p[t][0], p[h][1], p[t][2]];
    return p;
  };
  it("takes out a phone pointed 15° down, using the floor under the feet", () => {
    const pts = flatFeet();
    const a = (15 * Math.PI) / 180;
    const tipped = pts.map(([x, y, z]) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)] as Vec3);
    const { points, tiltDeg, by } = levelToFloor(tipped);
    expect(by).toBe("floor");
    expect(tiltDeg).toBeGreaterThan(13);
    expect(tiltDeg).toBeLessThan(17);
    const sh = points[LM.lShoulder], an = points[LM.lAnkle];
    expect(Math.abs(sh[2] - an[2])).toBeLessThan(0.06); // shoulder back over the ankle, not tipped forward
  });
  it("leaves a level photo alone", () => {
    expect(levelToFloor(flatFeet()).by).toBe("none");
  });
});
