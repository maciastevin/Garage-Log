/**
 * Walking simulation for the 3D body view (app feature, not from the program).
 *
 * The figure walks in place (like a treadmill) from your measured standing posture, so whatever your checks found
 * standing (head forward, a low shoulder, a shifted trunk) is carried through every step. On top of that, the
 * findings add the gait changes they're commonly linked with: a weak glute med lets the opposite hip drop when
 * that leg is on the ground (Trendelenburg), a knee that drifts in collapses further in under load, locked-back
 * knees snap back at midstance, and so on. Rules and sizes: docs/barseagle-rules.md, "Walking view".
 *
 * Normal joint angles follow typical adult walking curves (sagittal plane, after Perry and Winter), simplified to
 * a few keyframes. Phase 0 = that foot's heel strike; stance runs 0–62 %, swing 62–100 %.
 */
import { LM, bodyFrame, mat4Mul, rotateAbout, transformPoint, translate, type FindingInput, type MuscleNote, type Side, type Vec3 } from "./anatomy";

type Key = [number, number];
/** Degrees by % of the cycle. */
export const CURVES = {
  // Thigh angle from vertical (hip flexion minus the pelvis's usual ~7° forward tilt in walking).
  hipFlex: [[0, 21], [12, 19], [30, 2], [50, -17], [58, -11], [68, 12], [78, 23], [88, 25], [100, 21]] as Key[],
  kneeFlex: [[0, 4], [14, 18], [30, 8], [44, 6], [56, 32], [70, 63], [86, 28], [96, 4], [100, 4]] as Key[],
  ankleDorsi: [[0, 0], [8, -6], [18, 3], [45, 10], [55, 4], [63, -14], [70, -1], [78, 4], [90, 2], [100, 0]] as Key[],
};
/** Normal pelvic drop on the swing side, peak in single support (deg). */
export const NORMAL_DROP = 4;
const YAW = 4, TRUNK_YAW = 3, ARM_SWING = 16;
/** Sideways travel of the pelvis toward the standing leg (m). */
export const WEIGHT_SHIFT = 0.02;
/** Share of the trunk's tilt and turn the neck takes back out, so the eyes stay level and forward. */
export const HEAD_STEADY = 0.8;

/**
 * When each muscle group works in a normal step, as % of that leg's cycle (0 = its heel strike), from typical
 * walking EMG (after Perry). [start, end] windows; a window may wrap past 100.
 */
export const ACTIVITY: Record<string, [number, number][]> = {
  tibAnt: [[56, 112]], toeExtensors: [[56, 112]], footDorsal: [[56, 100]],
  quad: [[90, 118]], hamstring: [[78, 108]], gluteMax: [[95, 125]], gluteMed: [[96, 140]], gluteMin: [[96, 140]],
  itBand: [[20, 45]], adductor: [[46, 70]], hipFlexor: [[50, 72]], sartorius: [[55, 70]],
  calf: [[8, 50]], achilles: [[20, 54]], tibPost: [[5, 50]], peroneal: [[15, 50]], toeFlexors: [[25, 54]], footIntrinsic: [[20, 58]],
  erector: [[94, 110], [44, 60]], ql: [[60, 100]],
};

/**
 * How hard each muscle is working at time t (0–1): ids as in the model ("calf-left"). Rises and falls smoothly
 * inside each window. A muscle your checks flag as weak works at 60 %, which is the point of the flag.
 */
export function muscleActivity(t: number, weak: Record<string, MuscleNote> = {}): Record<string, number> {
  const ph: Record<Side, number> = { right: (t * 100) % 100, left: (t * 100 + 50) % 100 };
  const out: Record<string, number> = {};
  for (const [g, wins] of Object.entries(ACTIVITY)) for (const s of ["left", "right"] as Side[]) {
    let a = 0;
    for (const [from, to] of wins) for (const x of [ph[s], ph[s] + 100]) {
      if (x > from && x < to) a = Math.max(a, Math.min(1, Math.sin((Math.PI * (x - from)) / (to - from)) * 1.6));
    }
    const id = `${g}-${s}`;
    if (a > 0) out[id] = weak[id]?.state === "weak" ? a * 0.6 : a;
  }
  return out;
}

/** Periodic Catmull-Rom through the keyframes (x in %, wraps at 100). */
export function curve(keys: Key[], pct: number): number {
  const t = ((pct % 100) + 100) % 100;
  const k = keys.slice(0, -1); // last repeats the first
  const n = k.length;
  let i = n - 1;
  for (let j = 0; j < n; j++) if (k[j][0] <= t) i = j;
  const at = (j: number) => k[((j % n) + n) % n];
  const x0 = at(i)[0], x1 = i + 1 < n ? at(i + 1)[0] : 100;
  const u = (t - x0) / (x1 - x0 || 1);
  const p0 = at(i - 1)[1], p1 = at(i)[1], p2 = at(i + 1)[1], p3 = at(i + 2)[1];
  return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
}

/** Smooth 0→1→0 bump over [a, b] (% of cycle). */
export function bump(pct: number, a: number, b: number): number {
  const t = ((pct % 100) + 100) % 100;
  if (t <= a || t >= b) return 0;
  return Math.sin((Math.PI * (t - a)) / (b - a)) ** 2;
}

export type DeviationKind = "hipDrop" | "valgus" | "varus" | "kneeLock" | "swayWalk" | "armSwing" | "pronate" | "supinate" | "toeOut" | "toeIn";
export interface Deviation {
  kind: DeviationKind;
  /** The leg (or arm) whose phase drives it. */
  side: Side | "both";
  /** Extra degrees at the peak (armSwing: share of normal swing kept, 0–1). */
  deg: number;
  /** % of that side's cycle when it shows. */
  window: [number, number];
  text: string;
}

const other = (s: Side): Side => (s === "left" ? "right" : "left");
const sideIn = (t: string): Side | null => (/\bleft\b/i.test(t) ? "left" : /\bright\b/i.test(t) ? "right" : null);

/**
 * The walking changes your findings point to. Sizes: mild ×1, notable ×1.75. `muscles` is muscleStates(findings),
 * so the walk shows the same weak glute med the muscle list names.
 */
export function gaitDeviations(findings: FindingInput[], muscles: Record<string, MuscleNote>): Deviation[] {
  const out: Deviation[] = [];
  const sev = (k: string) => findings.find((f) => f.key === k && f.severity !== "ok");
  const size = (f?: FindingInput) => (f?.severity === "notable" ? 1.75 : 1);
  for (const s of ["left", "right"] as Side[]) {
    if (muscles[`gluteMed-${s}`]?.state === "weak") {
      const src = findings.find((f) => f.severity !== "ok" && ["hipTilt", "lateralShift", "kneeIn", "archLow", "footOut"].includes(f.key));
      out.push({ kind: "hipDrop", side: s, deg: 4 * size(src), window: [12, 50],
        text: `${cap(s)} foot on the ground: your ${other(s)} hip drops further than usual (weak ${s} glute med), and the trunk leans over the ${s} leg to make up for it.` });
    }
  }
  for (const k of ["kneeIn", "kneeOut"] as const) for (const f of findings.filter((x) => x.key === k && x.severity !== "ok")) {
    const s = sideIn(f.detail) ?? sideIn(f.label);
    if (!s) continue;
    out.push(k === "kneeIn"
      ? { kind: "valgus", side: s, deg: 6 * size(f), window: [4, 50], text: `${cap(s)} foot on the ground: the ${s} knee caves in as it takes your weight.` }
      : { kind: "varus", side: s, deg: 4 * size(f), window: [4, 50], text: `${cap(s)} foot on the ground: the ${s} knee pushes out as it takes your weight.` });
  }
  // Feet: the first thing to meet the ground sets up everything above it.
  for (const f of findings.filter((x) => x.severity !== "ok" && ["archLow", "archHigh", "footOut", "footIn"].includes(x.key))) {
    const s = sideIn(f.detail) ?? sideIn(f.label);
    if (!s) continue;
    if (f.key === "archLow") out.push({ kind: "pronate", side: s, deg: 7 * size(f), window: [4, 56],
      text: `${cap(s)} foot on the ground: the arch drops and the foot rolls in, the shin turns in with it and the knee follows.` });
    else if (f.key === "archHigh") out.push({ kind: "supinate", side: s, deg: 5 * size(f), window: [0, 50],
      text: `${cap(s)} foot lands on its outer edge and stays stiff, so less shock is absorbed and the outer ankle takes the load.` });
    else if (f.key === "footOut") out.push({ kind: "toeOut", side: s, deg: 4 * size(f), window: [38, 64],
      text: `End of the ${s} step: with the foot turned out you roll off the inside of the big toe instead of pushing straight through.` });
    else out.push({ kind: "toeIn", side: s, deg: 3 * size(f), window: [0, 30],
      text: `${cap(s)} foot lands turned in, on its outer edge, and the knee and hip turn in above it.` });
  }
  const lock = sev("kneeHyperextension");
  if (lock) out.push({ kind: "kneeLock", side: "both", deg: 4 * size(lock) + 8, window: [14, 46], text: "Middle of each step: the standing knee snaps back past straight instead of staying soft." });
  const sway = sev("hipsForward");
  if (sway) out.push({ kind: "swayWalk", side: "both", deg: 5 * size(sway), window: [38, 58], text: "End of each step: the hips push forward and the trunk leans back, so the back leg doesn't extend from the glute." });
  const round = sev("roundedShoulders");
  if (round) out.push({ kind: "armSwing", side: "both", deg: round.severity === "notable" ? 0.45 : 0.7, window: [0, 100], text: "Arms swing less: rounded shoulders and a stiff upper back cut the swing short." });
  return out;
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Joint angles at one moment (deg). Side keys are the person's left and right. */
export interface GaitPose {
  hipFlex: Record<Side, number>; hipAdd: Record<Side, number>;
  kneeFlex: Record<Side, number>; kneeIn: Record<Side, number>; ankleDorsi: Record<Side, number>;
  /** Pelvis: drop of the left side (+) or right side (−); yaw: left side forward (+). */
  pelvisDrop: number; pelvisYaw: number;
  /** Trunk on the pelvis: lean toward the left (+); yaw left shoulder forward (+); lean back (+). */
  trunkLean: number; trunkYaw: number; trunkBack: number;
  armFlex: Record<Side, number>; elbowFlex: Record<Side, number>;
  /** Foot rolling in (+, arch dropping) or out (−), about the foot's long axis. */
  footRoll: Record<Side, number>;
  /** Pelvis shift toward the standing leg, metres (+ = toward the person's left). */
  shift: number;
  /** Each leg's % of its cycle. */
  phase: Record<Side, number>;
}

/** Pose at time t (0–1 of a cycle, right heel strike at 0). `amp` scales the deviations (1 = as measured). */
export function gaitPose(t: number, devs: Deviation[], amp = 1): GaitPose {
  const ph: Record<Side, number> = { right: (t * 100) % 100, left: (t * 100 + 50) % 100 };
  const p: GaitPose = {
    hipFlex: { left: 0, right: 0 }, hipAdd: { left: 0, right: 0 }, kneeFlex: { left: 0, right: 0 }, kneeIn: { left: 0, right: 0 },
    ankleDorsi: { left: 0, right: 0 }, pelvisDrop: 0, pelvisYaw: 0, trunkLean: 0, trunkYaw: 0, trunkBack: 0,
    armFlex: { left: 0, right: 0 }, elbowFlex: { left: 0, right: 0 }, footRoll: { left: 0, right: 0 }, shift: 0, phase: ph,
  };
  let swing = 1;
  for (const d of devs) if (d.kind === "armSwing") swing = Math.min(swing, 1 - (1 - d.deg) * amp);
  swing = Math.max(0.15, swing);
  for (const s of ["left", "right"] as Side[]) {
    const x = ph[s];
    p.hipFlex[s] = curve(CURVES.hipFlex, x);
    p.kneeFlex[s] = curve(CURVES.kneeFlex, x);
    p.ankleDorsi[s] = curve(CURVES.ankleDorsi, x);
    // Arms swing opposite their leg: the left arm comes forward with the right leg.
    p.armFlex[s] = -4 - ARM_SWING * swing * Math.cos((2 * Math.PI * x) / 100); // swings further back than forward
    p.elbowFlex[s] = 14 + 8 * swing * Math.max(0, -Math.cos((2 * Math.PI * x) / 100));
    // In single support on side s, the other side of the pelvis drops a little.
    const drop = NORMAL_DROP * bump(x, 12, 50);
    p.pelvisDrop += s === "right" ? drop : -drop;
    p.hipAdd[s] += drop * 0.8;
    p.hipAdd[other(s)] -= drop * 0.5;
  }
  // The body's weight moves over whichever foot is on the ground: about 2 cm each way.
  p.shift = WEIGHT_SHIFT * (bump(ph.left, 0, 62) - bump(ph.right, 0, 62));
  // Pelvis turns forward on the side of the leading leg; trunk and shoulders counter-rotate.
  p.pelvisYaw = YAW * Math.cos((2 * Math.PI * ph.left) / 100);
  p.trunkYaw = -TRUNK_YAW * Math.cos((2 * Math.PI * ph.left) / 100) - p.pelvisYaw;

  for (const d of devs) {
    const sides: Side[] = d.side === "both" ? ["left", "right"] : [d.side];
    for (const s of sides) {
      const b = bump(ph[s], d.window[0], d.window[1]) * amp;
      if (!b) continue;
      if (d.kind === "hipDrop") {
        const extra = d.deg * b;
        p.pelvisDrop += s === "right" ? extra : -extra;
        p.hipAdd[s] += extra;
        p.trunkLean += (s === "left" ? 1 : -1) * extra * 0.7; // lean over the stance leg
      } else if (d.kind === "valgus") { p.kneeIn[s] += d.deg * b; p.hipAdd[s] += d.deg * 0.5 * b; }
      else if (d.kind === "varus") { p.kneeIn[s] -= d.deg * b; p.hipAdd[s] -= d.deg * 0.3 * b; }
      else if (d.kind === "kneeLock") p.kneeFlex[s] -= d.deg * b;
      else if (d.kind === "swayWalk") { p.hipFlex[s] += d.deg * 0.6 * b; p.trunkBack += d.deg * 0.5 * b; }
      else if (d.kind === "pronate") { p.footRoll[s] += d.deg * b; p.kneeIn[s] += d.deg * 0.45 * b; p.hipAdd[s] += d.deg * 0.2 * b; }
      else if (d.kind === "supinate") p.footRoll[s] -= d.deg * b;
      else if (d.kind === "toeOut") p.footRoll[s] += d.deg * b;
      else if (d.kind === "toeIn") p.footRoll[s] -= d.deg * b;
    }
  }
  return p;
}

/** Which deviations show at time t, for the caption. */
export function activeDeviations(t: number, devs: Deviation[]): Deviation[] {
  const ph: Record<Side, number> = { right: (t * 100) % 100, left: (t * 100 + 50) % 100 };
  return devs.filter((d) => d.kind === "armSwing" || (d.side === "both" ? (["left", "right"] as Side[]).some((s) => bump(ph[s], d.window[0], d.window[1]) > 0.3) : bump(ph[d.side], d.window[0], d.window[1]) > 0.3));
}

/**
 * Moves the standing segment matrices (segmentTransforms) into a walking pose. Rotations turn about your own
 * standing joints, children before parents, then the whole figure is lifted so the lowest heel or toe is on the floor.
 */
export function walkTransforms(standing: Record<string, number[]>, model: Record<string, Vec3>, measured: Vec3[], pose: GaitPose): Record<string, number[]> {
  const F = bodyFrame(measured);
  const flat = (v: Vec3): Vec3 => { const l = Math.hypot(v[0], v[2]) || 1; return [v[0] / l, 0, v[2] / l]; };
  const L = flat(F.right); // toward the person's left
  const FW = flat(F.fwd);
  const crs = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const flexAxis = crs([0, -1, 0], FW); // turns "down" toward "forward" (and "up" toward "back")
  const yawAxis = crs(L, FW); // turns the left side forward
  const out_ = (s: Side): Vec3 => (s === "left" ? L : [-L[0], 0, -L[2]]);
  const at = (seg: string, joint: string) => transformPoint(standing[seg], model[joint]);
  const hipC = measured[LM.lHip].map((v, i) => (v + measured[LM.rHip][i]) / 2) as Vec3;
  const lumbar = at("trunk", "l1");

  // Pelvis (root): drop about the forward axis, yaw about up.
  const root = mat4Mul(translate([L[0] * pose.shift, 0, L[2] * pose.shift]), mat4Mul(rotateAbout(yawAxis, pose.pelvisYaw, hipC), rotateAbout(FW, -pose.pelvisDrop, hipC)));
  const trunk = mat4Mul(root, mat4Mul(rotateAbout(yawAxis, pose.trunkYaw, lumbar), mat4Mul(rotateAbout(FW, -pose.trunkLean, lumbar), rotateAbout(flexAxis, pose.trunkBack, lumbar))));
  const out: Record<string, number[]> = {};
  const apply = (m: number[], seg: string) => mat4Mul(m, standing[seg]);
  out.pelvis = apply(root, "pelvis");
  out.trunk = apply(trunk, "trunk");
  // The neck takes most of the trunk's tilt and turn back out: the head stays level, eyes forward.
  const c7 = at("trunk", "c7");
  const head = mat4Mul(trunk, mat4Mul(rotateAbout(yawAxis, -HEAD_STEADY * (pose.pelvisYaw + pose.trunkYaw), c7), mat4Mul(rotateAbout(FW, HEAD_STEADY * (pose.pelvisDrop + pose.trunkLean), c7), rotateAbout(flexAxis, -HEAD_STEADY * pose.trunkBack, c7))));
  for (const seg of ["neck", "head"]) out[seg] = apply(head, seg);
  const leg = (s: Side, extraHip: number) => {
    const hip = measured[s === "left" ? LM.lHip : LM.rHip], knee = measured[s === "left" ? LM.lKnee : LM.rKnee], ankle = measured[s === "left" ? LM.lAnkle : LM.rAnkle];
    const abd = crs([0, -1, 0], out_(s)); // turns "down" toward that side's outside
    const H = mat4Mul(rotateAbout(flexAxis, pose.hipFlex[s] + extraHip, hip), rotateAbout(abd, -pose.hipAdd[s], hip));
    const K = mat4Mul(rotateAbout(flexAxis, -(pose.kneeFlex[s] + extraHip * 1.4), knee), rotateAbout(abd, pose.kneeIn[s] * 0.6, knee));
    // The model's foot is slightly pointed (toe below heel); walking starts from a flat foot.
    const pitch = (Math.atan2(model[`heel-${s}`][1] - model[`toe-${s}`][1], Math.hypot(model[`toe-${s}`][0] - model[`heel-${s}`][0], model[`toe-${s}`][2] - model[`heel-${s}`][2])) * 180) / Math.PI;
    const A = mat4Mul(rotateAbout(flexAxis, pose.ankleDorsi[s] + pitch + extraHip * 0.4, ankle), footRollMatrix(standing, model, s, pose.footRoll[s]));
    const thigh = mat4Mul(root, H), shank = mat4Mul(thigh, K);
    const chain = mat4Mul(shank, A);
    // Toes bend at the ball of the foot so they stay on the floor while the heel lifts at push-off.
    const foot = apply(chain, `foot-${s}`);
    const h = transformPoint(foot, model[`heel-${s}`]), m = transformPoint(foot, model[`mtp-${s}`]);
    const lift = (Math.atan2(h[1] - m[1], Math.hypot(h[0] - m[0], h[2] - m[2])) * 180) / Math.PI - (Math.atan2(model[`heel-${s}`][1] - model[`mtp-${s}`][1], Math.hypot(model[`heel-${s}`][0] - model[`mtp-${s}`][0], model[`heel-${s}`][2] - model[`mtp-${s}`][2])) * 180) / Math.PI + pitch;
    const x = pose.phase[s];
    const pushOff = x >= 30 && x <= 62 ? 1 : x > 62 && x < 72 ? (72 - x) / 10 : 0;
    const toeBend = Math.max(0, Math.min(60, lift)) * pushOff;
    const toes = apply(mat4Mul(chain, rotateAbout(flexAxis, toeBend, at(`foot-${s}`, `mtp-${s}`))), `toes-${s}`);
    return { thigh: apply(thigh, `thigh-${s}`), shank: apply(shank, `shank-${s}`), foot, toes };
  };
  type Leg = ReturnType<typeof leg>;
  const lowLeg = (l: Leg, s: Side) => Math.min(transformPoint(l.foot, model[`heel-${s}`])[1], transformPoint(l.foot, model[`mtp-${s}`])[1], transformPoint(l.toes, model[`toe-${s}`])[1]);
  const legs = { left: leg("left", 0), right: leg("right", 0) };
  // Toe clearance: our simplified curves leave the swing toe brushing the floor, so the swing hip and knee bend a
  // little more (search, up to 18°) until the toe is ~2 cm above the standing foot mid-swing.
  for (const s of ["left", "right"] as Side[]) {
    const need = 0.02 * bump(pose.phase[s], 58, 100);
    if (need <= 0) continue;
    const floorY = lowLeg(legs[other(s)], other(s));
    if (lowLeg(legs[s], s) - floorY >= need) continue;
    let lo = 0, hi = 18;
    for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (lowLeg(leg(s, m), s) - floorY >= need) hi = m; else lo = m; }
    legs[s] = leg(s, hi);
  }
  for (const s of ["left", "right"] as Side[]) {
    out[`pelvis-${s}`] = apply(root, `pelvis-${s}`);
    out[`girdle-${s}`] = apply(trunk, `girdle-${s}`);
    out[`thigh-${s}`] = legs[s].thigh;
    out[`shank-${s}`] = legs[s].shank;
    out[`foot-${s}`] = legs[s].foot;
    out[`toes-${s}`] = legs[s].toes;
    const sh = measured[s === "left" ? LM.lShoulder : LM.rShoulder];
    const elbow = at(`upperArm-${s}`, `elbow-${s}`);
    const arm = mat4Mul(trunk, rotateAbout(flexAxis, pose.armFlex[s], sh));
    out[`upperArm-${s}`] = apply(arm, `upperArm-${s}`);
    out[`forearm-${s}`] = apply(mat4Mul(arm, rotateAbout(flexAxis, pose.elbowFlex[s], elbow)), `forearm-${s}`);
  }
  // Keep the lowest heel or toe on the standing floor.
  const lowest = (m: Record<string, number[]>) => Math.min(...(["left", "right"] as Side[]).flatMap((s) => [transformPoint(m[`foot-${s}`], model[`heel-${s}`])[1], transformPoint(m[`foot-${s}`], model[`mtp-${s}`])[1], transformPoint(m[`toes-${s}`] ?? m[`foot-${s}`], model[`toe-${s}`])[1]]));
  const lift = lowest(standing) - lowest(out);
  const T = translate([0, lift, 0]);
  for (const k of Object.keys(out)) out[k] = mat4Mul(T, out[k]);
  return out;
}

/**
 * Rolls a standing foot about its own long axis (heel → toe), pivoting at the heel on the floor.
 * + = rolls in (the arch drops, the inner edge goes down), − = rolls out.
 */
export function footRollMatrix(standing: Record<string, number[]>, model: Record<string, Vec3>, s: Side, deg: number): number[] {
  if (!deg) return translate([0, 0, 0]);
  const heel = transformPoint(standing[`foot-${s}`], model[`heel-${s}`]), toe = transformPoint(standing[`foot-${s}`], model[`toe-${s}`]);
  const axis: Vec3 = [toe[0] - heel[0], 0, toe[2] - heel[2]];
  // About a forward axis, a positive turn lifts the person's left side: that's rolling in for the left foot.
  return rotateAbout(axis, s === "left" ? deg : -deg, heel);
}

/** Standing roll shown for an arch finding (deg): the feet check rates the arch, it doesn't measure an angle. */
export const ARCH_ROLL = { mild: 5, notable: 9 } as const;

/** The standing figure with each foot rolled in or out as the feet check found. */
export function withFootPosture(standing: Record<string, number[]>, model: Record<string, Vec3>, findings: FindingInput[]): Record<string, number[]> {
  const out = { ...standing };
  for (const f of findings) {
    if ((f.key !== "archLow" && f.key !== "archHigh") || f.severity === "ok") continue;
    const s = sideIn(f.detail) ?? sideIn(f.label);
    if (!s) continue;
    const R = footRollMatrix(standing, model, s, (f.key === "archLow" ? 1 : -1) * ARCH_ROLL[f.severity]);
    out[`foot-${s}`] = mat4Mul(R, standing[`foot-${s}`]);
    out[`toes-${s}`] = mat4Mul(R, standing[`toes-${s}`] ?? standing[`foot-${s}`]);
  }
  return out;
}
