/**
 * Posture check (app rule, not from the program): measures alignment from a photo's body landmarks and maps what
 * stands out to corrective exercises. It's a screening aid, not a diagnosis: camera angle, clothing and how you
 * stand on the day all move these numbers, so trends across checks matter more than one photo.
 *
 * Landmarks follow MediaPipe Pose (33 points). Left/right are the person's own sides.
 * Coordinates are image pixels, y pointing down.
 */
import { CVA_LIMITS, craniovertebralAngle } from "./neck";

export type View = "front" | "back" | "side";
export type Severity = "ok" | "mild" | "notable";
export interface Pt { x: number; y: number; v?: number }

/** The landmarks the check uses, by name. */
export interface Body {
  nose: Pt; lEar: Pt; rEar: Pt;
  lShoulder: Pt; rShoulder: Pt; lHip: Pt; rHip: Pt;
  lKnee: Pt; rKnee: Pt; lAnkle: Pt; rAnkle: Pt;
  /** Heel and toe tip: the floor line, used to correct for a tilted phone. Missing when Claude placed the joints. */
  lHeel?: Pt; rHeel?: Pt; lFoot?: Pt; rFoot?: Pt;
  /** Side photos: the ear's tragus and C7 found on the body outline (engine/neck.ts); missing without an outline. */
  tragus?: Pt; c7?: Pt;
}

const IDX: Record<Exclude<keyof Body, "tragus" | "c7">, number> = {
  nose: 0, lEar: 7, rEar: 8, lShoulder: 11, rShoulder: 12, lHip: 23, rHip: 24, lKnee: 25, rKnee: 26, lAnkle: 27, rAnkle: 28,
  lHeel: 29, rHeel: 30, lFoot: 31, rFoot: 32,
};

/** MediaPipe's 33 normalized landmarks → named pixel points. */
export function bodyFromLandmarks(lm: { x: number; y: number; visibility?: number }[], width: number, height: number): Body | null {
  if (lm.length < 33) return null;
  const out = {} as Body;
  for (const [k, i] of Object.entries(IDX) as [Exclude<keyof Body, "tragus" | "c7">, number][]) {
    out[k] = { x: lm[i].x * width, y: lm[i].y * height, v: lm[i].visibility ?? 1 };
  }
  return out;
}

export type FindingKey =
  | "shoulderTilt" | "hipTilt" | "headTilt" | "lateralShift" | "kneeIn" | "kneeOut"
  | "forwardHead" | "cva" | "roundedShoulders" | "hipsForward" | "kneeHyperextension"
  | "footOut" | "footIn" | "archLow" | "archHigh";

export interface Finding {
  key: FindingKey;
  label: string;
  severity: Severity;
  /** The measured number, with its unit, e.g. "3.4°" or "6% of height". */
  value: string;
  /** Plain sentence: what the line shows. */
  detail: string;
  /**
   * The measurement as a signed number, so photos can be combined (steady reading). Sign: + = the person's left
   * side lower / toward the left (tilts, shift), knee in, foot out; side view = forward. Missing on feet ratings.
   */
  n?: number;
  /** Lines to draw (from, to) and which landmarks they join, in image pixels. */
  lines: { a: Pt; b: Pt }[];
}

export interface PostureResult {
  view: View;
  findings: Finding[];
  /** Reference lines: a plumb line (vertical) and level lines (horizontal), drawn dashed. */
  guides: { a: Pt; b: Pt; kind: "plumb" | "level" }[];
  /** Problems with the photo itself, said plainly. Empty when it's usable. */
  warnings: string[];
  /** Degrees of phone tilt taken out (0 when level or not measurable). */
  cameraTilt: number;
  /** Side view: which of your sides faced the camera, so checks are compared like with like. */
  nearSide?: "left" | "right";
}

/** Thresholds, shared with the rules doc. Degrees unless marked. */
export const LIMITS = {
  shoulderTilt: { mild: 1.5, notable: 3 },
  hipTilt: { mild: 1.5, notable: 3 },
  headTilt: { mild: 2, notable: 4 },
  lateralShift: { mild: 5, notable: 10 }, // % of shoulder width
  knee: { mild: 4, notable: 8 }, // degrees off a straight hip–knee–ankle line (front)
  forwardHead: { mild: 12, notable: 20 }, // shoulder→ear angle from vertical (side), used when there's no outline
  roundedShoulders: { mild: 2.5, notable: 5 }, // shoulder ahead of hip, % of height (side)
  hipsForward: { mild: 1.5, notable: 3 }, // hip ahead of the shoulder–ankle line, % of height (side)
  kneeHyperextension: { mild: 3, notable: 6 }, // knee behind the hip–ankle line, degrees (side)
  footOut: { mild: 18, notable: 28 }, // foot turned out from straight ahead, degrees (front/back). 5–15° is usual.
  footIn: { mild: 3, notable: 10 }, // foot turned in past straight ahead, degrees
} as const;

/** Foot length as a share of the shoulder-to-ankle height (foot ≈ 0.152 × stature; shoulder − ankle ≈ 0.779 × stature). */
export const FOOT_LENGTH_RATIO = 0.152 / 0.779;
/** Foot length ÷ camera distance at the set-up the app asks for (0.26 m foot, 2.5 m away). */
export const TOE_DEPTH_SHARE = 0.105;
/** MediaPipe's toe point is the big toe; the foot's long axis runs heel → second toe, about 6° further out. */
export const BIG_TOE_OFFSET_DEG = 6;

/**
 * Foot turn-out from a front or back photo, degrees (+ = toes out, − = toes in). Looking along the foot, its
 * length is hidden, so the sideways gap between heel and toe is compared with the foot length your height implies.
 */
export function footAngle(heel: Pt, toe: Pt, footLen: number, outwardIsPlusX: boolean): number {
  const dx = (toe.x - heel.x) * (outwardIsPlusX ? 1 : -1);
  return round1(deg(Math.asin(Math.max(-1, Math.min(1, dx / (footLen || 1))))) + BIG_TOE_OFFSET_DEG);
}

/** "OK under 1.5°": the limit for each finding, shown next to the measurement. */
export function limitText(key: FindingKey): string {
  if (key === "cva") return `OK at ${CVA_LIMITS.mild}° or more`;
  if (key === "archLow" || key === "archHigh") return "OK when the arch holds and the heel stands straight";
  if (key === "footOut") return `OK between 0° and ${LIMITS.footOut.mild}° out`;
  if (key === "footIn") return `OK up to ${LIMITS.footIn.mild}° in`;
  const l = key === "kneeIn" || key === "kneeOut" ? LIMITS.knee : LIMITS[key as keyof typeof LIMITS];
  const unit = key === "lateralShift" || key === "roundedShoulders" || key === "hipsForward" ? "%" : "°";
  return `OK under ${l.mild}${unit}`;
}

const MIN_VIS = 0.5;
const deg = (r: number) => (r * 180) / Math.PI;
const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.min(a.v ?? 1, b.v ?? 1) });
const seen = (...p: Pt[]) => p.every((q) => (q.v ?? 1) >= MIN_VIS);
const grade = (n: number, l: { mild: number; notable: number }): Severity => (n >= l.notable ? "notable" : n >= l.mild ? "mild" : "ok");
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Degrees a line sits off level (always ≥ 0), and which end is lower. */
function tilt(left: Pt, right: Pt): { deg: number; lowSide: "left" | "right" } {
  const a = Math.abs(deg(Math.atan2(left.y - right.y, Math.abs(left.x - right.x) || 1e-6)));
  return { deg: round1(a), lowSide: left.y > right.y ? "left" : "right" };
}

/** Angle at b in the triangle a–b–c, in degrees (180 = straight). */
function angleAt(a: Pt, b: Pt, c: Pt): number {
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const cos = (v1.x * v2.x + v1.y * v2.y) / (Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y) || 1);
  return deg(Math.acos(Math.max(-1, Math.min(1, cos))));
}

/** Signed horizontal distance of p from the line a–c at p's height (positive = toward +x). */
function offsetFromLine(p: Pt, a: Pt, c: Pt): number {
  const t = (p.y - a.y) / ((c.y - a.y) || 1e-6);
  return p.x - (a.x + t * (c.x - a.x));
}

const NOT_STANDING = "This doesn't look like a relaxed standing pose (knees bent or feet wide). Stand tall, feet hip-width, arms by your sides, and retake.";

/** Relaxed standing: both legs close to straight and feet no wider than about twice the hips. */
function standingFront(b: Body): boolean {
  if (!seen(b.lHip, b.rHip, b.lKnee, b.rKnee, b.lAnkle, b.rAnkle)) return true; // can't tell: let the other warnings speak
  const bend = Math.max(180 - angleAt(b.lHip, b.lKnee, b.lAnkle), 180 - angleAt(b.rHip, b.rKnee, b.rAnkle));
  const hipW = Math.abs(b.lHip.x - b.rHip.x) || 1;
  return bend <= 25 && Math.abs(b.lAnkle.x - b.rAnkle.x) <= hipW * 2.2;
}

function analyzeFront(b: Body, view: View): PostureResult {
  const findings: Finding[] = [];
  const warnings: string[] = [];
  const shoulderW = Math.hypot(b.lShoulder.x - b.rShoulder.x, b.lShoulder.y - b.rShoulder.y);
  const ankleMid = mid(b.lAnkle, b.rAnkle);
  const shoulderMid = mid(b.lShoulder, b.rShoulder);
  const top = Math.min(b.lEar.y, b.rEar.y, b.nose.y);

  if (!seen(b.lAnkle, b.rAnkle)) warnings.push("Your feet are cut off or hidden. Step back so the whole body, head to feet, is in the frame.");
  if (!seen(b.lShoulder, b.rShoulder, b.lHip, b.rHip)) warnings.push("Shoulders or hips are hard to see. Fitted clothes and a plain background help.");
  if (!standingFront(b)) {
    return { view, findings: [], guides: [], warnings: [NOT_STANDING], cameraTilt: 0 };
  }

  if (seen(b.lShoulder, b.rShoulder)) {
    const t = tilt(b.lShoulder, b.rShoulder);
    findings.push({
      key: "shoulderTilt", label: "Shoulder height", severity: grade(t.deg, LIMITS.shoulderTilt), value: `${t.deg}°`, n: t.lowSide === "left" ? t.deg : -t.deg,
      detail: t.deg < LIMITS.shoulderTilt.mild ? "Shoulders sit level." : `Your ${t.lowSide} shoulder sits lower.`,
      lines: [{ a: b.lShoulder, b: b.rShoulder }],
    });
  }
  if (seen(b.lHip, b.rHip)) {
    const t = tilt(b.lHip, b.rHip);
    findings.push({
      key: "hipTilt", label: "Hip height", severity: grade(t.deg, LIMITS.hipTilt), value: `${t.deg}°`, n: t.lowSide === "left" ? t.deg : -t.deg,
      detail: t.deg < LIMITS.hipTilt.mild ? "Hips sit level." : `Your ${t.lowSide === "left" ? "right" : "left"} hip sits higher.`,
      lines: [{ a: b.lHip, b: b.rHip }],
    });
  }
  if (view === "front" && seen(b.lEar, b.rEar)) {
    const t = tilt(b.lEar, b.rEar);
    findings.push({
      key: "headTilt", label: "Head tilt", severity: grade(t.deg, LIMITS.headTilt), value: `${t.deg}°`, n: t.lowSide === "left" ? t.deg : -t.deg,
      detail: t.deg < LIMITS.headTilt.mild ? "Head sits level." : `Your head tilts toward your ${t.lowSide} shoulder.`,
      lines: [{ a: b.lEar, b: b.rEar }],
    });
  }
  if (seen(b.lShoulder, b.rShoulder, b.lAnkle, b.rAnkle) && shoulderW > 0) {
    const raw = ((shoulderMid.x - ankleMid.x) / shoulderW) * 100;
    // Which way is the person's left in the image? Toward the left shoulder.
    const leftIsPlusX = b.lShoulder.x > b.rShoulder.x;
    const toward = (raw > 0) === leftIsPlusX ? "left" : "right";
    const pct = Math.round(Math.abs(raw));
    findings.push({
      key: "lateralShift", label: "Weight shift", severity: grade(pct, LIMITS.lateralShift), value: `${pct}%`, n: toward === "left" ? pct : -pct,
      detail: pct < LIMITS.lateralShift.mild ? "Upper body sits centred over your feet." : `Your upper body sits over your ${toward} foot, ${pct}% of your shoulder width off centre.`,
      lines: [{ a: shoulderMid, b: ankleMid }],
    });
  }
  for (const side of ["left", "right"] as const) {
    const hip = side === "left" ? b.lHip : b.rHip;
    const knee = side === "left" ? b.lKnee : b.rKnee;
    const ankle = side === "left" ? b.lAnkle : b.rAnkle;
    if (!seen(hip, knee, ankle)) continue;
    const off = 180 - angleAt(hip, knee, ankle);
    // Inward = knee sits closer to the body's midline than the hip–ankle line.
    const lineX = hip.x + ((knee.y - hip.y) / ((ankle.y - hip.y) || 1e-6)) * (ankle.x - hip.x);
    const inward = Math.abs(knee.x - ankleMid.x) < Math.abs(lineX - ankleMid.x);
    const sev = grade(off, LIMITS.knee);
    if (sev === "ok") continue;
    findings.push({
      key: inward ? "kneeIn" : "kneeOut", label: `${side === "left" ? "Left" : "Right"} knee`, severity: sev, value: `${round1(off)}°`, n: inward ? round1(off) : -round1(off),
      detail: inward ? `Your ${side} knee drifts in from the hip–ankle line.` : `Your ${side} knee bows out from the hip–ankle line.`,
      lines: [{ a: hip, b: knee }, { a: knee, b: ankle }],
    });
  }
  // Feet: how far each turns out or in. Outward is away from the other foot.
  if (b.lHeel && b.rHeel && b.lFoot && b.rFoot && seen(b.lShoulder, b.rShoulder, b.lAnkle, b.rAnkle)) {
    const footLen = Math.abs(ankleMid.y - shoulderMid.y) * FOOT_LENGTH_RATIO;
    for (const side of ["left", "right"] as const) {
      const heel = side === "left" ? b.lHeel : b.rHeel, toe = side === "left" ? b.lFoot : b.rFoot;
      const otherHeel = side === "left" ? b.rHeel : b.lHeel;
      if (!seen(heel, toe, otherHeel) || footLen <= 0) continue;
      // The toe is a foot-length nearer the camera (front) or further (back), so it's drawn ~11% further from
      // (or nearer to) the middle of the picture than it is. Undo that, assuming the 2.5 m set-up distance.
      const mag = view === "front" ? 1 / (1 - TOE_DEPTH_SHARE) : 1 / (1 + TOE_DEPTH_SHARE);
      const flatToe = { ...toe, x: ankleMid.x + (toe.x - ankleMid.x) / mag };
      const a = footAngle(heel, flatToe, footLen, heel.x > otherHeel.x);
      const out = a >= 0;
      const sev = out ? grade(a, LIMITS.footOut) : grade(-a, LIMITS.footIn);
      findings.push({
        key: out ? "footOut" : "footIn", label: `${side === "left" ? "Left" : "Right"} foot`, severity: sev, value: `${Math.abs(a)}° ${out ? "out" : "in"}`, n: a,
        detail: sev === "ok" ? `Your ${side} foot points close to straight ahead.` : out ? `Your ${side} foot turns out.` : `Your ${side} foot turns in.`,
        lines: [{ a: heel, b: toe }],
      });
    }
  }

  if (view === "back" && findings.length && seen(b.lEar, b.rEar) && shoulderW > 0) {
    const earsAbove = (shoulderMid.y - (b.lEar.y + b.rEar.y) / 2) / shoulderW;
    if (earsAbove < HEAD_DOWN_RATIO) warnings.push(HEAD_DOWN);
  }
  const guides: PostureResult["guides"] = [];
  if (seen(b.lAnkle, b.rAnkle)) guides.push({ a: { x: ankleMid.x, y: ankleMid.y }, b: { x: ankleMid.x, y: top }, kind: "plumb" });
  for (const y of [shoulderMid.y, mid(b.lHip, b.rHip).y]) {
    guides.push({ a: { x: Math.min(b.lShoulder.x, b.rShoulder.x) - shoulderW * 0.35, y }, b: { x: Math.max(b.lShoulder.x, b.rShoulder.x) + shoulderW * 0.35, y }, kind: "level" });
  }
  return { view, findings, guides, warnings, cameraTilt: 0 };
}

function analyzeSide(b: Body): PostureResult {
  const findings: Finding[] = [];
  const warnings: string[] = [];
  // Use the side nearer the camera: the one the model sees better.
  const vis = (p: Pt[]) => p.reduce((t, q) => t + (q.v ?? 1), 0);
  const left = vis([b.lEar, b.lShoulder, b.lHip, b.lKnee, b.lAnkle]) >= vis([b.rEar, b.rShoulder, b.rHip, b.rKnee, b.rAnkle]);
  const ear = left ? b.lEar : b.rEar;
  const sh = left ? b.lShoulder : b.rShoulder;
  const hip = left ? b.lHip : b.rHip;
  const knee = left ? b.lKnee : b.rKnee;
  const ankle = left ? b.lAnkle : b.rAnkle;
  // Facing +x when the nose is ahead of the ear.
  const dir = b.nose.x >= ear.x ? 1 : -1;
  const height = Math.abs(ankle.y - Math.min(ear.y, b.nose.y)) || 1;

  if (seen(hip, knee, ankle) && 180 - angleAt(hip, knee, ankle) > 25) return { view: "side", findings: [], guides: [], warnings: [NOT_STANDING], cameraTilt: 0 };
  if (!seen(ankle)) warnings.push("Your feet are cut off or hidden. Step back so the whole body, head to feet, is in the frame.");
  if (!seen(ear, sh, hip)) warnings.push("Your ear, shoulder or hip is hard to see. Stand side-on, arms relaxed by your sides, hair off the ear.");
  if (Math.abs(b.lShoulder.x - b.rShoulder.x) > Math.abs(b.lHip.y - b.lShoulder.y) * 0.35) {
    warnings.push("You look turned toward the camera. Stand fully side-on and retake.");
  }

  if (b.tragus && b.c7) {
    // The published measure, from the outline (engine/neck.ts). Lower = head further forward.
    const cva = craniovertebralAngle(b.tragus, b.c7);
    const sev: Severity = cva < CVA_LIMITS.notable ? "notable" : cva < CVA_LIMITS.mild ? "mild" : "ok";
    findings.push({
      key: "cva", label: "Head position (neck angle)", severity: sev, value: `${cva}°`, n: -cva,
      detail: sev === "ok" ? "Your ear sits well above the base of your neck." : "Your head sits forward of the base of your neck.",
      lines: [{ a: b.c7, b: b.tragus }, { a: b.c7, b: { x: b.c7.x + (b.tragus.x - b.c7.x) * 1.1, y: b.c7.y } }],
    });
  } else if (seen(ear, sh)) {
    const a = round1(deg(Math.atan2((ear.x - sh.x) * dir, sh.y - ear.y)));
    findings.push({
      key: "forwardHead", label: "Head position", severity: grade(a, LIMITS.forwardHead), value: `${a}°`, n: a,
      detail: a < LIMITS.forwardHead.mild ? "Your ear stacks over your shoulder." : "Your head sits forward of your shoulders.",
      lines: [{ a: sh, b: ear }],
    });
  }
  if (seen(sh, hip)) {
    const pct = Math.round((((sh.x - hip.x) * dir) / height) * 1000) / 10;
    findings.push({
      key: "roundedShoulders", label: "Shoulder position", severity: grade(pct, LIMITS.roundedShoulders), value: `${Math.max(0, pct)}%`, n: pct,
      detail: pct < LIMITS.roundedShoulders.mild ? "Shoulders stack over your hips." : `Your shoulders sit forward of your hips by ${pct}% of your height.`,
      lines: [{ a: hip, b: sh }],
    });
  }
  if (seen(sh, hip, ankle)) {
    const pct = Math.round(((offsetFromLine(hip, sh, ankle) * dir) / height) * 1000) / 10;
    findings.push({
      key: "hipsForward", label: "Hip position", severity: grade(pct, LIMITS.hipsForward), value: `${Math.max(0, pct)}%`, n: pct,
      detail: pct < LIMITS.hipsForward.mild ? "Hips sit on the line from shoulder to ankle." : `Your hips push forward of the shoulder–ankle line by ${pct}% of your height (sway).`,
      lines: [{ a: sh, b: hip }, { a: hip, b: ankle }],
    });
  }
  if (seen(hip, knee, ankle)) {
    const off = 180 - angleAt(hip, knee, ankle);
    const behind = offsetFromLine(knee, hip, ankle) * dir < 0;
    const back = behind ? round1(off) : 0;
    findings.push({
      key: "kneeHyperextension", label: "Knees", severity: grade(back, LIMITS.kneeHyperextension), value: `${back}°`, n: back,
      detail: back < LIMITS.kneeHyperextension.mild ? "Knees are straight without locking back." : "Your knees lock back past straight.",
      lines: [{ a: hip, b: knee }, { a: knee, b: ankle }],
    });
  }
  const guides: PostureResult["guides"] = seen(ankle) ? [{ a: { x: ankle.x, y: ankle.y }, b: { x: ankle.x, y: Math.min(ear.y, b.nose.y) - height * 0.05 }, kind: "plumb" }] : [];
  return { view: "side", findings, guides, warnings, cameraTilt: 0, nearSide: left ? "left" : "right" };
}

/** No door frame or wall edge was found to check the phone's roll, so the photo is measured as taken. */
export const LEVEL_UNKNOWN = "The app couldn't find a door frame or wall corner to check the phone was level, so it measured the photo as taken. Keep a door frame or wall corner in the shot next time.";

/**
 * Lines that tip with the phone. When no door frame or wall corner shows the level, a phone held 3° off reads as a
 * 3–6° tilt and a 20% weight shift (generated-people test, Dec 2026), so these are rated no worse than "slightly off".
 */
export const LEVEL_SENSITIVE: readonly FindingKey[] = ["shoulderTilt", "hipTilt", "headTilt", "lateralShift"];
export const LEVEL_CAPPED = "Rated no worse than slightly off: without a door frame or wall corner the app can't tell this from a tilted phone.";

/**
 * The pose model's hip points follow the upper body, not the pelvis: a 6° lean with a level pelvis read 3–4.6° of
 * hip tilt, and a 4° pelvic drop read 0.1–3.5° (generated-people test, Dec 2026, 48 front and back pictures). So the
 * hip line is a rough guide from a photo and never rated worse than "slightly off".
 */
export const HIP_TILT_CAPPED = "A photo reads the hip line only roughly (the hip points follow your upper body), so it's never rated worse than slightly off. A tape measure or a coach checks it properly.";

const capMild = (f: Finding, why: string): Finding =>
  f.severity === "notable" ? { ...f, severity: "mild", detail: `${f.detail} ${why}` } : f;

/** Chin raised in a front photo: the nose tip sits above the line between the ears. */
export const CHIN_UP = "Your chin is raised (looking up). Look straight ahead at eye level and retake: a tipped head moves the shoulder and neck lines too.";

/** How far the phone can be rolled and still be corrected, by view. Beyond it, retake. */
export const MAX_CAMERA_TILT = { front: 6, back: 6, side: 8 } as const;

/**
 * The floor is level, so the line along your feet should be too. Its angle in the photo is the phone's tilt.
 * Front/back: heel to heel (or ankle to ankle). Side: heel to toe of the foot nearer the camera.
 */
export function floorTilt(b: Body, view: View): number | null {
  const ok = (...p: (Pt | undefined)[]) => p.every((q) => q && (q.v ?? 1) >= MIN_VIS);
  let a: Pt | undefined, c: Pt | undefined;
  if (view === "side") {
    const left = (b.lHeel?.v ?? 0) + (b.lFoot?.v ?? 0) >= (b.rHeel?.v ?? 0) + (b.rFoot?.v ?? 0);
    [a, c] = left ? [b.lHeel, b.lFoot] : [b.rHeel, b.rFoot];
  } else {
    [a, c] = ok(b.lHeel, b.rHeel) ? [b.rHeel, b.lHeel] : [b.rAnkle, b.lAnkle];
  }
  if (!a || !c || !ok(a, c)) return null;
  // Point the line left-to-right in the image so the angle reads the same either way.
  const [p, q] = a.x <= c.x ? [a, c] : [c, a];
  return deg(Math.atan2(q.y - p.y, q.x - p.x));
}

/** Rotates one point about (cx, cy) by +angle (image degrees, y down): undoes rotateBody's turn. */
export function rotatePoint(q: { x: number; y: number }, angle: number, cx: number, cy: number): { x: number; y: number } {
  const r = (angle * Math.PI) / 180, dx = q.x - cx, dy = q.y - cy;
  return { x: cx + dx * Math.cos(r) - dy * Math.sin(r), y: cy + dx * Math.sin(r) + dy * Math.cos(r) };
}

/** Rotates every point about the feet by -angle (image degrees, y down). */
export function rotateBody(b: Body, angle: number): Body {
  const r = (-angle * Math.PI) / 180;
  const cx = (b.lAnkle.x + b.rAnkle.x) / 2;
  const cy = (b.lAnkle.y + b.rAnkle.y) / 2;
  const out = {} as Body;
  for (const [k, p] of Object.entries(b) as [keyof Body, Pt | undefined][]) {
    if (!p) continue;
    const dx = p.x - cx, dy = p.y - cy;
    out[k] = { x: cx + dx * Math.cos(r) - dy * Math.sin(r), y: cy + dx * Math.sin(r) + dy * Math.cos(r), v: p.v };
  }
  return out;
}

/**
 * Measures one photo. `roll` is the phone's roll read from the photo's background (engine/roll.ts, + = rotated
 * clockwise); null when it was looked for and no straight vertical edges were found (a note says so); missing
 * when it wasn't looked for (joints placed by Claude, tests). The floor line under the feet is no
 * longer used to level: feet a little apart in depth tip it by several degrees (Dec 9 2026 photo test).
 */
export function analyzePosture(raw: Body, view: View, roll?: number | null): PostureResult {
  const max = MAX_CAMERA_TILT[view];
  const known = typeof roll === "number" && Number.isFinite(roll);
  const fix = known && Math.abs(roll) <= max ? roll : 0;
  const b = fix ? rotateBody(raw, fix) : raw;
  const r = view === "side" ? analyzeSide(b) : analyzeFront(b, view);
  r.cameraTilt = round1(Math.abs(fix));
  if (known && Math.abs(roll) > max) {
    return { ...r, findings: [], guides: [], cameraTilt: 0, warnings: [`The phone was tilted about ${Math.round(Math.abs(roll))}°, too much to correct. Hold it upright (a door frame in the shot should look vertical) and retake.`] };
  }
  if (view === "front" && r.findings.length && seen(b.nose, b.lEar, b.rEar)) {
    const earY = (b.lEar.y + b.rEar.y) / 2, span = Math.abs(b.lEar.x - b.rEar.x) || 1;
    if ((b.nose.y - earY) / span < CHIN_UP_RATIO) r.warnings.push(CHIN_UP);
  }
  if (roll === null && r.findings.length) {
    r.warnings.push(LEVEL_UNKNOWN);
    r.findings = r.findings.map((f) => (LEVEL_SENSITIVE.includes(f.key) ? capMild(f, LEVEL_CAPPED) : f));
  }
  r.findings = r.findings.map((f) => (f.key === "hipTilt" ? capMild(f, HIP_TILT_CAPPED) : f));
  if (fix) {
    // Measured on the levelled body; drawn on the photo as taken, so turn the lines back with it.
    const cx = (raw.lAnkle.x + raw.rAnkle.x) / 2, cy = (raw.lAnkle.y + raw.rAnkle.y) / 2;
    const back = (q: { x: number; y: number }) => rotatePoint(q, fix, cx, cy);
    r.guides = r.guides.map((g) => ({ ...g, a: back(g.a), b: back(g.b) }));
    r.findings = r.findings.map((f) => ({ ...f, lines: f.lines.map((l) => ({ ...l, a: back(l.a), b: back(l.b) })) }));
  }
  return r;
}

/**
 * Back view: ears less than this many shoulder-widths above the shoulder line = head bowed (Dec 9 photo test: 0.53–0.58
 * standing tall, 0.40 looking down).
 */
export const HEAD_DOWN_RATIO = 0.45;
export const HEAD_DOWN = "Your head looks bowed (looking down). Look straight ahead at eye level and retake: a dropped head pulls the shoulder line too.";

/** Nose tip above the ear line by more than this share of the ear-to-ear width = chin raised (front view). */
export const CHIN_UP_RATIO = -0.05;

export interface Drill { name: string; dose: string; cue: string }

/** Corrective work for each finding: garage-friendly, bodyweight, band or rings. */
export const DRILLS: Record<FindingKey, { why: string; drills: Drill[] }> = {
  get cva() { return DRILLS.forwardHead; },
  forwardHead: {
    why: "A forward head usually goes with tight chest and neck extensors and weak deep neck flexors and upper back.",
    drills: [
      { name: "Chin tucks", dose: "2 × 10, 3 s hold", cue: "Slide the chin straight back, make a double chin, eyes level." },
      { name: "Wall angels", dose: "2 × 10", cue: "Back, head and arms on the wall; slide up only as far as you keep contact." },
      { name: "Band pull-aparts", dose: "3 × 15", cue: "Arms straight, squeeze shoulder blades back and down." },
    ],
  },
  roundedShoulders: {
    why: "Rounded shoulders usually mean a tight chest and a weak mid and upper back.",
    drills: [
      { name: "Doorway chest stretch", dose: "2 × 45 s", cue: "Forearm on the frame at shoulder height, step through until you feel the chest." },
      { name: "Ring rows", dose: "3 × 10", cue: "Body in a straight line, pull rings to your ribs, pause and squeeze." },
      { name: "Prone Y-T-W raises", dose: "2 × 8 each", cue: "Face down, thumbs up, lift with the back of the shoulders, not the neck." },
    ],
  },
  hipsForward: {
    why: "Hips pushed forward (sway) often means a weak core and glutes and tight hip flexors.",
    drills: [
      { name: "Dead bugs", dose: "3 × 8 each side", cue: "Low back flat on the floor the whole time; breathe out as the limbs lower." },
      { name: "Glute bridges", dose: "3 × 12, 2 s squeeze", cue: "Ribs down, drive through the heels, stop before the low back arches." },
      { name: "Couch hip-flexor stretch", dose: "2 × 45 s each", cue: "Squeeze the glute of the back leg and keep the ribs down." },
    ],
  },
  kneeHyperextension: {
    why: "Knees locking back puts load on the joint instead of the muscles; hamstrings and calves often need strength.",
    drills: [
      { name: "Soft-knee standing", dose: "Through the day", cue: "Stand with knees just unlocked, weight over the middle of the foot." },
      { name: "Single-leg RDL", dose: "3 × 8 each", cue: "Slight bend in the standing knee, hinge at the hip, reach back with the free leg." },
      { name: "Slider hamstring curls", dose: "3 × 8", cue: "Hips up in a bridge, curl heels in without dropping the hips." },
    ],
  },
  shoulderTilt: {
    why: "One low shoulder often comes with a tight lat or trunk on that side and uneven carrying habits.",
    drills: [
      { name: "Suitcase carry", dose: "3 × 30 m each hand", cue: "Stand tall, shoulders level; don't lean away from the weight." },
      { name: "Side plank", dose: "2 × 30 s each side", cue: "Straight line from head to feet; an extra set on the weaker side." },
      { name: "Kneeling lat stretch", dose: "2 × 45 s, low side", cue: "Hands on a bench, sit the hips back and drop the chest." },
    ],
  },
  hipTilt: {
    why: "One high hip often means a tight trunk on that side and a weak glute medius on the other.",
    drills: [
      { name: "Side-lying hip abduction", dose: "2 × 15 each", cue: "Top leg slightly behind you, toes forward, lift with the side of the hip." },
      { name: "Side plank", dose: "2 × 30 s each side", cue: "Hips high; an extra set on the side of the low hip." },
      { name: "Standing side bend stretch", dose: "2 × 30 s, high-hip side", cue: "Reach up and over, hips stay square." },
    ],
  },
  headTilt: {
    why: "A tilted head often comes from tight neck muscles on one side, from screens, sleep or carrying.",
    drills: [
      { name: "Upper trap stretch", dose: "2 × 30 s, side you tilt toward", cue: "Ear to the opposite shoulder, gentle hand assist, shoulder stays down." },
      { name: "Chin tucks", dose: "2 × 10", cue: "Slide the chin straight back, eyes level." },
    ],
  },
  lateralShift: {
    why: "Leaning over one foot usually means one side does more of the work; single-leg strength evens it out.",
    drills: [
      { name: "Split squats", dose: "3 × 8 each, weaker side first", cue: "Front knee tracks over the toes, torso tall." },
      { name: "Single-leg balance", dose: "3 × 30 s each", cue: "Hips level, foot tripod down: heel, big toe, little toe." },
    ],
  },
  kneeIn: {
    why: "Knees drifting in usually point to weak glutes and hip rotators, sometimes flat arches.",
    drills: [
      { name: "Banded glute bridges", dose: "3 × 12", cue: "Band above the knees, push knees out against it at the top." },
      { name: "Clamshells", dose: "2 × 15 each", cue: "Feet together, open the top knee without rolling the hips back." },
      { name: "Split squats", dose: "3 × 8 each", cue: "Keep the front knee over the middle toes all the way down." },
    ],
  },
  archLow: {
    why: "A low arch that rolls in is the base of the chain: the shin and thigh turn in above it. The arch is held up by muscle you can train.",
    drills: [
      { name: "Short foot", dose: "3 × 10, 5 s hold each foot", cue: "Barefoot, toes long and flat. Pull the ball of the foot toward the heel so the arch lifts; don't curl the toes." },
      { name: "Slow single-leg calf raise", dose: "3 × 10 each, 3 s down", cue: "Ball under the big toe stays down, heel rises straight (not rolling out), full range off a step." },
      { name: "Toe yoga", dose: "2 × 10 each way", cue: "Lift only the big toe while the others stay down, then the reverse." },
      { name: "Single-leg balance, tripod foot", dose: "3 × 30 s each", cue: "Weight on heel, big-toe ball and little-toe ball; arch lifted, knee over the middle toes." },
      { name: "Knee-to-wall calf stretch", dose: "2 × 45 s each", cue: "Heel down, knee tracks over the second toe, arch stays lifted." },
    ],
  },
  archHigh: {
    why: "A high, stiff arch absorbs less shock and tips the ankle outward; it needs mobility and stronger outer-shin muscles.",
    drills: [
      { name: "Roll the sole", dose: "2 min each foot", cue: "Lacrosse ball under the arch, slow passes heel to toes, pause on tender spots." },
      { name: "Knee-to-wall calf stretch", dose: "2 × 45 s each, knee straight and bent", cue: "Heel stays down; let the whole foot stay flat on the floor." },
      { name: "Band eversion", dose: "3 × 15 each", cue: "Band around the forefoot, turn the sole outward against it without moving the knee." },
      { name: "Single-leg balance", dose: "3 × 30 s each", cue: "Keep the big-toe ball pressed into the floor." },
    ],
  },
  footOut: {
    why: "A foot that turns out usually comes from the hip (tight outward rotators) or a stiff ankle finding a way around; either way you push off the inside edge of the foot.",
    drills: [
      { name: "90/90 hip switches", dose: "2 × 8 each way", cue: "Sit tall, rotate both knees side to side, heels stay on the floor." },
      { name: "Figure-4 glute stretch", dose: "2 × 45 s each", cue: "Ankle over the other knee, hinge forward with a long spine." },
      { name: "Knee-to-wall ankle mobilisation", dose: "2 × 10 each", cue: "Foot straight ahead, drive the knee over the second toe to the wall, heel down." },
      { name: "Toes-forward goblet squat", dose: "2 × 8, slow", cue: "Feet straight or just turned out, knees track over them; go only as deep as the feet stay put." },
    ],
  },
  footIn: {
    why: "A foot that turns in usually comes from the hip turning in (tight TFL and inner thigh, weak outward rotators), sometimes from the shin bone's shape.",
    drills: [
      { name: "Banded clamshells", dose: "3 × 15 each", cue: "Feet together, open the top knee without rolling the hips back." },
      { name: "Lateral band walks", dose: "3 × 10 steps each way", cue: "Band above the knees, toes forward, knees pushed out over the feet." },
      { name: "Hip-flexor and TFL stretch", dose: "2 × 45 s each", cue: "Half-kneeling, back hip pushed forward and slightly out to the side." },
    ],
  },
  kneeOut: {
    why: "Knees bowing out is often bone structure; strength around the hip and inner thigh keeps them tracking.",
    drills: [
      { name: "Copenhagen plank (short lever)", dose: "2 × 20 s each", cue: "Knee on a bench, lift the hips, body in a straight line." },
      { name: "Goblet squat to box", dose: "3 × 10", cue: "Knees track over the middle toes, not wider." },
    ],
  },
};

// ---------- feet close-up check ----------

export type ArchShape = "flat" | "low" | "neutral" | "high";
export type HeelLean = "in" | "straight" | "out";
export interface FootLook { arch: ArchShape; heel: HeelLean }
export interface FeetLook { left: FootLook; right: FootLook }

/**
 * Findings from the feet check: what the arch and heel look like from behind, as picked by you (or suggested by
 * Claude from the photo and confirmed by you). A full-body photo can't see the arch, so this is a rating, not a
 * measurement. Flat arch, or low arch with the heel leaning in → notable; either one alone → mild.
 * High arch with the heel leaning out → notable; either alone → mild.
 */
export function feetFindings(look: FeetLook): Finding[] {
  const out: Finding[] = [];
  for (const side of ["left", "right"] as const) {
    const f = look[side];
    const label = `${side === "left" ? "Left" : "Right"} arch`;
    const low = (f.arch === "flat" ? 2 : f.arch === "low" ? 1 : 0) + (f.heel === "in" ? 1 : 0);
    const high = (f.arch === "high" ? 1 : 0) + (f.heel === "out" ? 1 : 0);
    const heelText = f.heel === "in" ? "heel leans in" : f.heel === "out" ? "heel leans out" : "heel straight";
    const value = `${f.arch === "neutral" ? "normal" : f.arch} arch, ${heelText}`;
    if (low > 0 && f.arch !== "high") {
      out.push({ key: "archLow", label, severity: low >= 2 ? "notable" : "mild", value, lines: [],
        detail: f.arch === "neutral" ? `Your ${side} heel leans in, so the foot rolls in (pronates).` : `Your ${side} arch sits ${f.arch === "flat" ? "flat" : "low"} and the foot rolls in (pronates).` });
    } else if (high > 0) {
      out.push({ key: "archHigh", label, severity: high >= 2 ? "notable" : "mild", value, lines: [],
        detail: f.arch === "high" ? `Your ${side} arch sits high and the foot stays rolled out (supinated).` : `Your ${side} heel leans out, so the foot rides on its outer edge.` });
    } else {
      out.push({ key: "archLow", label, severity: "ok", value, detail: `Your ${side} arch holds and the heel stands straight.`, lines: [] });
    }
  }
  return out;
}

/** Findings worth working on, most important first. */
export function priorities(results: PostureResult[]): Finding[] {
  const rank = { notable: 0, mild: 1, ok: 2 } as const;
  return results
    .flatMap((r) => r.findings)
    .filter((f) => f.severity !== "ok")
    .sort((a, b) => rank[a.severity] - rank[b.severity]);
}

/**
 * Repeatability check (audit, Dec 2026): the same view checked again the same day should read about the same.
 * Returns the findings whose severity differs from an earlier check today by a full step or more (OK vs notable),
 * e.g. shoulder height 0.5° then 5.2°: that's the setup (distance, stance, phone level), not the body.
 */
export function disagreesWithToday(
  earlier: { findings: { key: string; label: string; severity: Severity; value: string }[] }[],
  now: { key: string; label: string; severity: Severity; value: string }[]
): { label: string; before: string; now: string }[] {
  const rank: Record<Severity, number> = { ok: 0, mild: 1, notable: 2 };
  const out: { label: string; before: string; now: string }[] = [];
  for (const f of now) {
    for (const e of earlier) {
      const p = e.findings.find((x) => x.key === f.key && x.label === f.label);
      if (p && Math.abs(rank[p.severity] - rank[f.severity]) >= 2) {
        out.push({ label: f.label, before: p.value, now: f.value });
        break;
      }
    }
  }
  return out;
}
