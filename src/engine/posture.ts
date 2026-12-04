/**
 * Posture check (app rule, not from the program): measures alignment from a photo's body landmarks and maps what
 * stands out to corrective exercises. It's a screening aid, not a diagnosis: camera angle, clothing and how you
 * stand on the day all move these numbers, so trends across checks matter more than one photo.
 *
 * Landmarks follow MediaPipe Pose (33 points). Left/right are the person's own sides.
 * Coordinates are image pixels, y pointing down.
 */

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
}

const IDX: Record<keyof Body, number> = {
  nose: 0, lEar: 7, rEar: 8, lShoulder: 11, rShoulder: 12, lHip: 23, rHip: 24, lKnee: 25, rKnee: 26, lAnkle: 27, rAnkle: 28,
  lHeel: 29, rHeel: 30, lFoot: 31, rFoot: 32,
};

/** MediaPipe's 33 normalized landmarks → named pixel points. */
export function bodyFromLandmarks(lm: { x: number; y: number; visibility?: number }[], width: number, height: number): Body | null {
  if (lm.length < 33) return null;
  const out = {} as Body;
  for (const [k, i] of Object.entries(IDX) as [keyof Body, number][]) {
    out[k] = { x: lm[i].x * width, y: lm[i].y * height, v: lm[i].visibility ?? 1 };
  }
  return out;
}

export type FindingKey =
  | "shoulderTilt" | "hipTilt" | "headTilt" | "lateralShift" | "kneeIn" | "kneeOut"
  | "forwardHead" | "roundedShoulders" | "hipsForward" | "kneeHyperextension";

export interface Finding {
  key: FindingKey;
  label: string;
  severity: Severity;
  /** The measured number, with its unit, e.g. "3.4°" or "6% of height". */
  value: string;
  /** Plain sentence: what the line shows. */
  detail: string;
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
  /** Degrees of phone tilt taken out using the floor line (0 when level or not measurable). */
  cameraTilt: number;
}

/** Thresholds, shared with the rules doc. Degrees unless marked. */
export const LIMITS = {
  shoulderTilt: { mild: 1.5, notable: 3 },
  hipTilt: { mild: 1.5, notable: 3 },
  headTilt: { mild: 2, notable: 4 },
  lateralShift: { mild: 5, notable: 10 }, // % of shoulder width
  knee: { mild: 4, notable: 8 }, // degrees off a straight hip–knee–ankle line (front)
  forwardHead: { mild: 12, notable: 20 }, // shoulder→ear angle from vertical (side)
  roundedShoulders: { mild: 2.5, notable: 5 }, // shoulder ahead of hip, % of height (side)
  hipsForward: { mild: 1.5, notable: 3 }, // hip ahead of the shoulder–ankle line, % of height (side)
  kneeHyperextension: { mild: 3, notable: 6 }, // knee behind the hip–ankle line, degrees (side)
} as const;

/** "OK under 1.5°": the limit for each finding, shown next to the measurement. */
export function limitText(key: FindingKey): string {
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
      key: "shoulderTilt", label: "Shoulder height", severity: grade(t.deg, LIMITS.shoulderTilt), value: `${t.deg}°`,
      detail: t.deg < LIMITS.shoulderTilt.mild ? "Shoulders sit level." : `Your ${t.lowSide} shoulder sits lower.`,
      lines: [{ a: b.lShoulder, b: b.rShoulder }],
    });
  }
  if (seen(b.lHip, b.rHip)) {
    const t = tilt(b.lHip, b.rHip);
    findings.push({
      key: "hipTilt", label: "Hip height", severity: grade(t.deg, LIMITS.hipTilt), value: `${t.deg}°`,
      detail: t.deg < LIMITS.hipTilt.mild ? "Hips sit level." : `Your ${t.lowSide === "left" ? "right" : "left"} hip sits higher.`,
      lines: [{ a: b.lHip, b: b.rHip }],
    });
  }
  if (view === "front" && seen(b.lEar, b.rEar)) {
    const t = tilt(b.lEar, b.rEar);
    findings.push({
      key: "headTilt", label: "Head tilt", severity: grade(t.deg, LIMITS.headTilt), value: `${t.deg}°`,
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
      key: "lateralShift", label: "Weight shift", severity: grade(pct, LIMITS.lateralShift), value: `${pct}%`,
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
      key: inward ? "kneeIn" : "kneeOut", label: `${side === "left" ? "Left" : "Right"} knee`, severity: sev, value: `${round1(off)}°`,
      detail: inward ? `Your ${side} knee drifts in from the hip–ankle line.` : `Your ${side} knee bows out from the hip–ankle line.`,
      lines: [{ a: hip, b: knee }, { a: knee, b: ankle }],
    });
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

  if (seen(ear, sh)) {
    const a = round1(deg(Math.atan2((ear.x - sh.x) * dir, sh.y - ear.y)));
    findings.push({
      key: "forwardHead", label: "Head position", severity: grade(a, LIMITS.forwardHead), value: `${a}°`,
      detail: a < LIMITS.forwardHead.mild ? "Your ear stacks over your shoulder." : "Your head sits forward of your shoulders.",
      lines: [{ a: sh, b: ear }],
    });
  }
  if (seen(sh, hip)) {
    const pct = Math.round((((sh.x - hip.x) * dir) / height) * 1000) / 10;
    findings.push({
      key: "roundedShoulders", label: "Shoulder position", severity: grade(pct, LIMITS.roundedShoulders), value: `${Math.max(0, pct)}%`,
      detail: pct < LIMITS.roundedShoulders.mild ? "Shoulders stack over your hips." : `Your shoulders sit forward of your hips by ${pct}% of your height.`,
      lines: [{ a: hip, b: sh }],
    });
  }
  if (seen(sh, hip, ankle)) {
    const pct = Math.round(((offsetFromLine(hip, sh, ankle) * dir) / height) * 1000) / 10;
    findings.push({
      key: "hipsForward", label: "Hip position", severity: grade(pct, LIMITS.hipsForward), value: `${Math.max(0, pct)}%`,
      detail: pct < LIMITS.hipsForward.mild ? "Hips sit on the line from shoulder to ankle." : `Your hips push forward of the shoulder–ankle line by ${pct}% of your height (sway).`,
      lines: [{ a: sh, b: hip }, { a: hip, b: ankle }],
    });
  }
  if (seen(hip, knee, ankle)) {
    const off = 180 - angleAt(hip, knee, ankle);
    const behind = offsetFromLine(knee, hip, ankle) * dir < 0;
    const back = behind ? round1(off) : 0;
    findings.push({
      key: "kneeHyperextension", label: "Knees", severity: grade(back, LIMITS.kneeHyperextension), value: `${back}°`,
      detail: back < LIMITS.kneeHyperextension.mild ? "Knees are straight without locking back." : "Your knees lock back past straight.",
      lines: [{ a: hip, b: knee }, { a: knee, b: ankle }],
    });
  }
  const guides: PostureResult["guides"] = seen(ankle) ? [{ a: { x: ankle.x, y: ankle.y }, b: { x: ankle.x, y: Math.min(ear.y, b.nose.y) - height * 0.05 }, kind: "plumb" }] : [];
  return { view: "side", findings, guides, warnings, cameraTilt: 0 };
}

/** How far the phone can be tilted and still be corrected, by view. Beyond it, retake. */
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

export function analyzePosture(raw: Body, view: View): PostureResult {
  const tilt = floorTilt(raw, view);
  const max = MAX_CAMERA_TILT[view];
  const fix = tilt != null && Math.abs(tilt) <= max ? tilt : 0;
  const b = fix ? rotateBody(raw, fix) : raw;
  const r = view === "side" ? analyzeSide(b) : analyzeFront(b, view);
  r.cameraTilt = round1(Math.abs(fix));
  if (tilt != null && Math.abs(tilt) > max) {
    r.warnings.unshift(`The phone was tilted about ${Math.round(Math.abs(tilt))}°, too much to correct. Hold it upright (a door frame in the shot should look vertical) and retake.`);
  }
  return r;
}

export interface Drill { name: string; dose: string; cue: string }

/** Corrective work for each finding: garage-friendly, bodyweight, band or rings. */
export const DRILLS: Record<FindingKey, { why: string; drills: Drill[] }> = {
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
  kneeOut: {
    why: "Knees bowing out is often bone structure; strength around the hip and inner thigh keeps them tracking.",
    drills: [
      { name: "Copenhagen plank (short lever)", dose: "2 × 20 s each", cue: "Knee on a bench, lift the hips, body in a straight line." },
      { name: "Goblet squat to box", dose: "3 × 10", cue: "Knees track over the middle toes, not wider." },
    ],
  },
};

/** Findings worth working on, most important first. */
export function priorities(results: PostureResult[]): Finding[] {
  const rank = { notable: 0, mild: 1, ok: 2 } as const;
  return results
    .flatMap((r) => r.findings)
    .filter((f) => f.severity !== "ok")
    .sort((a, b) => rank[a.severity] - rank[b.severity]);
}
