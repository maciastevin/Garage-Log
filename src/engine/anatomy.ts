/**
 * The 3D body view (app feature, not from the program): a simplified skeleton and the main postural muscles, placed on
 * the joints MediaPipe estimated in 3D from the photo, with muscles coloured by what the posture findings suggest.
 * It's an illustration on measured joints, not a scan: depth from one photo is an estimate.
 *
 * Tight/weak patterns follow the common "upper and lower crossed" postural model (Janda) and standard
 * physiotherapy teaching for each finding. They're likely patterns, not a diagnosis of any one muscle.
 */
import type { FindingKey } from "./posture";

export type Vec3 = [number, number, number];
export type Side = "left" | "right";
export type MuscleState = "neutral" | "tight" | "weak";

// MediaPipe Pose landmark indices.
export const LM = {
  nose: 0, lEye: 2, rEye: 5, lEar: 7, rEar: 8, mouthL: 9, mouthR: 10,
  lShoulder: 11, rShoulder: 12, lElbow: 13, rElbow: 14, lWrist: 15, rWrist: 16,
  lHip: 23, rHip: 24, lKnee: 25, rKnee: 26, lAnkle: 27, rAnkle: 28, lHeel: 29, rHeel: 30, lFoot: 31, rFoot: 32,
} as const;

/** The muscle groups drawn. Paired groups get "-left"/"-right" ids. */
export const MUSCLES = {
  upperTrap: { name: "Upper trapezius", paired: true },
  scm: { name: "Sternocleidomastoid (front of neck)", paired: true },
  deepNeckFlexors: { name: "Deep neck flexors", paired: false },
  pec: { name: "Chest (pectorals)", paired: true },
  deltoid: { name: "Shoulder (deltoid)", paired: true },
  lat: { name: "Lats", paired: true },
  midBack: { name: "Mid back (rhomboids, mid and lower trapezius)", paired: true },
  abs: { name: "Abs (rectus abdominis)", paired: false },
  oblique: { name: "Obliques", paired: true },
  ql: { name: "Quadratus lumborum (deep low back)", paired: true },
  gluteMax: { name: "Glute max", paired: true },
  gluteMed: { name: "Glute med (side of hip)", paired: true },
  hipFlexor: { name: "Hip flexors (iliopsoas)", paired: true },
  quad: { name: "Quads", paired: true },
  hamstring: { name: "Hamstrings", paired: true },
  adductor: { name: "Adductors (inner thigh)", paired: true },
  calf: { name: "Calves", paired: true },
  biceps: { name: "Biceps", paired: true },
  triceps: { name: "Triceps", paired: true },
  pecMinor: { name: "Pectoralis minor", paired: true },
  serratus: { name: "Serratus anterior", paired: true },
  rotatorCuff: { name: "Rotator cuff and teres", paired: true },
  levatorScap: { name: "Levator scapulae", paired: true },
  splenius: { name: "Splenius (back of neck)", paired: true },
  erector: { name: "Spinal erectors", paired: true },
  sartorius: { name: "Sartorius", paired: true },
  itBand: { name: "TFL and IT band", paired: true },
  shin: { name: "Shin and peroneals", paired: true },
  brachialis: { name: "Brachialis", paired: true },
  forearm: { name: "Forearm", paired: true },
} as const;
export type MuscleKey = keyof typeof MUSCLES;

export interface MuscleNote { state: Exclude<MuscleState, "neutral">; why: string }
export interface FindingInput { key: FindingKey | string; severity: "ok" | "mild" | "notable"; detail: string; label: string }

const other = (s: Side): Side => (s === "left" ? "right" : "left");
const sideIn = (text: string): Side | null => (/\bleft\b/i.test(text) ? "left" : /\bright\b/i.test(text) ? "right" : null);

/**
 * Which muscles a finding points to. Returns muscle ids ("pec-left", "abs") with tight/weak and a short reason.
 * The side comes from the finding's own sentence, e.g. "Your left shoulder sits lower."
 */
export function musclesFor(f: FindingInput): Record<string, MuscleNote> {
  if (f.severity === "ok") return {};
  const out: Record<string, MuscleNote> = {};
  const both = (m: MuscleKey, state: MuscleNote["state"], why: string) => {
    if (MUSCLES[m].paired) { out[`${m}-left`] = { state, why }; out[`${m}-right`] = { state, why }; } else out[m] = { state, why };
  };
  const one = (m: MuscleKey, side: Side, state: MuscleNote["state"], why: string) => { out[`${m}-${side}`] = { state, why }; };
  const s = sideIn(f.detail) ?? sideIn(f.label);

  switch (f.key) {
    case "forwardHead":
      both("upperTrap", "tight", "Holds the head up when it sits forward, so it stays short and busy.");
      both("scm", "tight", "Shortens as the chin pokes forward.");
      both("deepNeckFlexors", "weak", "These tuck the chin and keep the head stacked; a forward head means they're underworked.");
      both("midBack", "weak", "A forward head usually rides with a rounded upper back and long, weak mid-back muscles.");
      break;
    case "roundedShoulders":
      both("pec", "tight", "Short chest muscles pull the shoulders forward.");
      both("lat", "tight", "Tight lats roll the shoulders in and down.");
      both("midBack", "weak", "Rhomboids and lower traps pull the shoulder blades back; rounding stretches and weakens them.");
      break;
    case "hipsForward":
      both("hamstring", "tight", "With the hips pushed forward, the hamstrings tilt the pelvis back and stay short.");
      both("gluteMax", "weak", "Glutes should hold the hips over the feet; hanging on the hips forward means they switch off.");
      both("abs", "weak", "A sway stance usually comes with a weak lower core.");
      both("hipFlexor", "weak", "Hip flexors sit long and weak when the hips drift forward.");
      break;
    case "kneeHyperextension":
      both("quad", "tight", "Locking the knees back lets the quads hold you up with the joint instead of muscle.");
      both("calf", "tight", "Tight calves push the knees back.");
      both("hamstring", "weak", "Hamstrings control the back of the knee; locked knees mean they're not doing it.");
      break;
    case "shoulderTilt":
      if (s) {
        one("lat", s, "tight", `A tight lat pulls the ${s} shoulder down.`);
        one("upperTrap", other(s), "tight", `The ${other(s)} upper trap holds that shoulder high.`);
      }
      break;
    case "hipTilt":
      if (s) {
        // detail names the HIGH hip
        one("ql", s, "tight", `A tight QL hitches the ${s} hip up.`);
        one("gluteMed", other(s), "weak", `A weak ${other(s)} glute med lets the pelvis drop on that side.`);
      }
      break;
    case "headTilt":
      if (s) {
        one("upperTrap", s, "tight", `Shortened on the ${s} side, it pulls the head toward that shoulder.`);
        one("scm", s, "tight", `Shortened on the ${s} side.`);
      }
      break;
    case "lateralShift":
      if (s) {
        one("gluteMed", other(s), "weak", `Leaning over the ${s} foot often means the ${other(s)} hip isn't holding its share.`);
        one("ql", s, "tight", `The ${s} side of the trunk stays short when you lean that way.`);
      }
      break;
    case "kneeIn":
      if (s) {
        one("gluteMed", s, "weak", `A weak ${s} glute med lets the knee fall in.`);
        one("gluteMax", s, "weak", `Glute max turns the thigh out; weak, the ${s} knee drifts in.`);
        one("adductor", s, "tight", `Tight inner thigh pulls the ${s} knee toward the midline.`);
      }
      break;
    case "kneeOut":
      if (s) {
        one("adductor", s, "weak", `Weak inner-thigh muscles let the ${s} knee bow out.`);
        one("gluteMed", s, "tight", `A tight outer hip pulls the ${s} knee outward.`);
      }
      break;
  }
  return out;
}

/** All findings merged. A muscle flagged both ways keeps the first (most important) note: pass findings in priority order. */
export function muscleStates(findings: FindingInput[]): Record<string, MuscleNote> {
  const out: Record<string, MuscleNote> = {};
  for (const f of findings) for (const [id, note] of Object.entries(musclesFor(f))) if (!out[id]) out[id] = note;
  return out;
}

const BONES: Record<string, string> = {
  skull: "Skull", jaw: "Jaw", spine: "Spine", ribs: "Ribs", sternum: "Sternum", clavicle: "Collarbone", scapula: "Shoulder blade",
  pelvis: "Pelvis", humerus: "Upper arm bone", forearmBones: "Radius and ulna", hand: "Hand", femur: "Thigh bone (femur)",
  patella: "Kneecap", shinBones: "Tibia and fibula", foot: "Foot bones",
};

export function muscleName(id: string): string {
  const [key, side] = id.split("-") as [string, Side | undefined];
  const name = (MUSCLES as Record<string, { name: string }>)[key]?.name ?? BONES[key] ?? id;
  return side ? `${name}, ${side}` : name;
}

// ---------- geometry ----------

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: Vec3): Vec3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mid = (a: Vec3, b: Vec3): Vec3 => mul(add(a, b), 0.5);
export const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, mul(sub(b, a), t));

/**
 * MediaPipe world landmarks (metres, origin between the hips, y pointing DOWN) → scene points (y up).
 * Accepts 33 {x,y,z} or a flat [x,y,z,…] array as saved.
 */
export function toScene(world: { x: number; y: number; z: number }[] | number[]): Vec3[] {
  if (typeof world[0] === "number") {
    const f = world as number[];
    return Array.from({ length: f.length / 3 }, (_, i) => [f[i * 3], -f[i * 3 + 1], -f[i * 3 + 2]] as Vec3);
  }
  return (world as { x: number; y: number; z: number }[]).map((p) => [p.x, -p.y, -p.z] as Vec3);
}

/** Saved form: 99 numbers (x, y, z per landmark), metres to the millimetre. */
export function packWorld(world: { x: number; y: number; z: number }[]): number[] {
  return world.slice(0, 33).flatMap((p) => [Math.round(p.x * 1000) / 1000, Math.round(p.y * 1000) / 1000, Math.round(p.z * 1000) / 1000]);
}

/** The body's own axes: right = toward the person's left side, up = hips→shoulders, fwd = the way they face. */
export interface Frame { right: Vec3; up: Vec3; fwd: Vec3; hip: Vec3; shoulder: Vec3 }

export function bodyFrame(p: Vec3[]): Frame {
  const hip = mid(p[LM.lHip], p[LM.rHip]);
  const shoulder = mid(p[LM.lShoulder], p[LM.rShoulder]);
  const up = norm(sub(shoulder, hip));
  let right = norm(sub(mid(p[LM.lShoulder], p[LM.lHip]), mid(p[LM.rShoulder], p[LM.rHip])));
  right = norm(sub(right, mul(up, dot(right, up))));
  let fwd = norm(cross(up, right));
  const ears = mid(p[LM.lEar], p[LM.rEar]);
  if (dot(fwd, sub(p[LM.nose], ears)) < 0) fwd = mul(fwd, -1);
  return { right, up, fwd, hip, shoulder };
}

/** Rotation (3×3, rows) that turns unit vector a onto unit vector b. */
function rotationBetween(a: Vec3, b: Vec3): number[][] {
  const v = cross(a, b), c = dot(a, b), s2 = dot(v, v);
  const I = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  if (s2 < 1e-12) return I;
  const K = [[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]];
  const K2 = K.map((r, i) => r.map((_, j) => K[i][0] * K[0][j] + K[i][1] * K[1][j] + K[i][2] * K[2][j]));
  const f = (1 - c) / s2;
  return I.map((r, i) => r.map((x, j) => x + K[i][j] + K2[i][j] * f));
}
const apply = (R: number[][], v: Vec3): Vec3 => [dot(R[0] as Vec3, v), dot(R[1] as Vec3, v), dot(R[2] as Vec3, v)];
const UP: Vec3 = [0, 1, 0];

/**
 * Takes out the camera angle. MediaPipe's 3D joints are in the camera's frame, so a phone pointed down tips the
 * whole body. The floor is level: the plane through both heels and toes gives the true "up". If the feet are
 * unreliable (the floor disagrees with the body's own axis by more than 20°), it uses the ankles→shoulders line,
 * and it never corrects more than 35°.
 */
export function levelToFloor(p: Vec3[]): { points: Vec3[]; tiltDeg: number; by: "floor" | "body" | "none" } {
  const ankle = mid(p[LM.lAnkle], p[LM.rAnkle]);
  const body = norm(sub(mid(p[LM.lShoulder], p[LM.rShoulder]), ankle));
  const along = sub(mid(p[LM.lFoot], p[LM.rFoot]), mid(p[LM.lHeel], p[LM.rHeel]));
  const across = sub(mid(p[LM.lHeel], p[LM.lFoot]), mid(p[LM.rHeel], p[LM.rFoot]));
  let n = norm(cross(across, along));
  if (dot(n, body) < 0) n = mul(n, -1);
  const angle = (a: Vec3) => (Math.acos(Math.max(-1, Math.min(1, dot(a, UP)))) * 180) / Math.PI;
  const floorOk = len(along) > 0.05 && len(across) > 0.05 && (Math.acos(Math.max(-1, Math.min(1, dot(n, body)))) * 180) / Math.PI <= 20;
  const up = floorOk ? n : body;
  const tilt = angle(up);
  if (tilt > 35 || tilt < 0.5) return { points: p, tiltDeg: tilt < 0.5 ? 0 : 0, by: "none" };
  const R = rotationBetween(up, UP);
  return { points: p.map((q) => add(ankle, apply(R, sub(q, ankle)))), tiltDeg: Math.round(tilt * 10) / 10, by: floorOk ? "floor" : "body" };
}

/** Model joint names (from public/anatomy/bp3d.json) → MediaPipe landmark index. */
const JOINT_LM: Record<string, number> = {
  "hip-left": LM.lHip, "hip-right": LM.rHip, "knee-left": LM.lKnee, "knee-right": LM.rKnee, "ankle-left": LM.lAnkle, "ankle-right": LM.rAnkle,
  "heel-left": LM.lHeel, "heel-right": LM.rHeel, "toe-left": LM.lFoot, "toe-right": LM.rFoot, "shoulder-left": LM.lShoulder, "shoulder-right": LM.rShoulder,
  "elbow-left": LM.lElbow, "elbow-right": LM.rElbow, "wrist-left": LM.lWrist, "wrist-right": LM.rWrist, "ear-left": LM.lEar, "ear-right": LM.rEar, nose: LM.nose,
};

/** Orthonormal frame with x along `primary` and y as close to `secondary` as possible (columns as rows here). */
function frameOf(primary: Vec3, secondary: Vec3): [Vec3, Vec3, Vec3] {
  const x = norm(primary);
  const y = norm(sub(secondary, mul(x, dot(secondary, x))));
  return [x, y, cross(x, y)];
}

/**
 * One rigid move + uniform scale per body segment that carries the anatomy model's segment onto the measured one:
 * x' = to + k·R·(x − from). Returned as a column-major 4×4 (three.js Matrix4.fromArray order).
 */
export function segmentTransforms(model: Record<string, Vec3>, measured: Vec3[]): Record<string, number[]> {
  const P = (name: string) => measured[JOINT_LM[name]];
  const M = (name: string) => model[name];
  const midM = (a: string, b: string) => mid(M(a), M(b));
  const midP = (a: string, b: string) => mid(P(a), P(b));
  const F = bodyFrame(measured);
  // The model's own body frame, worked out the same way as yours, so a stance like the model's maps to itself.
  const asLandmarks: Vec3[] = Array.from({ length: 33 }, () => [0, 0, 0] as Vec3);
  for (const [name, i] of Object.entries(JOINT_LM)) asLandmarks[i] = model[name];
  const G = bodyFrame(asLandmarks);
  const modelFwd = G.fwd, modelUp = G.up, modelRight = G.right;
  const trunkK = len(sub(midP("shoulder-left", "shoulder-right"), midP("hip-left", "hip-right"))) / len(sub(midM("shoulder-left", "shoulder-right"), midM("hip-left", "hip-right")));

  const make = (from: Vec3, to: Vec3, mFrame: [Vec3, Vec3, Vec3], pFrame: [Vec3, Vec3, Vec3], k: number) => {
    // R = P·Mᵀ (frames as rows of basis vectors)
    const R = [0, 1, 2].map((i) => [0, 1, 2].map((j) => pFrame[0][i] * mFrame[0][j] + pFrame[1][i] * mFrame[1][j] + pFrame[2][i] * mFrame[2][j]));
    const t = sub(to, mul(apply(R, from), k));
    return [R[0][0] * k, R[1][0] * k, R[2][0] * k, 0, R[0][1] * k, R[1][1] * k, R[2][1] * k, 0, R[0][2] * k, R[1][2] * k, R[2][2] * k, 0, t[0], t[1], t[2], 1];
  };
  const limb = (a: string, b: string, secM: Vec3, secP: Vec3) =>
    make(M(a), P(a), frameOf(sub(M(b), M(a)), secM), frameOf(sub(P(b), P(a)), secP), len(sub(P(b), P(a))) / len(sub(M(b), M(a))));

  const out: Record<string, number[]> = {};
  const hipM = midM("hip-left", "hip-right"), hipP = midP("hip-left", "hip-right");
  out.trunk = make(hipM, hipP, frameOf(sub(midM("shoulder-left", "shoulder-right"), hipM), modelRight), frameOf(sub(midP("shoulder-left", "shoulder-right"), hipP), F.right), trunkK);
  out.pelvis = make(hipM, hipP, frameOf(sub(M("hip-left"), M("hip-right")), modelUp), frameOf(sub(P("hip-left"), P("hip-right")), F.up), trunkK);
  const earM = midM("ear-left", "ear-right"), earP = midP("ear-left", "ear-right");
  out.head = make(earM, earP, frameOf(sub(M("ear-left"), M("ear-right")), sub(M("nose"), earM)), frameOf(sub(P("ear-left"), P("ear-right")), sub(P("nose"), earP)), trunkK);
  for (const s of ["left", "right"] as Side[]) {
    const footP = sub(P(`toe-${s}`), P(`heel-${s}`));
    const footM = sub(M(`toe-${s}`), M(`heel-${s}`));
    out[`upperArm-${s}`] = limb(`shoulder-${s}`, `elbow-${s}`, modelFwd, F.fwd);
    out[`forearm-${s}`] = limb(`elbow-${s}`, `wrist-${s}`, modelFwd, F.fwd);
    out[`thigh-${s}`] = limb(`hip-${s}`, `knee-${s}`, footM, footP);
    out[`shank-${s}`] = limb(`knee-${s}`, `ankle-${s}`, footM, footP);
    out[`foot-${s}`] = make(M(`heel-${s}`), P(`heel-${s}`), frameOf(footM, sub(M(`ankle-${s}`), M(`heel-${s}`))), frameOf(footP, sub(P(`ankle-${s}`), P(`heel-${s}`))), len(footP) / len(footM));
    out[`pelvis-${s}`] = out.pelvis;
  }
  return out;
}

/** Multiplies a point by a column-major 4×4 (for tests and pickers). */
export function transformPoint(m: number[], p: Vec3): Vec3 {
  return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
}
