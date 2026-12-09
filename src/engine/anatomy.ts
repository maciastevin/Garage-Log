/**
 * The 3D body view (app feature, not from the program): a simplified skeleton and the main postural muscles, placed on
 * the joints MediaPipe estimated in 3D from the photo, with muscles coloured by what the posture findings suggest.
 * It's an illustration on measured joints, not a scan: depth from one photo is an estimate.
 *
 * Tight/weak patterns follow the common "upper and lower crossed" postural model (Janda) and standard
 * physiotherapy teaching for each finding. They're likely patterns, not a diagnosis of any one muscle.
 */
import { MAX_CAMERA_TILT, type FindingKey } from "./posture";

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
  tibAnt: { name: "Tibialis anterior (front of shin)", paired: true },
  tibPost: { name: "Tibialis posterior (holds the arch up)", paired: true },
  peroneal: { name: "Peroneals (outside of shin)", paired: true },
  toeFlexors: { name: "Long toe flexors (deep calf)", paired: true },
  toeExtensors: { name: "Toe extensors (front of shin)", paired: true },
  footIntrinsic: { name: "Arch muscles (sole of the foot)", paired: true },
  footDorsal: { name: "Short toe extensors (top of foot)", paired: true },
  achilles: { name: "Achilles tendon", paired: true },
  gluteMin: { name: "Glute min (deep side of hip)", paired: true },
  deepRotators: { name: "Deep hip rotators (piriformis group)", paired: true },
  scalenes: { name: "Scalenes (side of neck)", paired: true },
  suboccipitals: { name: "Suboccipitals (base of skull)", paired: true },
  jawMuscles: { name: "Jaw muscles (masseter, temporalis)", paired: true },
  brachialis: { name: "Brachialis", paired: true },
  forearm: { name: "Forearm", paired: true },
} as const;
export type MuscleKey = keyof typeof MUSCLES;

export interface MuscleNote { state: Exclude<MuscleState, "neutral">; why: string }
export interface FindingInput { key: FindingKey | string; severity: "ok" | "mild" | "notable"; detail: string; label: string; value?: string }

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
    case "cva":
      both("upperTrap", "tight", "Holds the head up when it sits forward, so it stays short and busy.");
      both("scm", "tight", "Shortens as the chin pokes forward.");
      both("deepNeckFlexors", "weak", "These tuck the chin and keep the head stacked; a forward head means they're underworked.");
      both("midBack", "weak", "A forward head usually rides with a rounded upper back and long, weak mid-back muscles.");
      both("suboccipitals", "tight", "With the head forward, these tip the face back up to keep the eyes level, so they stay short.");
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
      both("achilles", "tight", "A short calf and Achilles pull the shin back over the foot.");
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
        one("tibPost", s, "weak", `The knee follows the foot: when this arch support gives, the ${s} shin turns in and the knee goes with it.`);
        one("footIntrinsic", s, "weak", `Weak arch muscles let the ${s} foot roll in under the knee.`);
      }
      break;
    case "archLow":
      if (s) {
        one("tibPost", s, "weak", `Tibialis posterior is the main sling under the ${s} arch; a low arch means it's losing.`);
        one("footIntrinsic", s, "weak", `The small muscles in the sole hold the ${s} arch's shape; they're underworked.`);
        one("toeFlexors", s, "weak", `The long toe flexors help lift the ${s} arch at push-off.`);
        one("peroneal", s, "tight", `Peroneals pull the ${s} foot out and flat when the arch muscles don't balance them.`);
        one("calf", s, "tight", `A tight ${s} calf steals ankle bend, and the foot finds it by collapsing the arch.`);
        one("achilles", s, "tight", `A short ${s} Achilles limits ankle bend.`);
        one("gluteMed", s, "weak", `A flat ${s} foot turns the shin and thigh in; glute med is what resists that from above.`);
      }
      break;
    case "archHigh":
      if (s) {
        one("footIntrinsic", s, "tight", `A high, stiff ${s} arch keeps the sole muscles and plantar fascia short.`);
        one("tibPost", s, "tight", `Holds the ${s} foot rolled out.`);
        one("calf", s, "tight", `High arches usually come with a tight ${s} calf.`);
        one("peroneal", s, "weak", `Weak peroneals let the ${s} ankle roll out; that's the usual sprain.`);
      }
      break;
    case "footOut":
      if (s) {
        one("deepRotators", s, "tight", `Tight deep hip rotators turn the whole ${s} leg out.`);
        one("calf", s, "tight", `With a tight ${s} calf, turning the foot out is the way around a stiff ankle.`);
        one("gluteMed", s, "weak", `The front of glute med turns the ${s} thigh in; weak, the leg rests turned out.`);
        one("tibPost", s, "weak", `A turned-out ${s} foot rolls over its inner edge, loading the arch support.`);
      }
      break;
    case "footIn":
      if (s) {
        one("itBand", s, "tight", `A tight TFL turns the ${s} thigh in.`);
        one("adductor", s, "tight", `Tight inner thigh turns the ${s} leg in.`);
        one("deepRotators", s, "weak", `Weak outward rotators let the ${s} leg rest turned in.`);
        one("gluteMax", s, "weak", `Glute max turns the thigh out; weak, the ${s} foot points in.`);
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
  patella: "Kneecap", shinBones: "Tibia and fibula", foot: "Foot bones (heel, arch and metatarsals)", toes: "Toe bones",
  neck: "Neck vertebrae", ribCartilage: "Rib cartilage", plantarLigament: "Long plantar ligament (under the arch)", inguinal: "Inguinal ligament",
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

/**
 * Saved photo landmarks: 66 numbers (x, y per landmark) in units of the image height, origin top-left, so
 * left–right and up–down are on the same scale. These are what the 2D measurements use.
 */
export function packImage(lm: { x: number; y: number }[], width: number, height: number): number[] {
  const k = width / (height || 1);
  return lm.slice(0, 33).flatMap((p) => [Math.round(p.x * k * 10000) / 10000, Math.round(p.y * 10000) / 10000]);
}

/**
 * The points the 3D figure is posed from for one photo. Left–right and height come from the photo itself (the same
 * points the measurements use) when saved; MediaPipe's estimated 3D joints are the fallback for older checks. The
 * 3D estimate guesses foot positions badly enough to tip the figure against what the photo shows.
 * Returns the saved 3D layout (99 numbers, y down), with z = 0 for photo points: only x and y are used.
 */
export function planeSource(p: { world?: number[]; image?: number[]; levelled?: boolean }): number[] | undefined {
  if (p.image && p.image.length >= 66) {
    const pts = Array.from({ length: 33 }, (_, i) => [p.image![i * 2], p.image![i * 2 + 1], 0]).flat();
    // Checks from Dec 9 2026 are saved levelled by the phone roll read from the background: mark them so the figure
    // isn't levelled a second time on the feet (a 34th point, LEVELLED_MARK).
    return p.levelled ? [...pts, ...LEVELLED_MARK] : pts;
  }
  return p.world;
}

/**
 * Saved photo landmarks turned level by the phone roll (+ = the photo is rotated clockwise), about the ankles'
 * midpoint, the same turn the 2D check makes before measuring.
 */
export function levelImage(image: number[], roll: number): number[] {
  if (!roll || image.length < 66) return image;
  const cx = (image[27 * 2] + image[28 * 2]) / 2, cy = (image[27 * 2 + 1] + image[28 * 2 + 1]) / 2;
  const r = (-roll * Math.PI) / 180, c = Math.cos(r), sn = Math.sin(r);
  const out = image.slice();
  for (let i = 0; i + 1 < image.length; i += 2) {
    const dx = image[i] - cx, dy = image[i + 1] - cy;
    out[i] = Math.round((cx + dx * c - dy * sn) * 10000) / 10000;
    out[i + 1] = Math.round((cy + dx * sn + dy * c) * 10000) / 10000;
  }
  return out;
}

/** Marker point appended to a plane source that is already level (see planeSource). */
export const LEVELLED_MARK = [-7, -7, 0];
const isLevelled = (pts: Vec3[]) => pts.length > 33 && pts[33][0] === -7 && pts[33][1] === 7;

/**
 * True when a plane source came from the photo's own landmarks (planeSource fills z with 0). Older checks only
 * have MediaPipe's world estimate, whose left–right and height are too rough to report as bone offsets.
 */
export function fromImage(src: number[] | undefined): boolean {
  return !!src && src.length >= 99 && src.every((v, i) => i % 3 !== 2 || v === 0);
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

/**
 * Combines your checks into one set of joints, taking each direction from the photo that actually sees it:
 * a front (or back) photo measures left–right and height; a side photo measures forward–back and height.
 * Depth guessed from a single photo is never used. A direction no photo saw comes from the anatomy model's
 * neutral stance, so a front-only figure stands straight in profile until you add a side check.
 *
 * Inputs are scene points (toScene). Each view is levelled in its own image plane using the floor line
 * (heel to heel from the front, heel to toe from the side), up to 8°.
 * Output: 33 scene points, floor at the ankles' height, centred between the ankles, in the model's size.
 */
export interface Views { front?: Vec3[]; back?: Vec3[]; side?: Vec3[] }
export interface Fused { points: Vec3[]; from: { lateral: "front" | "back" | "model"; depth: "side" | "model" }; tilt: number }

// Same caps as the 2D check (MAX_CAMERA_TILT), so a photo levelled in 2D is levelled the same way in 3D.

/** Rotates (u, y) pairs so the line a→b is level. Returns the angle used (deg); 0 when over the cap. */
function levelPlane(pts: [number, number][], a: [number, number], b: [number, number], max: number): number {
  const [p, q] = a[0] <= b[0] ? [a, b] : [b, a];
  const ang = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
  if (!Number.isFinite(ang) || Math.abs(ang) > max) return 0;
  const r = (-ang * Math.PI) / 180, c = Math.cos(r), sn = Math.sin(r);
  for (const v of pts) { const [u, y] = v; v[0] = u * c - y * sn; v[1] = u * sn + y * c; }
  return Math.abs(ang);
}

/** Left/right partners among the landmarks the figure uses. */
const PAIRS: Record<number, number> = (() => {
  const p: [number, number][] = [[LM.lEar, LM.rEar], [LM.lShoulder, LM.rShoulder], [LM.lElbow, LM.rElbow], [LM.lWrist, LM.rWrist], [LM.lHip, LM.rHip], [LM.lKnee, LM.rKnee], [LM.lAnkle, LM.rAnkle], [LM.lHeel, LM.rHeel], [LM.lFoot, LM.rFoot]];
  const out: Record<number, number> = {};
  for (const [a, b] of p) { out[a] = b; out[b] = a; }
  return out;
})();

export function fuseViews(views: Views, model: Record<string, Vec3>): Fused {
  const lat = views.front ?? views.back;
  const latName: Fused["from"]["lateral"] = views.front ? "front" : views.back ? "back" : "model";
  const neutral: Vec3[] = Array.from({ length: 33 }, () => [0, 0, 0] as Vec3);
  for (const [name, i] of Object.entries(JOINT_LM)) neutral[i] = model[name];
  const mAnkle = mid(model["ankle-left"], model["ankle-right"]);
  const mH = mid(model["shoulder-left"], model["shoulder-right"])[1] - mAnkle[1];
  const n0 = (i: number): Vec3 => sub(neutral[i], mAnkle);

  let tilt = 0;
  /** One photo's in-plane coordinates (u = sideways or forward, y = up) from the ankles, scaled to the model. */
  const plane = (pts: Vec3[], kind: "lateral" | "side"): [number, number][] => {
    const ankle = mid(pts[LM.lAnkle], pts[LM.rAnkle]);
    const flip = kind === "lateral"
      ? (pts[LM.lShoulder][0] >= pts[LM.rShoulder][0] ? 1 : -1) // a back photo mirrors left and right
      : (pts[LM.nose][0] >= mid(pts[LM.lEar], pts[LM.rEar])[0] ? 1 : -1); // facing +x or −x
    const out = pts.map((p) => [(p[0] - ankle[0]) * flip, p[1] - ankle[1]] as [number, number]);
    const near = (pts[LM.lHeel] && pts[LM.lFoot]) ? "l" : "r";
    if (!isLevelled(pts)) tilt = Math.max(tilt, kind === "lateral" ? levelPlane(out, out[LM.rHeel], out[LM.lHeel], MAX_CAMERA_TILT.front) : levelPlane(out, near === "l" ? out[LM.lHeel] : out[LM.rHeel], near === "l" ? out[LM.lFoot] : out[LM.rFoot], MAX_CAMERA_TILT.side));
    const h = (out[LM.lShoulder][1] + out[LM.rShoulder][1]) / 2 || 1;
    return out.map(([u, y]) => [(u * mH) / h, (y * mH) / h]);
  };
  const L = lat ? plane(lat, "lateral") : null;
  const S = views.side ? plane(views.side, "side") : null;

  const points: Vec3[] = neutral.map((_, i) => {
    const n = n0(i);
    const x = L ? L[i][0] : n[0];
    // From the side, left and right overlap and are easily swapped: use the pair's mean forward position,
    // plus the model's own front/back offset between the two.
    const pair = PAIRS[i];
    const z = S ? (pair != null ? (S[i][0] + S[pair][0]) / 2 + (n[2] - (n0(pair)[2] + n[2]) / 2) : S[i][0]) : n[2];
    // Height: from the front/back photo, which sees both legs clearly; side photos skew the far leg's height,
    // so from the side use the pair's average.
    const y = L ? L[i][1] : S ? (pair != null ? (S[i][1] + S[pair][1]) / 2 : S[i][1]) : n[1];
    return [x, y, z] as Vec3;
  });
  return { points, from: { lateral: latName, depth: S ? "side" : "model" }, tilt: Math.round(tilt * 10) / 10 };
}

const apply = (R: number[][], v: Vec3): Vec3 => [dot(R[0] as Vec3, v), dot(R[1] as Vec3, v), dot(R[2] as Vec3, v)];

const UP: Vec3 = [0, 1, 0];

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
 * One rigid move + uniform scale per body segment that carries the anatomy model onto your joints:
 * x' = to + k·R·(x − from), as a column-major 4×4 (three.js Matrix4.fromArray order).
 * Trunk, pelvis and legs follow your joints. Each shoulder girdle turns on its collarbone joint to reach your shoulder.
 * Neck and head pivot on the seventh neck vertebra so they stay attached;
 * feet hang flat from the ankles; arms hang relaxed from your shoulder points (arm position in a photo says nothing
 * about posture and is the least reliable part).
 */
export function segmentTransforms(model: Record<string, Vec3>, measured: Vec3[]): Record<string, number[]> {
  const P = (name: string) => measured[JOINT_LM[name]];
  const M = (name: string) => model[name];
  const midM = (a: string, b: string) => mid(M(a), M(b));
  const midP = (a: string, b: string) => mid(P(a), P(b));
  const F = bodyFrame(measured);
  const asLandmarks: Vec3[] = Array.from({ length: 33 }, () => [0, 0, 0] as Vec3);
  for (const [name, i] of Object.entries(JOINT_LM)) asLandmarks[i] = model[name];
  const G = bodyFrame(asLandmarks);
  const trunkK = len(sub(midP("shoulder-left", "shoulder-right"), midP("hip-left", "hip-right"))) / len(sub(midM("shoulder-left", "shoulder-right"), midM("hip-left", "hip-right")));

  const rot = (mFrame: [Vec3, Vec3, Vec3], pFrame: [Vec3, Vec3, Vec3]) =>
    [0, 1, 2].map((i) => [0, 1, 2].map((j) => pFrame[0][i] * mFrame[0][j] + pFrame[1][i] * mFrame[1][j] + pFrame[2][i] * mFrame[2][j]));
  const pack = (R: number[][], from: Vec3, to: Vec3, k: number) => {
    const t = sub(to, mul(apply(R, from), k));
    return [R[0][0] * k, R[1][0] * k, R[2][0] * k, 0, R[0][1] * k, R[1][1] * k, R[2][1] * k, 0, R[0][2] * k, R[1][2] * k, R[2][2] * k, 0, t[0], t[1], t[2], 1];
  };
  const make = (from: Vec3, to: Vec3, mFrame: [Vec3, Vec3, Vec3], pFrame: [Vec3, Vec3, Vec3], k: number) => pack(rot(mFrame, pFrame), from, to, k);
  const limb = (a: string, b: string, secM: Vec3, secP: Vec3) =>
    make(M(a), P(a), frameOf(sub(M(b), M(a)), secM), frameOf(sub(P(b), P(a)), secP), len(sub(P(b), P(a))) / len(sub(M(b), M(a))));

  const out: Record<string, number[]> = {};
  const hipM = midM("hip-left", "hip-right"), hipP = midP("hip-left", "hip-right");
  const trunkR = rot(frameOf(sub(midM("shoulder-left", "shoulder-right"), hipM), G.right), frameOf(sub(midP("shoulder-left", "shoulder-right"), hipP), F.right));
  out.trunk = pack(trunkR, hipM, hipP, trunkK);
  out.pelvis = make(hipM, hipP, frameOf(sub(M("hip-left"), M("hip-right")), G.up), frameOf(sub(P("hip-left"), P("hip-right")), F.up), trunkK);

  // Neck + head: pinned at C7 where the trunk put it, turned so C7→ears matches yours.
  const c7M = M("c7");
  const c7P = transformPoint(out.trunk, c7M);
  const earM = midM("ear-left", "ear-right"), earP = midP("ear-left", "ear-right");
  out.neck = make(c7M, c7P, frameOf(sub(earM, c7M), sub(M("ear-left"), M("ear-right"))), frameOf(sub(earP, c7P), sub(P("ear-left"), P("ear-right"))), trunkK);
  out.head = out.neck;

  const flat = (v: Vec3): Vec3 => { const f: Vec3 = [v[0], 0, v[2]]; return len(f) > 1e-6 ? norm(f) : [0, 0, 1]; };
  for (const s of ["left", "right"] as Side[]) {
    const footP = flat(sub(P(`toe-${s}`), P(`heel-${s}`)));
    const footM = flat(sub(M(`toe-${s}`), M(`heel-${s}`)));
    out[`thigh-${s}`] = limb(`hip-${s}`, `knee-${s}`, footM, footP);
    out[`shank-${s}`] = limb(`knee-${s}`, `ankle-${s}`, footM, footP);
    const shankK = len(sub(P(`ankle-${s}`), P(`knee-${s}`))) / len(sub(M(`ankle-${s}`), M(`knee-${s}`)));
    out[`foot-${s}`] = make(M(`ankle-${s}`), P(`ankle-${s}`), frameOf(footM, UP), frameOf(footP, UP), shankK);
    out[`toes-${s}`] = out[`foot-${s}`];
    // Shoulder girdle (collarbone, shoulder blade, rotator cuff, pec minor): turns about the sternoclavicular joint
    // so the model's shoulder points where yours is. That's what shows a dropped or rounded shoulder.
    const scP = transformPoint(out.trunk, M(`sc-${s}`));
    const dm = apply(trunkR, sub(M(`shoulder-${s}`), M(`sc-${s}`)));
    const dp = sub(P(`shoulder-${s}`), scP);
    const gk = Math.min(1.25, Math.max(0.8, len(dp) / (len(dm) * trunkK || 1))) * trunkK;
    out[`girdle-${s}`] = pack(mulR(rotBetween(dm, dp), trunkR), M(`sc-${s}`), scP, gk);
    const arm = pack(trunkR, M(`shoulder-${s}`), P(`shoulder-${s}`), trunkK);
    out[`upperArm-${s}`] = arm;
    out[`forearm-${s}`] = arm;
    out[`pelvis-${s}`] = out.pelvis;
  }
  return out;
}

const mulR = (A: number[][], B: number[][]) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j]));

/** Shortest rotation taking direction a onto direction b (3×3, rows). */
function rotBetween(a: Vec3, b: Vec3): number[][] {
  const u = norm(a), v = norm(b);
  const c = dot(u, v), ax = cross(u, v), sn = len(ax);
  if (sn < 1e-9) return c > 0 ? [[1, 0, 0], [0, 1, 0], [0, 0, 1]] : rotAxis(norm(cross(u, Math.abs(u[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), 180);
  return rotAxis(mul(ax, 1 / sn), (Math.atan2(sn, c) * 180) / Math.PI);
}

/** Rotation about a unit axis by deg degrees (right-hand rule), 3×3 rows. */
export function rotAxis(k: Vec3, deg: number): number[][] {
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), t = 1 - c;
  const [x, y, z] = k;
  return [
    [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
    [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
  ];
}

/** Column-major 4×4 for a rotation of deg about `axis` through `point`. */
export function rotateAbout(axis: Vec3, deg: number, point: Vec3): number[] {
  const R = rotAxis(norm(axis), deg);
  const t = sub(point, apply(R, point));
  return [R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, t[0], t[1], t[2], 1];
}

/** a·b for column-major 4×4s. */
export function mat4Mul(a: number[], b: number[]): number[] {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let v = 0;
    for (let k = 0; k < 4; k++) v += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = v;
  }
  return o;
}

export const translate = (t: Vec3): number[] => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, t[0], t[1], t[2], 1];

/** The segment a part moves with: the build file's, except the shoulder girdle, which turns on its own. */
export function segmentFor(id: string, seg: string): string {
  const [g, side] = id.split("-");
  return side && ["clavicle", "scapula", "rotatorCuff", "pecMinor"].includes(g) ? `girdle-${side}` : seg;
}

/**
 * Soft tissue that spans two segments bends between them instead of breaking at the seam: each vertex mixes two
 * segment moves by its position. Lower back (spine, abs, obliques, erectors, QL, lats) mixes pelvis → trunk between
 * the hip joints and the first lumbar vertebra; upper traps, levator scapulae and splenius mix neck → trunk/girdle
 * around C7; the chest mixes trunk → girdle from the breastbone out. Returns null for parts that move as one piece.
 * The weight is the share of segment `b`.
 */
export function skinWeights(id: string, seg: string, pos: ArrayLike<number>, joints: Record<string, Vec3>): { a: string; b: string; w: Float32Array } | null {
  const [g, side] = id.split("-");
  const n = pos.length / 3;
  const w = new Float32Array(n);
  const ramp = (v: number, lo: number, hi: number) => Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  const hipY = (joints["hip-left"][1] + joints["hip-right"][1]) / 2;
  const l1 = joints.l1[1], c7 = joints.c7[1];
  if (["spine", "abs", "oblique", "erector", "ql", "lat"].includes(g)) {
    for (let i = 0; i < n; i++) w[i] = ramp(pos[i * 3 + 1], hipY + 0.02, l1 + 0.02);
    return { a: g === "ql" && side ? `pelvis-${side}` : "pelvis", b: "trunk", w };
  }
  if (["upperTrap", "levatorScap", "splenius"].includes(g) && side) {
    for (let i = 0; i < n; i++) w[i] = ramp(pos[i * 3 + 1], c7 + 0.06, c7 - 0.03);
    return { a: "neck", b: g === "splenius" ? "trunk" : `girdle-${side}`, w };
  }
  if (!side) return null;
  const ankleY = joints[`ankle-${side}`][1], kneeY = joints[`knee-${side}`][1], hipJ = joints[`hip-${side}`][1];
  // Lower-leg muscles end in tendons that run into the foot: they bend at the ankle.
  if (["calf", "achilles", "tibAnt", "tibPost", "peroneal", "toeFlexors", "toeExtensors"].includes(g)) {
    for (let i = 0; i < n; i++) w[i] = ramp(pos[i * 3 + 1], ankleY + 0.035, ankleY - 0.015);
    return { a: `shank-${side}`, b: `foot-${side}`, w };
  }
  // The kneecap rides in the thigh bone's groove but is tied to the shin by its ligament: it follows the shin most of the way.
  if (g === "patella") { w.fill(0.7); return { a: seg, b: `shank-${side}`, w }; }
  // Thigh muscles that cross the knee bend there.
  if (["hamstring", "sartorius", "itBand", "quad"].includes(g) && seg.startsWith("thigh")) {
    for (let i = 0; i < n; i++) w[i] = ramp(pos[i * 3 + 1], kneeY + 0.02, kneeY - 0.05);
    return { a: seg, b: `shank-${side}`, w };
  }
  // Hip muscles run from the pelvis onto the thigh bone.
  if (["gluteMax", "gluteMed", "gluteMin", "deepRotators", "hipFlexor"].includes(g) || (g === "itBand" && seg.startsWith("pelvis"))) {
    for (let i = 0; i < n; i++) w[i] = ramp(pos[i * 3 + 1], hipJ + 0.03, hipJ - 0.07);
    return { a: seg, b: `thigh-${side}`, w };
  }
  if (g === "pec" && side) {
    for (let i = 0; i < n; i++) w[i] = ramp(Math.abs(pos[i * 3]), 0.05, 0.14);
    return { a: seg, b: `girdle-${side}`, w };
  }
  return null;
}

/**
 * Per-vertex tint that pales a limb muscle toward its two ends, where the red belly becomes tendon.
 * Returns one number per vertex: 0 in the belly, 1 at the very end. Null for parts where that doesn't apply
 * (bones, trunk and hip muscles, the foot's small muscles).
 */
export function tendonEnds(id: string, pos: ArrayLike<number>): Float32Array | null {
  const g = id.split("-")[0];
  if (!["quad", "hamstring", "calf", "tibAnt", "tibPost", "peroneal", "toeFlexors", "toeExtensors", "biceps", "triceps", "brachialis", "forearm", "sartorius", "adductor"].includes(g)) return null;
  const n = pos.length / 3;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { const y = pos[i * 3 + 1]; if (y < lo) lo = y; if (y > hi) hi = y; }
  const out = new Float32Array(n);
  // Lower-leg and forearm muscles have long tendons at the far end; thigh and upper-arm muscles short ones at both.
  const far = ["calf", "tibAnt", "tibPost", "peroneal", "toeFlexors", "toeExtensors", "forearm"].includes(g) ? 0.42 : 0.14;
  const near = 0.08;
  for (let i = 0; i < n; i++) {
    const t = (pos[i * 3 + 1] - lo) / ((hi - lo) || 1); // 0 = far (lower) end
    const a = t < far ? 1 - t / far : t > 1 - near ? (t - (1 - near)) / near : 0;
    out[i] = a * a * (3 - 2 * a);
  }
  return out;
}

/** Multiplies a point by a column-major 4×4 (for tests and pickers). */
export function transformPoint(m: number[], p: Vec3): Vec3 {
  return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
}
