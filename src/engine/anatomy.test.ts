import { describe, expect, it } from "vitest";
import bp3d from "../../public/anatomy/bp3d.json";
import { bodyFrame, fromImage, fuseViews, levelImage, planeSource, LM, MUSCLES, muscleName, musclesFor, muscleStates, packWorld, segmentTransforms, toScene, transformPoint, type Vec3 } from "./anatomy";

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
    expect(Object.keys(m).sort()).toEqual(["adductor-left", "footIntrinsic-left", "gluteMax-left", "gluteMed-left", "tibPost-left"]);
  });
  it("an OK finding marks nothing; the first finding wins a clash", () => {
    expect(musclesFor({ key: "forwardHead", severity: "ok", detail: "", label: "" })).toEqual({});
    const merged = muscleStates([
      { key: "kneeHyperextension", severity: "notable", detail: "", label: "Knees" }, // hamstrings weak
      { key: "hipsForward", severity: "mild", detail: "", label: "Hip position" }, // hamstrings tight
    ]);
    expect(merged["hamstring-left"].state).toBe("weak");
  });
  it("feet: a low arch flags the arch's own muscles, on that side only", () => {
    const m = musclesFor({ key: "archLow", severity: "mild", detail: "Your right arch sits low and the foot rolls in (pronates).", label: "Right arch" });
    expect(m["tibPost-right"].state).toBe("weak");
    expect(m["footIntrinsic-right"].state).toBe("weak");
    expect(m["calf-right"].state).toBe("tight");
    expect(Object.keys(m).every((k) => k.endsWith("-right"))).toBe(true);
    expect(musclesFor({ key: "footOut", severity: "mild", detail: "Your left foot turns out.", label: "Left foot" })["deepRotators-left"].state).toBe("tight");
  });
  it("every muscle part in the model has a name, and every named muscle has a part", () => {
    const parts = (bp3d as unknown as { parts: { id: string; kind: string }[] }).parts;
    const ids = new Set(parts.map((p) => p.id.split("-")[0]));
    for (const p of parts) expect(muscleName(p.id)).not.toBe(p.id);
    for (const k of Object.keys(MUSCLES)) expect(ids.has(k)).toBe(true);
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
  /** A photo's scene points (as MediaPipe would give, y up): the model's joints seen from the front, garbage depth. */
  const frontPhoto = (edit?: (p: Vec3[]) => void): Vec3[] => {
    const p = onModel().map(([x, y, z]) => [x, y, z * 3 + 0.4] as Vec3); // depth is unreliable: scrambled on purpose
    edit?.(p);
    return p;
  };
  /** Seen from the side, facing +x: camera x = the person's forward, camera z = their left/right (scrambled). */
  const sidePhoto = (edit?: (p: Vec3[]) => void): Vec3[] => {
    const p = onModel().map(([x, y, z]) => [z, y, x * -2 + 0.3] as Vec3);
    // The model lies with its toes pointed; a standing person's heel and toe sit on the same floor.
    for (const [h, t] of [[LM.lHeel, LM.lFoot], [LM.rHeel, LM.rFoot]]) p[t] = [p[t][0], p[h][1], p[t][2]];
    edit?.(p);
    return p;
  };
  const ankleMid = () => { const a = model["ankle-left"], b = model["ankle-right"]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] as Vec3; };

  it("front only: left–right from the photo, forward–back from the neutral model (never the guessed depth)", () => {
    const f = fuseViews({ front: frontPhoto() }, model);
    expect(f.from).toEqual({ lateral: "front", depth: "model" });
    const a = ankleMid();
    near(f.points[LM.lShoulder], [model["shoulder-left"][0] - a[0], model["shoulder-left"][1] - a[1], model["shoulder-left"][2] - a[2]], 2e-3);
  });
  it("side adds forward–back: a forward head shows, without touching left–right", () => {
    const f = fuseViews({ front: frontPhoto(), side: sidePhoto((p) => { p[LM.lEar][0] += 0.06; p[LM.rEar][0] += 0.06; p[LM.nose][0] += 0.06; }) }, model);
    expect(f.from.depth).toBe("side");
    const ear = f.points[LM.lEar], sh = f.points[LM.lShoulder];
    expect(ear[2] - sh[2]).toBeGreaterThan(model["ear-left"][2] - model["shoulder-left"][2] + 0.05);
    expect(ear[0]).toBeCloseTo(model["ear-left"][0] - ankleMid()[0], 2);
  });
  it("a back photo mirrors left and right back the right way", () => {
    const back = frontPhoto((p) => { for (const q of p) q[0] = -q[0]; });
    const f = fuseViews({ back }, model);
    expect(f.points[LM.lShoulder][0]).toBeGreaterThan(0);
    expect(f.from.lateral).toBe("back");
  });
  it("levels a photo taken with the phone rolled 4°, and says so", () => {
    const a = (4 * Math.PI) / 180;
    const rolled = frontPhoto().map(([x, y, z]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z] as Vec3);
    const f = fuseViews({ front: rolled }, model);
    expect(f.tilt).toBeCloseTo(4, 0);
    expect(Math.abs(f.points[LM.lShoulder][1] - f.points[LM.rShoulder][1])).toBeLessThan(0.002);
  });
  it("a check saved level (Dec 9 2026 on) isn't levelled again on uneven heels", () => {
    const photo = frontPhoto((p) => { p[LM.lHeel][1] += 0.008; }); // heels at different heights: feet apart in depth
    const flat = (pts: Vec3[]) => pts.flatMap(([x, y, z]) => [x, -y, -z]);
    expect(fuseViews({ front: toScene(flat(photo)) }, model).tilt).toBeGreaterThan(1);
    const marked = toScene([...flat(photo), -7, -7, 0]);
    expect(fuseViews({ front: marked }, model).tilt).toBe(0);
  });
  it("levelImage turns saved landmarks about the ankles and planeSource marks them", () => {
    const img: number[] = Array.from({ length: 66 }, (_, i) => (i % 2 ? 1 : 0.5));
    img[27 * 2] = 0.45; img[28 * 2] = 0.55; img[0] = 0.5; img[1] = 0.1; // nose straight above the ankles
    const out = levelImage(img, 10);
    expect(out[0]).toBeLessThan(0.5); // a clockwise-rolled photo: the top swings back left
    expect(levelImage(img, 0)).toBe(img);
    expect(planeSource({ image: img, levelled: true })!.length).toBe(102);
    expect(planeSource({ image: img })!.length).toBe(99);
  });
  it("the head stays on the neck: C7 sits where the trunk puts it, ears where you measured them", () => {
    const f = fuseViews({ front: frontPhoto(), side: sidePhoto((p) => { p[LM.lEar][0] += 0.05; p[LM.rEar][0] += 0.05; p[LM.nose][0] += 0.05; }) }, model);
    const t = segmentTransforms(model, f.points);
    near(transformPoint(t.neck, model.c7), transformPoint(t.trunk, model.c7), 1e-9);
    const earMid: Vec3 = [(model["ear-left"][0] + model["ear-right"][0]) / 2, (model["ear-left"][1] + model["ear-right"][1]) / 2, (model["ear-left"][2] + model["ear-right"][2]) / 2];
    const got = transformPoint(t.head, earMid);
    const want: Vec3 = [(f.points[LM.lEar][0] + f.points[LM.rEar][0]) / 2, (f.points[LM.lEar][1] + f.points[LM.rEar][1]) / 2, (f.points[LM.lEar][2] + f.points[LM.rEar][2]) / 2];
    const c7 = transformPoint(t.trunk, model.c7);
    const dir = (v: Vec3) => { const d = [v[0] - c7[0], v[1] - c7[1], v[2] - c7[2]]; const l = Math.hypot(d[0], d[1], d[2]); return d.map((n) => n / l) as Vec3; };
    near(dir(got), dir(want), 1e-6);
  });
});

describe("photo points pose the figure", () => {
  it("packs photo landmarks in image-height units and prefers them over the 3D estimate", async () => {
    const { packImage, planeSource } = await import("./anatomy");
    const lm = Array.from({ length: 33 }, (_, i) => ({ x: i / 33, y: 0.5 }));
    const img = packImage(lm, 1080, 1920);
    expect(img).toHaveLength(66);
    expect(img[2]).toBeCloseTo((1 / 33) * (1080 / 1920), 4);
    const src = planeSource({ world: Array(99).fill(1), image: img })!;
    expect(src).toHaveLength(99);
    expect(src[3]).toBeCloseTo(img[2], 6);
    expect(src[5]).toBe(0);
    expect(planeSource({ world: [9] })).toEqual([9]);
  });
  it("a figure from photo points matches the photo's left–right, whatever the 3D estimate said", async () => {
    const { fuseViews, toScene, planeSource, LM: lm } = await import("./anatomy");
    // Photo: shoulders and hips shifted 4 units toward the person's left (image right in a front photo), feet even.
    const img: number[] = [];
    for (let i = 0; i < 33; i++) {
      const has = (xs: number[]) => xs.includes(i);
      const upper = has([lm.nose, lm.lEar, lm.rEar, lm.lShoulder, lm.rShoulder, lm.lHip, lm.rHip]);
      const side = has([lm.lShoulder, lm.lHip, lm.lKnee, lm.lAnkle, lm.lHeel, lm.lFoot, lm.lEar]) ? 1 : has([lm.rShoulder, lm.rHip, lm.rKnee, lm.rAnkle, lm.rHeel, lm.rFoot, lm.rEar]) ? -1 : 0;
      const y = i === lm.nose ? 0.1 : has([lm.lEar, lm.rEar]) ? 0.1 : has([lm.lShoulder, lm.rShoulder]) ? 0.2 : has([lm.lHip, lm.rHip]) ? 0.5 : has([lm.lKnee, lm.rKnee]) ? 0.72 : 0.95;
      img.push(0.5 + side * 0.08 + (upper ? 0.04 : 0), y);
    }
    const f = fuseViews({ front: toScene(planeSource({ image: img })!) }, (bp3d as unknown as { joints: Record<string, Vec3> }).joints);
    const shoulders = (f.points[lm.lShoulder][0] + f.points[lm.rShoulder][0]) / 2, ankles = (f.points[lm.lAnkle][0] + f.points[lm.rAnkle][0]) / 2;
    expect(shoulders - ankles).toBeGreaterThan(0.01); // toward the person's left, as in the photo
  });
});

describe("fromImage", () => {
  it("tells photo landmarks from the old world-only estimate", () => {
    const image = Array.from({ length: 66 }, (_, i) => i / 100);
    const world = Array.from({ length: 99 }, (_, i) => (i % 7) / 10 + 0.01);
    expect(fromImage(planeSource({ image, world }))).toBe(true);
    expect(fromImage(planeSource({ world }))).toBe(false);
    expect(fromImage(undefined)).toBe(false);
  });
});
