import { describe, expect, it } from "vitest";
import { buildAnatomy, bodyFrame, LM, muscleName, musclesFor, muscleStates, packWorld, toScene } from "./anatomy";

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
    expect(f.fwd[2]).toBeGreaterThan(0.99); // nose z was toward the camera
  });
  it("builds every muscle the colours can refer to, plus a skeleton", () => {
    const { parts } = buildAnatomy(toScene(standing()));
    const ids = new Set(parts.map((p) => p.id));
    for (const id of ["upperTrap-left", "deepNeckFlexors", "pec-right", "midBack-left", "abs", "ql-right", "gluteMed-left", "hamstring-right", "calf-left"]) expect(ids.has(id)).toBe(true);
    for (const id of ["skull", "pelvis", "femur-left", "tibia-right", "vertebra-0", "rib-4"]) expect(ids.has(id)).toBe(true);
    expect(parts.filter((p) => p.kind === "muscle").length).toBe(36);
    for (const p of parts) for (const n of JSON.stringify(p.shape).match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []) expect(Number.isFinite(Number(n))).toBe(true);
  });
});
