/**
 * Steady reading (app rule, not from the program): one photo can read a few degrees off from how you really stand
 * (a breath, a shift of weight, the phone a little lower). Taking the same view 2–3 times and keeping the middle
 * reading of each line makes a check repeatable. Audit, Dec 2026: the same back view read a weight shift of 1, 9
 * and 17% on one day; the middle of those three is what gets saved.
 *
 * Rules: docs/barseagle-rules.md, "Posture check: steady reading".
 */
import { CVA_LIMITS } from "./neck";
import { LIMITS, type Finding, type FindingKey, type PostureResult, type Severity, type View } from "./posture";

/** Photos per view the app asks for. Two is allowed; three gives a true middle. */
export const STEADY_SHOTS = 3;

/**
 * How far apart the photos of one line can read before the check says "these varied": at least each line's
 * "slightly off" limit, and only when the photos would also grade the line differently (Dec 9 photo test: small
 * readings either side of zero, all OK, aren't worth another photo).
 */
export const SPREAD_LIMIT: Record<FindingKey, number> = {
  shoulderTilt: LIMITS.shoulderTilt.mild,
  hipTilt: LIMITS.hipTilt.mild,
  headTilt: LIMITS.headTilt.mild,
  lateralShift: LIMITS.lateralShift.mild,
  kneeIn: LIMITS.knee.mild,
  kneeOut: LIMITS.knee.mild,
  forwardHead: 6,
  cva: 4,
  roundedShoulders: LIMITS.roundedShoulders.mild,
  hipsForward: LIMITS.hipsForward.mild,
  kneeHyperextension: LIMITS.kneeHyperextension.mild,
  footOut: 10,
  footIn: 10,
  archLow: Infinity,
  archHigh: Infinity,
};

/** The grade a single signed reading would get on its own, for the "photos disagree" check. */
export function gradeReading(key: FindingKey, n: number): Severity {
  const g = (v: number, l: { mild: number; notable: number }): Severity => (v >= l.notable ? "notable" : v >= l.mild ? "mild" : "ok");
  if (key === "footOut" || key === "footIn") return n >= 0 ? g(n, LIMITS.footOut) : g(-n, LIMITS.footIn);
  if (key === "kneeIn" || key === "kneeOut") return g(Math.abs(n), LIMITS.knee);
  if (key === "archLow" || key === "archHigh") return "ok";
  if (key === "hipTilt") { const s = g(Math.abs(n), LIMITS.hipTilt); return s === "notable" ? "mild" : s; } // posture.ts HIP_TILT_CAPPED
  if (key === "cva") return -n < CVA_LIMITS.notable ? "notable" : -n < CVA_LIMITS.mild ? "mild" : "ok";
  return g(Math.abs(n), LIMITS[key]);
}

/** Unit of each line's number, for the "readings varied by" text. */
export function unitOf(key: FindingKey): string {
  return key === "lateralShift" || key === "roundedShoulders" || key === "hipsForward" ? "%" : "°";
}

/** Front-view knee lines are only listed when off, so a photo without one read that knee as straight (0). */
const ZERO_WHEN_MISSING = (label: string) => /knee$/i.test(label) && label !== "Knees";

export interface SteadyLine {
  label: string;
  key: FindingKey;
  /** Max − min of the signed readings across photos, in the line's unit. */
  spread: number;
  /** Readings per photo (signed), in photo order; null when that photo couldn't measure the line. */
  readings: (number | null)[];
  /** True when the spread is past SPREAD_LIMIT: worth another photo. */
  varied: boolean;
}

export interface Steady {
  /** The combined check: each line is the photo whose reading sits in the middle. */
  result: PostureResult;
  /** Index of the photo to show: the one that gave the middle reading most often. */
  shown: number;
  /** Photos that measured something (photos with no usable lines are left out). */
  used: number;
  lines: SteadyLine[];
  /** Lines whose photos disagree past their limit. */
  varied: SteadyLine[];
}

const rnd = (n: number) => Math.round(n * 10) / 10;

/**
 * Combines several photos of one view. For each line, sorts the photos by their signed reading and keeps the
 * middle one (with two, the one closer to zero: the gentler reading, so one bad photo can't make a problem up).
 * The kept finding is that photo's own, so its number, wording, grade and drawn line always agree.
 */
export function combineShots(shots: PostureResult[]): Steady | null {
  const usable = shots.map((r, i) => ({ r, i })).filter((s) => s.r.findings.length > 0);
  if (!usable.length) return null;
  const view: View = usable[0].r.view;
  if (usable.length === 1) {
    const r = usable[0].r;
    return { result: r, shown: usable[0].i, used: 1, lines: r.findings.filter((f) => f.n != null).map((f) => ({ label: f.label, key: f.key, spread: 0, readings: [f.n!], varied: false })), varied: [] };
  }

  // Every line any photo measured, in the order the first photo lists them.
  const labels: string[] = [];
  for (const s of usable) for (const f of s.r.findings) if (f.n != null && !labels.includes(f.label)) labels.push(f.label);

  const findings: Finding[] = [];
  const lines: SteadyLine[] = [];
  const picks = new Map<number, number>();
  for (const label of labels) {
    const per = usable.map((s) => {
      const f = s.r.findings.find((x) => x.label === label && x.n != null);
      if (f) return { s, f, n: f.n! };
      if (ZERO_WHEN_MISSING(label) && s.r.findings.length) return { s, f: null as Finding | null, n: 0 };
      return null;
    });
    const got = per.filter((p): p is NonNullable<typeof p> => !!p);
    if (!got.length) continue;
    const sorted = [...got].sort((a, b) => a.n - b.n);
    let mid = sorted[(sorted.length - 1) >> 1];
    if (sorted.length % 2 === 0) {
      const hi = sorted[sorted.length >> 1];
      if (Math.abs(hi.n) < Math.abs(mid.n)) mid = hi;
    }
    picks.set(mid.s.i, (picks.get(mid.s.i) ?? 0) + 1);
    if (mid.f) findings.push(mid.f);
    const key = (got.find((g) => g.f)?.f?.key ?? "kneeIn") as FindingKey;
    const spread = rnd(sorted[sorted.length - 1].n - sorted[0].n);
    lines.push({ label, key, spread, readings: per.map((p) => p?.n ?? null), varied: got.length > 1 && spread >= SPREAD_LIMIT[key] && new Set(got.map((g) => gradeReading(key, g.n))).size > 1 });
  }

  // Show the photo that gave the most middle readings (ties: the earliest).
  let shown = usable[0].i, best = -1;
  for (const s of usable) {
    const c = picks.get(s.i) ?? 0;
    if (c > best) { best = c; shown = s.i; }
  }
  const base = shots[shown];
  const tilts = usable.map((s) => s.r.cameraTilt);
  return {
    result: { view, findings, guides: base.guides, warnings: base.warnings, cameraTilt: Math.max(...tilts) },
    shown,
    used: usable.length,
    lines,
    varied: lines.filter((l) => l.varied),
  };
}

/** "Weight shift read 1%, 9% and 17%" — said plainly when photos disagree. */
export function variedText(l: SteadyLine): string {
  const u = unitOf(l.key);
  const vals = l.readings.filter((x): x is number => x != null).map((x) => `${Math.abs(rnd(x))}${u}`);
  const list = vals.length <= 2 ? vals.join(" and ") : `${vals.slice(0, -1).join(", ")} and ${vals[vals.length - 1]}`;
  return `${l.label} read ${list}`;
}
