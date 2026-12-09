/**
 * What a posture finding can lead to (app feature, not from the program): where it commonly causes pain, the usual
 * reasons it develops, and how far your bones sit from the reference body. Pain areas and causes follow standard
 * physiotherapy teaching for each pattern; they're possibilities to watch for, not a diagnosis.
 * Rules: docs/barseagle-rules.md, "Pain areas and causes".
 */
import { LM, type FindingInput, type Side, type Vec3 } from "./anatomy";

export type PainArea =
  | "skullBase" | "jaw" | "neck" | "shoulderTop" | "shoulderFront" | "betweenBlades" | "lowBack" | "siJoint"
  | "hipSide" | "hipFront" | "hamstring" | "itBand" | "kneeFront" | "kneeInside" | "kneeOutside" | "kneeBack" | "shin" | "arch"
  | "heelUnder" | "achilles" | "ankleInside" | "ankleOutside" | "bigToe" | "ballOfFoot";

export const AREA_NAMES: Record<PainArea, string> = {
  skullBase: "Base of the skull (tension headaches)", jaw: "Jaw", neck: "Neck", shoulderTop: "Top of the shoulder",
  shoulderFront: "Front of the shoulder", betweenBlades: "Between the shoulder blades", lowBack: "Low back",
  siJoint: "Sacroiliac joint (back of the pelvis)", hipSide: "Outside of the hip", hipFront: "Front of the hip",
  hamstring: "Back of the thigh", itBand: "Outside of the thigh (IT band)", kneeFront: "Front of the knee (kneecap)",
  kneeInside: "Inside of the knee", kneeOutside: "Outside of the knee", kneeBack: "Back of the knee", shin: "Shin",
  arch: "Arch of the foot",
  heelUnder: "Under the heel (plantar fascia)", achilles: "Achilles tendon", ankleInside: "Inside of the ankle",
  ankleOutside: "Outside of the ankle", bigToe: "Big-toe joint", ballOfFoot: "Ball of the foot",
};

/** side: "s" = the side the finding names, "o" = the other side, undefined = both / middle. */
interface AreaRule { area: PainArea; side?: "s" | "o"; why: string }
interface Effect { areas: AreaRule[]; causes: string[] }

export const EFFECTS: Record<string, Effect> = {
  get cva() { return EFFECTS.forwardHead; },
  forwardHead: {
    areas: [
      { area: "neck", why: "Every inch the head moves forward adds load the neck muscles hold all day." },
      { area: "skullBase", why: "Short, busy muscles at the base of the skull are a common source of tension headaches." },
      { area: "shoulderTop", why: "Upper traps work overtime holding the head up." },
      { area: "jaw", why: "A forward head changes how the jaw rests and can tighten the chewing muscles." },
    ],
    causes: ["Long hours looking down at a phone or laptop", "A screen set too low", "A rounded upper back pushing the head forward", "Weak deep neck flexors (the chin-tuck muscles)"],
  },
  roundedShoulders: {
    areas: [
      { area: "shoulderFront", why: "Rolled-forward shoulders narrow the space under the shoulder blade, so reaching overhead can pinch." },
      { area: "betweenBlades", why: "Mid-back muscles sit stretched and tired." },
      { area: "neck", why: "Rounded shoulders usually bring the head forward too." },
    ],
    causes: ["Sitting hunched at a desk or wheel", "Much more pressing than pulling in training", "Tight chest and lats", "Weak mid back (rhomboids, lower traps)", "A stiff upper back"],
  },
  hipsForward: {
    areas: [
      { area: "lowBack", why: "Hanging on the hips loads the small joints at the back of the spine, a classic ache after standing a long time." },
      { area: "hipFront", why: "The front of the hip joint takes the weight the glutes should." },
      { area: "hamstring", why: "Hamstrings stay short and feel tight no matter how much you stretch." },
    ],
    causes: ["Resting on the hip joints when standing", "Weak glutes and lower abs", "Long hours standing still", "Locked-back knees"],
  },
  kneeHyperextension: {
    areas: [
      { area: "kneeBack", why: "Locking back strains the ligaments and capsule at the back of the knee." },
      { area: "kneeFront", why: "The kneecap presses harder into the thigh bone." },
      { area: "lowBack", why: "Locked knees tip the pelvis and increase the low-back curve." },
    ],
    causes: ["Standing with the knees locked", "Tight calves and quads", "Weak hamstrings", "Naturally loose joints"],
  },
  shoulderTilt: {
    areas: [
      { area: "shoulderTop", side: "o", why: "The high side's upper trap holds that shoulder up all day." },
      { area: "neck", why: "Uneven shoulders pull the neck unevenly." },
      { area: "lowBack", side: "s", why: "A low shoulder often sits over a side-bent trunk." },
    ],
    causes: ["Carrying a bag on one shoulder", "One arm doing most of the work", "Uneven hips underneath", "Leaning on one leg when standing"],
  },
  hipTilt: {
    areas: [
      { area: "lowBack", side: "s", why: "A short, tight QL on the high side pulls on the low back." },
      { area: "siJoint", side: "s", why: "Uneven hips twist the pelvis at the sacroiliac joint." },
      { area: "hipSide", side: "o", why: "The low side's glute med tendon works on a stretch; the outside of that hip gets sore." },
      { area: "itBand", side: "o", why: "The low side's outer thigh takes extra tension." },
    ],
    causes: ["Standing on one leg", "A leg-length difference", "A weak glute med", "Tight QL on one side", "One-sided sports or work"],
  },
  headTilt: {
    areas: [
      { area: "neck", side: "s", why: "The side the head tilts toward stays short and tight." },
      { area: "skullBase", why: "Uneven neck muscles can trigger headaches." },
    ],
    causes: ["Holding a phone between ear and shoulder", "Favouring one eye or ear", "Sleeping position", "A tight side of the neck"],
  },
  lateralShift: {
    areas: [
      { area: "hipSide", side: "s", why: "The hip you lean over carries more of your weight." },
      { area: "lowBack", side: "s", why: "The trunk side-bends to that side." },
    ],
    causes: ["Favouring a leg after an old injury", "A weak glute med on the other side", "Standing habit"],
  },
  kneeIn: {
    areas: [
      { area: "kneeFront", side: "s", why: "A knee that falls in makes the kneecap track off-centre." },
      { area: "kneeInside", side: "s", why: "The inside of the knee is stretched with every step." },
      { area: "itBand", side: "s", why: "The outer thigh tightens to control the collapse." },
      { area: "arch", side: "s", why: "Knees falling in usually ride with the arch flattening." },
    ],
    causes: ["Weak glute med and glute max", "Flat arches or feet rolling in", "Tight adductors and calves"],
  },
  archLow: {
    areas: [
      { area: "arch", side: "s", why: "The arch muscles and the tissue under them work on a stretch every step." },
      { area: "heelUnder", side: "s", why: "A dropping arch pulls on the plantar fascia where it joins the heel (plantar fasciitis)." },
      { area: "ankleInside", side: "s", why: "The tibialis posterior tendon runs behind the inner ankle bone and is overworked holding the arch." },
      { area: "shin", side: "s", why: "The muscles that slow the foot rolling in attach along the shin (shin splints)." },
      { area: "bigToe", side: "s", why: "Rolling in pushes off the inner edge of the big toe, the way bunions build." },
      { area: "kneeInside", side: "s", why: "The shin turns in with the foot, twisting the knee with each step." },
      { area: "kneeFront", side: "s", why: "With the leg turned in, the kneecap tracks off-centre." },
      { area: "hipSide", side: "s", why: "The thigh turns in above a flat foot and the outer hip works to hold it." },
      { area: "lowBack", why: "Legs that turn in tip the pelvis forward and load the low back." },
    ],
    causes: ["Weak arch muscles and tibialis posterior", "Tight calves: the foot flattens to find ankle bend", "Years in stiff, supportive or narrow shoes", "Loose ligaments or build", "Extra load or a jump in running volume", "Weak glutes letting the leg turn in from above"],
  },
  archHigh: {
    areas: [
      { area: "heelUnder", side: "s", why: "A stiff, high arch keeps the plantar fascia tight and takes impact at the heel." },
      { area: "ballOfFoot", side: "s", why: "Weight sits on the heel and the ball of the foot with little in between." },
      { area: "ankleOutside", side: "s", why: "Riding the outer edge makes the ankle easy to roll." },
      { area: "achilles", side: "s", why: "High arches usually come with a tight calf and Achilles." },
      { area: "shin", side: "s", why: "Less shock is absorbed by the foot, so the shin takes more." },
      { area: "itBand", side: "s", why: "The leg stays turned out and the outer thigh takes tension." },
    ],
    causes: ["Foot build (often runs in families)", "Tight calves and plantar fascia", "Weak peroneals", "Old ankle sprains"],
  },
  footOut: {
    areas: [
      { area: "bigToe", side: "s", why: "A turned-out foot rolls off the inside of the big toe." },
      { area: "arch", side: "s", why: "Pushing off across the foot flattens the arch." },
      { area: "kneeInside", side: "s", why: "The knee bends forward while the foot points out, twisting it." },
      { area: "hipSide", side: "s", why: "Tight outward hip rotators sit behind the hip." },
      { area: "achilles", side: "s", why: "Turning out is often a way around a stiff ankle and tight calf." },
    ],
    causes: ["Tight deep hip rotators (lots of sitting, knees out)", "A stiff ankle or tight calf", "Flat arches", "Hip or shin bone shape", "Habit from sports or shoes"],
  },
  footIn: {
    areas: [
      { area: "kneeFront", side: "s", why: "The whole leg turned in pulls the kneecap off its track." },
      { area: "ankleOutside", side: "s", why: "Landing on the outer edge loads the outer ankle." },
      { area: "hipFront", side: "s", why: "A hip that rests turned in pinches at the front." },
    ],
    causes: ["Thigh or shin bone shape", "Tight TFL and inner thigh", "Weak outward hip rotators and glutes", "Sitting in a W position growing up"],
  },
  kneeOut: {
    areas: [
      { area: "kneeOutside", side: "s", why: "Bowing out loads the outside of the knee." },
      { area: "itBand", side: "s", why: "The outer thigh stays under tension." },
    ],
    causes: ["Bowed-leg build", "Tight outer hip", "Weak inner-thigh muscles", "Feet rolling out"],
  },
};

const other = (s: Side): Side => (s === "left" ? "right" : "left");
const sideIn = (t: string): Side | null => (/\bleft\b/i.test(t) ? "left" : /\bright\b/i.test(t) ? "right" : null);

export interface PainSpot { area: PainArea; side?: Side; name: string; why: string }
export interface FindingEffect { key: string; label: string; severity: FindingInput["severity"]; spots: PainSpot[]; causes: string[] }

/** Possible pain areas and causes for each flagged finding, sides resolved from the finding's own sentence. */
export function effectsFor(findings: FindingInput[]): FindingEffect[] {
  const out: FindingEffect[] = [];
  for (const f of findings) {
    const e = EFFECTS[f.key];
    if (!e || f.severity === "ok") continue;
    const s = sideIn(f.detail) ?? sideIn(f.label);
    const spots: PainSpot[] = [];
    for (const r of e.areas) {
      const side = r.side && s ? (r.side === "s" ? s : other(s)) : undefined;
      if (r.side && !s) continue;
      spots.push({ area: r.area, side, name: side ? `${AREA_NAMES[r.area]}, ${side}` : AREA_NAMES[r.area], why: r.why });
    }
    out.push({ key: f.key, label: f.label, severity: f.severity, spots, causes: e.causes });
  }
  return out;
}

/** Every distinct spot across findings (for the 3D markers). */
export function painSpots(effects: FindingEffect[]): PainSpot[] {
  const seen = new Set<string>();
  const out: PainSpot[] = [];
  for (const e of effects) for (const p of e.spots) {
    const sides: (Side | undefined)[] = p.side ? [p.side] : ["neck", "skullBase", "jaw", "betweenBlades", "lowBack", "siJoint"].includes(p.area) ? [undefined] : ["left", "right"];
    for (const side of sides) {
      const id = `${p.area}-${side ?? "mid"}`;
      if (!seen.has(id)) { seen.add(id); out.push({ ...p, side }); }
    }
  }
  return out;
}

/** Where a pain marker sits on the anatomy model, and the segment it moves with. */
export function painAnchor(area: PainArea, side: Side | undefined, j: Record<string, Vec3>): { seg: string; p: Vec3 } {
  const s = side ?? "left";
  const out = s === "left" ? 1 : -1; // model x points to the person's left
  const mid = (a: Vec3, b: Vec3, t = 0.5): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const off = (p: Vec3, d: Vec3): Vec3 => [p[0] + d[0], p[1] + d[1], p[2] + d[2]];
  const ear = mid(j["ear-left"], j["ear-right"]);
  const x = side ? out : 0;
  switch (area) {
    case "skullBase": return { seg: "head", p: off(ear, [0, -0.02, -0.075]) };
    case "jaw": return { seg: "head", p: off(ear, [0, -0.06, 0.06]) };
    case "neck": return { seg: "neck", p: off(mid(j.c7, ear, 0.45), [x * 0.03, 0, -0.035]) };
    case "shoulderTop": return { seg: `girdle-${s}`, p: off(mid(j[`shoulder-${s}`], j.c7, 0.5), [0, 0.04, -0.01]) };
    case "shoulderFront": return { seg: `girdle-${s}`, p: off(j[`shoulder-${s}`], [-out * 0.01, 0, 0.05]) };
    case "betweenBlades": return { seg: "trunk", p: off(j.c7, [0, -0.13, -0.07]) };
    case "lowBack": return { seg: "trunk", p: off(j.l1, [x * 0.04, -0.06, -0.07]) };
    case "siJoint": return { seg: "pelvis", p: off(mid(j["hip-left"], j["hip-right"]), [x * 0.04, 0.05, -0.1]) };
    case "hipSide": return { seg: `pelvis-${s}`, p: off(j[`hip-${s}`], [out * 0.09, -0.03, 0]) };
    case "hipFront": return { seg: `pelvis-${s}`, p: off(j[`hip-${s}`], [0, 0.01, 0.07]) };
    case "hamstring": return { seg: `thigh-${s}`, p: off(mid(j[`hip-${s}`], j[`knee-${s}`]), [0, 0, -0.07]) };
    case "itBand": return { seg: `thigh-${s}`, p: off(mid(j[`hip-${s}`], j[`knee-${s}`], 0.65), [out * 0.075, 0, 0]) };
    case "kneeFront": return { seg: `thigh-${s}`, p: off(j[`knee-${s}`], [0, 0.01, 0.055]) };
    case "kneeInside": return { seg: `thigh-${s}`, p: off(j[`knee-${s}`], [-out * 0.05, 0, 0]) };
    case "kneeOutside": return { seg: `thigh-${s}`, p: off(j[`knee-${s}`], [out * 0.05, 0, 0]) };
    case "kneeBack": return { seg: `shank-${s}`, p: off(j[`knee-${s}`], [0, -0.02, -0.05]) };
    case "shin": return { seg: `shank-${s}`, p: off(mid(j[`knee-${s}`], j[`ankle-${s}`]), [0, 0, 0.04]) };
    case "heelUnder": return { seg: `foot-${s}`, p: off(j[`heel-${s}`], [0, -0.005, 0.03]) };
    case "achilles": return { seg: `shank-${s}`, p: off(j[`ankle-${s}`], [0, 0.03, -0.05]) };
    case "ankleInside": return { seg: `shank-${s}`, p: off(j[`ankle-${s}`], [-out * 0.035, 0, 0]) };
    case "ankleOutside": return { seg: `shank-${s}`, p: off(j[`ankle-${s}`], [out * 0.04, -0.005, -0.01]) };
    case "bigToe": return { seg: `foot-${s}`, p: off(j[`mtp-${s}`], [-out * 0.035, 0.005, 0.01]) };
    case "ballOfFoot": return { seg: `foot-${s}`, p: off(j[`mtp-${s}`], [0, -0.01, 0]) };
    case "arch": return { seg: `foot-${s}`, p: off(mid(j[`heel-${s}`], j[`toe-${s}`], 0.4), [-out * 0.025, 0.015, 0]) };
  }
}

// ---------- bone offsets ----------

export interface BoneOffset {
  id: string; key: string; label: string;
  value: number; unit: "cm" | "°";
  text: string;
  /** Severity of the matching finding, when there is one. */
  severity?: FindingInput["severity"];
  /** Text for the value when it isn't a plain number (e.g. "22° out", "flat arch"). */
  show?: string;
  /** Scene points: where the bone would sit on the reference body → where yours sits. */
  from: Vec3; to: Vec3;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/**
 * How far your joints sit from the reference body's, after both are scaled to the same size. 0 = the textbook
 * stack. `points` are fused scene points (fuseViews), `neutral` the model joints mapped to landmarks the same way.
 * `cmPerUnit` converts scene units to centimetres for your height (100 when height isn't set).
 */
export function boneOffsets(points: Vec3[], model: Record<string, Vec3>, from: { lateral: string; depth: string }, findings: FindingInput[], cmPerUnit = 100): BoneOffset[] {
  const P = (i: number) => points[i];
  const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const M = (n: string) => model[n];
  const sev = (k: string, side?: Side) => findings.find((f) => f.key === k && (!side || (sideIn(f.detail) ?? sideIn(f.label)) === side))?.severity;
  const out: BoneOffset[] = [];
  const cm = (v: number) => round1(v * cmPerUnit);
  const shP = mid(P(LM.lShoulder), P(LM.rShoulder)), hipP = mid(P(LM.lHip), P(LM.rHip)), ankP = mid(P(LM.lAnkle), P(LM.rAnkle)), earP = mid(P(LM.lEar), P(LM.rEar));
  const shM = mid(M("shoulder-left"), M("shoulder-right")), hipM = mid(M("hip-left"), M("hip-right")), ankM = mid(M("ankle-left"), M("ankle-right")), earM = mid(M("ear-left"), M("ear-right"));
  const fwd = (to: Vec3, dz: number): BoneOffset["from"] => [to[0], to[1], to[2] - dz];

  if (from.depth === "side") {
    const head = (earP[2] - shP[2]) - (earM[2] - shM[2]);
    out.push({ id: "head", key: "forwardHead", label: "Head over shoulders", value: cm(head), unit: "cm", severity: sev("forwardHead"),
      text: Math.abs(cm(head)) < 0.5 ? "Ears stack over the shoulders." : `Ears sit ${Math.abs(cm(head))} cm ${head > 0 ? "forward of" : "behind"} where they'd stack.`, from: fwd(earP, head), to: earP });
    const sh = (shP[2] - hipP[2]) - (shM[2] - hipM[2]);
    out.push({ id: "shoulders", key: "roundedShoulders", label: "Shoulders over hips", value: cm(sh), unit: "cm", severity: sev("roundedShoulders"),
      text: Math.abs(cm(sh)) < 0.5 ? "Shoulders stack over the hips." : `Shoulders sit ${Math.abs(cm(sh))} cm ${sh > 0 ? "forward of" : "behind"} the hips' line.`, from: fwd(shP, sh), to: shP });
    const t = (hipP[1] - ankP[1]) / ((shP[1] - ankP[1]) || 1), tm = (hipM[1] - ankM[1]) / ((shM[1] - ankM[1]) || 1);
    const hip = (hipP[2] - (ankP[2] + (shP[2] - ankP[2]) * t)) - (hipM[2] - (ankM[2] + (shM[2] - ankM[2]) * tm));
    out.push({ id: "hips", key: "hipsForward", label: "Hips on the shoulder–ankle line", value: cm(hip), unit: "cm", severity: sev("hipsForward"),
      text: Math.abs(cm(hip)) < 0.5 ? "Hips sit on the line." : `Hips sit ${Math.abs(cm(hip))} cm ${hip > 0 ? "forward of" : "behind"} the shoulder–ankle line.`, from: fwd(hipP, hip), to: hipP });
  }
  if (from.lateral !== "model") {
    const pairY = (l: number, r: number, ml: string, mr: string) => (P(l)[1] - P(r)[1]) - (M(ml)[1] - M(mr)[1]);
    const shd = pairY(LM.lShoulder, LM.rShoulder, "shoulder-left", "shoulder-right");
    const lowSh: Side = shd < 0 ? "left" : "right";
    const lowShP = P(lowSh === "left" ? LM.lShoulder : LM.rShoulder);
    out.push({ id: "shoulderLevel", key: "shoulderTilt", label: "Shoulder height", value: cm(Math.abs(shd)), unit: "cm", severity: sev("shoulderTilt"),
      text: Math.abs(cm(shd)) < 0.5 ? "Shoulders are level." : `Your ${lowSh} shoulder sits ${Math.abs(cm(shd))} cm lower.`, from: [lowShP[0], lowShP[1] + Math.abs(shd), lowShP[2]], to: lowShP });
    const hd = pairY(LM.lHip, LM.rHip, "hip-left", "hip-right");
    const lowHip: Side = hd < 0 ? "left" : "right";
    const lowHipP = P(lowHip === "left" ? LM.lHip : LM.rHip);
    out.push({ id: "hipLevel", key: "hipTilt", label: "Hip height", value: cm(Math.abs(hd)), unit: "cm", severity: sev("hipTilt"),
      text: Math.abs(cm(hd)) < 0.5 ? "Hips are level." : `Your ${lowHip === "left" ? "right" : "left"} hip sits ${Math.abs(cm(hd))} cm higher.`, from: [lowHipP[0], lowHipP[1] + Math.abs(hd), lowHipP[2]], to: lowHipP });
    const shift = (shP[0] - ankP[0]) - (shM[0] - ankM[0]);
    out.push({ id: "shift", key: "lateralShift", label: "Trunk over the feet", value: cm(Math.abs(shift)), unit: "cm", severity: sev("lateralShift"),
      text: Math.abs(cm(shift)) < 0.5 ? "Trunk is centred over your feet." : `Trunk sits ${Math.abs(cm(shift))} cm toward your ${shift > 0 ? "left" : "right"} foot.`, from: [shP[0] - shift, shP[1], shP[2]], to: shP });
    const tilt = (Math.atan2(P(LM.lEar)[1] - P(LM.rEar)[1], P(LM.lEar)[0] - P(LM.rEar)[0]) - Math.atan2(M("ear-left")[1] - M("ear-right")[1], M("ear-left")[0] - M("ear-right")[0])) * 180 / Math.PI;
    out.push({ id: "headTilt", key: "headTilt", label: "Head tilt", value: round1(Math.abs(tilt)), unit: "°", severity: sev("headTilt"),
      text: Math.abs(tilt) < 0.5 ? "Head sits level." : `Head tilts ${round1(Math.abs(tilt))}° toward your ${tilt > 0 ? "right" : "left"} shoulder.`, from: earP, to: earP });
    for (const s of ["left", "right"] as Side[]) {
      const [h, k, a] = s === "left" ? [LM.lHip, LM.lKnee, LM.lAnkle] : [LM.rHip, LM.rKnee, LM.rAnkle];
      const lineX = (hp: Vec3, kp: Vec3, ap: Vec3) => kp[0] - (hp[0] + (ap[0] - hp[0]) * ((kp[1] - hp[1]) / ((ap[1] - hp[1]) || 1)));
      const outward = s === "left" ? 1 : -1;
      const d = (lineX(P(h), P(k), P(a)) - lineX(M(`hip-${s}`), M(`knee-${s}`), M(`ankle-${s}`))) * outward; // + = bows out
      const kp = P(k);
      out.push({ id: `knee-${s}`, key: d < 0 ? "kneeIn" : "kneeOut", label: `${s === "left" ? "Left" : "Right"} knee over the foot`, value: cm(Math.abs(d)), unit: "cm",
        severity: sev("kneeIn", s) ?? sev("kneeOut", s),
        text: Math.abs(cm(d)) < 0.5 ? "Knee tracks over the foot." : `Knee sits ${Math.abs(cm(d))} cm ${d < 0 ? "inside" : "outside"} the hip–ankle line.`, from: [kp[0] - d * outward, kp[1], kp[2]], to: kp });
    }
  }
  // Feet: turn-out measured from the front or back photo; arch and heel as rated in the feet check.
  for (const f of findings) {
    if (!["footOut", "footIn", "archLow", "archHigh"].includes(f.key)) continue;
    const s = sideIn(f.detail) ?? sideIn(f.label);
    if (!s) continue;
    const value = f.value ?? "";
    const heel = P(s === "left" ? LM.lHeel : LM.rHeel), toe = P(s === "left" ? LM.lFoot : LM.rFoot);
    out.push({ id: `${f.key}-${s}`, key: f.key, label: f.label, value: parseFloat(value) || 0, unit: "°", show: value || f.severity, severity: f.severity, text: f.detail, from: heel, to: f.key.startsWith("foot") ? toe : heel });
  }
  return out;
}

/** Scene units → cm for your height: the fused figure has the model's shoulder height. */
export function cmPerUnit(model: Record<string, Vec3>, heightIn?: number): number {
  if (!heightIn) return 100;
  const shoulderAboveAnkle = (model["shoulder-left"][1] + model["shoulder-right"][1]) / 2 - (model["ankle-left"][1] + model["ankle-right"][1]) / 2;
  // Shoulder height ≈ 0.818 × stature; ankle ≈ 0.039 × stature (anthropometric averages).
  return (100 * heightIn * 0.0254 * (0.818 - 0.039)) / shoulderAboveAnkle;
}
