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

export function muscleName(id: string): string {
  const [key, side] = id.split("-") as [MuscleKey, Side | undefined];
  const name = MUSCLES[key]?.name ?? id;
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
export interface Frame { right: Vec3; up: Vec3; fwd: Vec3; hip: Vec3; shoulder: Vec3; neck: Vec3; head: Vec3; headR: number; scale: number }

export function bodyFrame(p: Vec3[]): Frame {
  const hip = mid(p[LM.lHip], p[LM.rHip]);
  const shoulder = mid(p[LM.lShoulder], p[LM.rShoulder]);
  const up = norm(sub(shoulder, hip));
  let right = norm(sub(mid(p[LM.lShoulder], p[LM.lHip]), mid(p[LM.rShoulder], p[LM.rHip])));
  right = norm(sub(right, mul(up, dot(right, up)))); // square to up
  let fwd = norm(cross(up, right));
  const ears = mid(p[LM.lEar], p[LM.rEar]);
  if (dot(fwd, sub(p[LM.nose], ears)) < 0) fwd = mul(fwd, -1);
  const scale = len(sub(shoulder, hip)) / 0.5; // ~1 for an average adult torso
  const headR = Math.max(0.075, len(sub(p[LM.lEar], p[LM.rEar])) * 0.62) ;
  const head = add(ears, mul(fwd, headR * 0.15));
  const neck = lerp(shoulder, ears, 0.45);
  return { right, up, fwd, hip, shoulder, neck, head, headR, scale };
}

export type Shape =
  | { type: "capsule"; a: Vec3; b: Vec3; r: number; flat?: number } // flat: squash across the body's fwd axis (0–1)
  | { type: "ellipsoid"; c: Vec3; r: Vec3; axes: [Vec3, Vec3, Vec3] }
  | { type: "ring"; c: Vec3; rx: number; rz: number; axes: [Vec3, Vec3]; tube: number; /** open at the front (ribs), 0–1 of the circle */ gap?: number };

export interface Part { id: string; kind: "bone" | "muscle"; shape: Shape }

/** Builds the skeleton and muscles from the 33 scene points. Pure geometry; the viewer only draws it. */
export function buildAnatomy(p: Vec3[]): { parts: Part[]; frame: Frame } {
  const F = bodyFrame(p);
  const { right, up, fwd, hip, shoulder, neck, head, headR, scale: k } = F;
  const at = (base: Vec3, r = 0, u = 0, f = 0): Vec3 => add(base, add(add(mul(right, r * k), mul(up, u * k)), mul(fwd, f * k)));
  const parts: Part[] = [];
  const bone = (id: string, shape: Shape) => parts.push({ id, kind: "bone", shape });
  const muscle = (id: string, shape: Shape) => parts.push({ id, kind: "muscle", shape });
  const cap = (a: Vec3, b: Vec3, r: number, flat?: number): Shape => ({ type: "capsule", a, b, r: r * k, flat });

  // --- skeleton ---
  bone("skull", { type: "ellipsoid", c: head, r: [headR * 0.95, headR * 1.12, headR * 1.05], axes: [right, up, fwd] });
  bone("jaw", { type: "ellipsoid", c: add(head, add(mul(up, -headR * 0.75), mul(fwd, headR * 0.45))), r: [headR * 0.6, headR * 0.3, headR * 0.45], axes: [right, up, fwd] });
  // Spine: a gentle S through the back of the trunk, drawn as vertebrae.
  const spinePts = [at(hip, 0, -0.04, -0.07), at(hip, 0, 0.12, -0.04), at(hip, 0, 0.3, -0.07), at(shoulder, 0, -0.08, -0.09), at(shoulder, 0, 0.02, -0.06), lerp(neck, head, 0.35)];
  const sp = (t: number): Vec3 => {
    const n = spinePts.length - 1;
    const i = Math.min(n - 1, Math.floor(t * n));
    return lerp(spinePts[i], spinePts[i + 1], t * n - i);
  };
  for (let i = 0; i < 24; i++) bone(`vertebra-${i}`, cap(sp(i / 24 + 0.004), sp((i + 0.7) / 24), i > 18 ? 0.012 : 0.018));
  // Rib cage: rings from the sternum down.
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const c = at(shoulder, 0, -0.04 - t * 0.24, -0.01 + Math.sin(t * Math.PI) * 0.005);
    const w = (0.11 + Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.6) * 0.05) * k;
    bone(`rib-${i}`, { type: "ring", c, rx: w, rz: w * 0.72, axes: [right, fwd], tube: 0.006 * k, gap: i < 7 ? 0.1 : 0.28 });
  }
  bone("sternum", cap(at(shoulder, 0, -0.04, 0.1), at(shoulder, 0, -0.2, 0.12), 0.012, 0.5));
  const hipW = len(sub(p[LM.lHip], p[LM.rHip])) / 2;
  bone("pelvis", { type: "ring", c: at(hip, 0, 0.04, 0), rx: hipW * 1.25, rz: hipW * 0.85, axes: [right, fwd], tube: 0.022 * k });
  bone("sacrum", cap(at(hip, 0, 0.02, -0.07), at(hip, 0, -0.07, -0.06), 0.025));
  for (const s of ["left", "right"] as Side[]) {
    const L = s === "left";
    const sh = p[L ? LM.lShoulder : LM.rShoulder], el = p[L ? LM.lElbow : LM.rElbow], wr = p[L ? LM.lWrist : LM.rWrist];
    const hp = p[L ? LM.lHip : LM.rHip], kn = p[L ? LM.lKnee : LM.rKnee], an = p[L ? LM.lAnkle : LM.rAnkle];
    const he = p[L ? LM.lHeel : LM.rHeel], ft = p[L ? LM.lFoot : LM.rFoot];
    const sgn = L ? 1 : -1;
    bone(`clavicle-${s}`, cap(at(shoulder, sgn * 0.02, -0.01, 0.04), at(sh, 0, 0.01, 0.02), 0.009));
    bone(`scapula-${s}`, { type: "ellipsoid", c: at(lerp(shoulder, sh, 0.55), 0, -0.07, -0.08), r: [0.055 * k, 0.07 * k, 0.012 * k], axes: [right, up, fwd] });
    bone(`humerus-${s}`, cap(sh, el, 0.017));
    bone(`radius-${s}`, cap(el, wr, 0.011));
    bone(`ulna-${s}`, cap(add(el, mul(fwd, -0.012 * k)), add(wr, mul(fwd, -0.012 * k)), 0.009));
    bone(`femur-${s}`, cap(hp, kn, 0.022));
    bone(`patella-${s}`, { type: "ellipsoid", c: add(kn, mul(fwd, 0.045 * k)), r: [0.022 * k, 0.026 * k, 0.012 * k], axes: [right, up, fwd] });
    bone(`tibia-${s}`, cap(kn, an, 0.017));
    bone(`fibula-${s}`, cap(add(kn, mul(right, sgn * 0.03 * k)), add(an, mul(right, sgn * 0.03 * k)), 0.008));
    bone(`foot-${s}`, cap(he, ft, 0.022, 0.5));

    // --- muscles ---
    const shB = at(sh, 0, 0, -0.02);
    muscle(`upperTrap-${s}`, cap(at(neck, sgn * 0.02, 0, -0.04), at(shB, -sgn * 0.02, 0.02, -0.02), 0.03, 0.4));
    muscle(`scm-${s}`, cap(at(head, sgn * 0.05, -0.06, -0.02), at(shoulder, sgn * 0.02, 0.02, 0.05), 0.013));
    muscle(`pec-${s}`, cap(at(shoulder, sgn * 0.03, -0.1, 0.08), at(sh, -sgn * 0.02, -0.03, 0.05), 0.055, 0.35));
    muscle(`deltoid-${s}`, cap(at(sh, sgn * 0.015, 0.01, 0), lerp(sh, el, 0.38), 0.042));
    muscle(`biceps-${s}`, cap(add(lerp(sh, el, 0.25), mul(fwd, 0.02 * k)), add(lerp(sh, el, 0.9), mul(fwd, 0.02 * k)), 0.026));
    muscle(`triceps-${s}`, cap(add(lerp(sh, el, 0.25), mul(fwd, -0.025 * k)), add(lerp(sh, el, 0.9), mul(fwd, -0.02 * k)), 0.028));
    muscle(`lat-${s}`, cap(at(sh, -sgn * 0.03, -0.07, -0.05), at(hp, -sgn * 0.02, 0.12, -0.06), 0.05, 0.35));
    muscle(`midBack-${s}`, cap(at(shoulder, sgn * 0.02, -0.04, -0.1), at(shoulder, sgn * 0.08, -0.14, -0.1), 0.04, 0.3));
    muscle(`oblique-${s}`, cap(at(shoulder, sgn * 0.12, -0.22, 0.03), at(hp, sgn * 0.02, 0.1, 0.03), 0.04, 0.4));
    muscle(`ql-${s}`, cap(at(hip, sgn * 0.05, 0.22, -0.06), at(hp, -sgn * 0.02, 0.06, -0.05), 0.025));
    muscle(`gluteMax-${s}`, { type: "ellipsoid", c: at(hp, -sgn * 0.02, -0.03, -0.08), r: [0.07 * k, 0.085 * k, 0.05 * k], axes: [right, up, fwd] });
    muscle(`gluteMed-${s}`, { type: "ellipsoid", c: at(hp, sgn * 0.035, 0.07, -0.02), r: [0.035 * k, 0.055 * k, 0.05 * k], axes: [right, up, fwd] });
    muscle(`hipFlexor-${s}`, cap(at(hip, sgn * 0.03, 0.12, 0.0), at(lerp(hp, kn, 0.12), -sgn * 0.02, 0, 0.04), 0.022));
    const thigh = (t: number, f: number, r = 0) => add(add(lerp(hp, kn, t), mul(fwd, f * k)), mul(right, r * k));
    muscle(`quad-${s}`, cap(thigh(0.15, 0.04), thigh(0.88, 0.04), 0.052));
    muscle(`hamstring-${s}`, cap(thigh(0.12, -0.04), thigh(0.9, -0.04), 0.047));
    muscle(`adductor-${s}`, cap(thigh(0.08, 0, -sgn * 0.05), thigh(0.65, 0, -sgn * 0.035), 0.036));
    const shin = (t: number, f: number) => add(lerp(kn, an, t), mul(fwd, f * k));
    muscle(`calf-${s}`, cap(shin(0.1, -0.035), shin(0.62, -0.03), 0.042));
  }
  muscle("deepNeckFlexors", cap(at(neck, 0, -0.03, 0.025), at(neck, 0, 0.05, 0.02), 0.014));
  muscle("abs", cap(at(shoulder, 0, -0.18, 0.1), at(hip, 0, 0.02, 0.09), 0.07, 0.25));
  return { parts, frame: F };
}
