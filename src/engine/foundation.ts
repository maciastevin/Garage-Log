/**
 * Foundation screen and ladder (Garage Log training philosophy, Dec 2026): evaluate first, correct what the screen
 * finds, then build, then add intensity. Pure functions; the UI shows what these return and never re-implements them.
 *
 * Rules: docs/barseagle-rules.md, "Foundation screen and ladder". Source of the rows and pass bars: the Training
 * Philosophy doc (Galpin's 0/1/3 scoring; pass bars marked "GL standard" are Garage Log's own starting bars).
 */
import type { LogEntry } from "../data/model";
import type { Exercise } from "./types";
import type { Workout, WorkoutLift, WorkoutStepEntry } from "./workout";
import { addDays, formatDay } from "./dates";
import { CHECK_DRILLS, exerciseInfo, movementDrill } from "../data/exerciseLibrary";

export type ScreenScore = 0 | 1 | 3;
export type BodyArea = "upper" | "hips" | "ankles";
/** 1 Evaluate · 2 Correct · 3 Build the base · 4 Add intensity · 5 Specialize. */
export type Stage = 1 | 2 | 3 | 4 | 5;

export const STAGE_LABEL: Record<Stage, string> = { 1: "Evaluate", 2: "Correct", 3: "Build", 4: "Intensity", 5: "Specialize" };
export const AREA_LABEL: Record<BodyArea, string> = { upper: "Upper body", hips: "Hips and legs", ankles: "Ankles and feet" };
export const AREAS: BodyArea[] = ["upper", "hips", "ankles"];

/** Pain above this (0–10) puts the area at Correct. */
export const PAIN_OK = 2;
/** Pain above this during training drops the area back to Correct (and stops the lift). */
export const PAIN_STOP = 3;
/** Days from a screen to the retest of anything at Correct. */
export const RETEST_DAYS = 14;

export interface ScreenItem {
  id: string;
  area: BodyArea;
  kind: "mobility" | "movement";
  name: string;
  /** What it checks, shown small above the name. */
  checks: string;
  how: string;
  /** Where the phone goes for the video. */
  film: string;
  pass: string;
  /** What 1 (minor flaw) looks like for this item. */
  flaw: string;
  /** Drills when it scores 0 or 1. */
  drills: string;
}

export const SCREEN_ITEMS: ScreenItem[] = [
  { id: "overhead", area: "upper", kind: "mobility", name: "Overhead reach", checks: "Shoulder flexion", how: "Back flat on the wall, raise straight arms overhead.", film: "Phone at shoulder height, side on", pass: "Thumbs touch the wall, lower back stays flat", flaw: "Thumbs reach only if the lower back arches", drills: "Active cat stretch, bridge hold, shoulder dislocates" },
  { id: "behind", area: "upper", kind: "mobility", name: "Behind the back", checks: "Shoulder extension", how: "Hold a stick behind you with straight arms and lift it.", film: "Phone at hip height, side on", pass: "Lifts clear of the lower back with no pain", flaw: "Barely clears, or the elbows bend", drills: "Table rocks, thoracic bridge, German hang (start easy)" },
  { id: "wrists", area: "upper", kind: "mobility", name: "Wrists", checks: "Wrist extension", how: "Palms flat, fingers forward, lean the shoulders past the hands.", film: "Phone on the floor, side on", pass: "No pain, elbows locked", flaw: "Elbows bend or the heels of the hands lift", drills: "Daily wrist routine before any push or handstand work" },
  { id: "push", area: "upper", kind: "movement", name: "Push-up", checks: "Movement · push", how: "5 push-ups at 2–3 s down.", film: "Phone on the floor, side on", pass: "No pain, body in one line, chest to the floor", flaw: "Hips sag or pike, or short of the floor", drills: "Incline push-ups at a slow tempo" },
  { id: "pull", area: "upper", kind: "movement", name: "Row or pull-up", checks: "Movement · pull", how: "5 ring rows or pull-ups at 2–3 s down.", film: "Phone at chest height, side on", pass: "No pain, full range, shoulders down", flaw: "Shrugs, kips, or stops short of full range", drills: "Ring rows with feet higher, slow negatives" },
  { id: "hamstrings", area: "hips", kind: "mobility", name: "Hamstrings", checks: "Hip flexion", how: "Straight-leg forward fold.", film: "Phone at hip height, side on", pass: "Fingertips reach the toes with knees locked", flaw: "Reaches the shins, not the toes", drills: "Jefferson curls, single-leg straight-leg deadlifts" },
  { id: "hipflexors", area: "hips", kind: "mobility", name: "Hip flexors", checks: "Hip extension", how: "Half-kneeling lunge, glute squeezed, torso upright.", film: "Phone at hip height, side on", pass: "Back thigh reaches straight with no low-back arch", flaw: "Back thigh stays bent, or the low back arches", drills: "Active lunge, natural leg extensions" },
  { id: "hipswide", area: "hips", kind: "mobility", name: "Hips wide", checks: "Hip adduction", how: "Horse-stance squat hold.", film: "Phone at hip height, facing you", pass: "30 s, thighs near parallel, knees over toes", flaw: "Knees drift in, or above parallel", drills: "Horse squat, straddle ups, seated good mornings" },
  { id: "deepsquat", area: "hips", kind: "mobility", name: "Deep squat hold", checks: "Mobility · squat", how: "Bodyweight squat to full depth, 3 slow reps, then hold 30 s.", film: "Phone at hip height, side on", pass: "30 s, heels down, knees track over toes", flaw: "Heels lift or a knee drifts in; holds 30 s", drills: "Resting squat, pigeon hold, ankle work" },
  { id: "squat", area: "hips", kind: "movement", name: "Squat", checks: "Movement · squat", how: "5 bodyweight squats at 2–3 s down.", film: "Phone at hip height, facing you", pass: "No pain, no knee caving, no hip shift, full range", flaw: "A knee caves or the hips shift", drills: "Box squats at a slow tempo" },
  { id: "hinge", area: "hips", kind: "movement", name: "Hip hinge", checks: "Movement · hinge", how: "5 bodyweight good mornings at 2–3 s down.", film: "Phone at hip height, side on", pass: "No pain, back stays flat, hips go back", flaw: "Back rounds near the bottom", drills: "Dowel hinges against the wall" },
  { id: "lunge", area: "hips", kind: "movement", name: "Lunge", checks: "Movement · lunge", how: "5 reverse lunges each side at 2–3 s down.", film: "Phone at hip height, facing you", pass: "No pain, front knee over the toes, no wobble", flaw: "Front knee drifts in, or you wobble", drills: "Split squats holding a support" },
  { id: "ankle", area: "ankles", kind: "mobility", name: "Knee to wall", checks: "Ankle", how: "Knee to the wall, heel down, each side.", film: "Phone on the floor, side on", pass: "Knee touches the wall with the toes 10 cm (4 in) away", flaw: "Knee reaches the wall only with the toes closer", drills: "Ankle rocks, calf stretch, squat holds" },
];

/** Your own pass marks (Settings → Foundation and testing), by check id; blank text keeps the default. */
export type PassMarks = Partial<Record<string, { pass?: string; flaw?: string }>>;

/** The screen's checks with your pass marks applied. Scores and the ladder read the same 0/1/3 either way. */
export function screenItems(marks: PassMarks = {}): ScreenItem[] {
  return SCREEN_ITEMS.map((i) => {
    const m = marks[i.id];
    return m ? { ...i, pass: m.pass?.trim() || i.pass, flaw: m.flaw?.trim() || i.flaw } : i;
  });
}

export const SCREEN_MAX = SCREEN_ITEMS.length * 3;
export const MOBILITY_MAX = SCREEN_ITEMS.filter((i) => i.kind === "mobility").length * 3;

export const SCORE_TEXT: Record<ScreenScore, { title: string; detail: (item: ScreenItem) => string }> = {
  3: { title: "Clean", detail: (i) => i.pass },
  1: { title: "Minor flaw", detail: (i) => i.flaw },
  0: { title: "Pain or can't do it", detail: () => "Stop. This area starts at Correct" },
};

/** Pain map sites and the area each belongs to. */
export const PAIN_SITES: { id: string; label: string; area: BodyArea }[] = [
  { id: "neck", label: "Neck", area: "upper" },
  { id: "shoulders", label: "Shoulders", area: "upper" },
  { id: "elbows", label: "Elbows", area: "upper" },
  { id: "wrists", label: "Wrists", area: "upper" },
  { id: "upperback", label: "Upper back", area: "upper" },
  { id: "lowerback", label: "Lower back", area: "hips" },
  { id: "hips", label: "Hips", area: "hips" },
  { id: "knees", label: "Knees", area: "hips" },
  { id: "feet", label: "Ankles and feet", area: "ankles" },
];

export interface ScreenData {
  scores: Partial<Record<string, ScreenScore>>;
  /** Pain map 0–10 per site; missing = not rated (treated as 0). */
  pain?: Partial<Record<string, number>>;
  /** A retest scores only some items; the rest carry over from earlier screens. */
  retest?: boolean;
}

/**
 * A pain map with every site rated (page review, Dec 17, Start fix 1): unrated sites are 0. Screens and retests
 * save the whole map, so "No pain anywhere" at a retest clears pain an earlier screen recorded.
 */
export function fullPainMap(pain: Partial<Record<string, number>>): Record<string, number> {
  return Object.fromEntries(PAIN_SITES.map((p) => [p.id, pain[p.id] ?? 0]));
}

/** Screen logs on or before `today`, oldest first. */
function screens(logs: LogEntry[], today: string): LogEntry[] {
  return logs
    .filter((l) => l.kind === "screen" && l.screen && l.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

export interface CurrentScreen {
  scores: Partial<Record<string, ScreenScore>>;
  /** Date each item was last scored. */
  scoredOn: Partial<Record<string, string>>;
  pain: Partial<Record<string, number>>;
  /** Date each pain site was last rated. */
  painOn: Partial<Record<string, string>>;
  /** Date of the first full screen (null = never screened). */
  firstOn: string | null;
  /** Date of the latest screen or retest. */
  lastOn: string | null;
}

/** The newest score per item across the full screen and later retests, and the latest pain map. */
export function currentScreen(logs: LogEntry[], today: string): CurrentScreen {
  const out: CurrentScreen = { scores: {}, scoredOn: {}, pain: {}, painOn: {}, firstOn: null, lastOn: null };
  for (const l of screens(logs, today)) {
    const s = l.screen!;
    if (!s.retest && !out.firstOn) out.firstOn = l.date;
    for (const [id, v] of Object.entries(s.scores)) {
      if (v == null) continue;
      out.scores[id] = v;
      out.scoredOn[id] = l.date;
    }
    if (s.pain) {
      out.pain = { ...out.pain, ...s.pain };
      for (const id of Object.keys(s.pain)) out.painOn[id] = l.date;
    }
    out.lastOn = l.date;
  }
  return out;
}

export interface ScreenTotals {
  score: number;
  max: number;
  mobility: number;
  mobilityMax: number;
  clean: number;
  minor: number;
  stops: number;
  scored: number;
  /** Highest pain on the map. */
  maxPain: number;
}

export function screenTotals(scores: Partial<Record<string, ScreenScore>>, pain: Partial<Record<string, number>> = {}): ScreenTotals {
  let score = 0, mobility = 0, clean = 0, minor = 0, stops = 0, scored = 0;
  for (const i of SCREEN_ITEMS) {
    const v = scores[i.id];
    if (v == null) continue;
    scored++;
    score += v;
    if (i.kind === "mobility") mobility += v;
    if (v === 3) clean++;
    else if (v === 1) minor++;
    else stops++;
  }
  const maxPain = Math.max(0, ...Object.values(pain).map((p) => p ?? 0));
  return { score, max: SCREEN_MAX, mobility, mobilityMax: MOBILITY_MAX, clean, minor, stops, scored, maxPain };
}

/** Upper-body gates from the program: 15 pull-ups + 20 dips → weighted (Intensity); +20 kg × 10 pull-ups and +40 kg × 10 dips → Specialize. */
export interface UpperGates {
  /** Pull-ups and dips have both moved to the 2-Set Method (or tested 15 / 20). */
  intensity: boolean;
  specialize: boolean;
  pullups: number | null;
  dips: number | null;
}

export function upperGates(exercises: Exercise[]): UpperGates {
  const pull = exercises.find((e) => e.isPullup) ?? exercises.find((e) => e.id === "pullups");
  const dips = exercises.find((e) => e.id === "dips");
  const passed = (e: Exercise | undefined, reps: number) =>
    !!e && (e.state.method === "two-set" || (e.state.testedMax ?? 0) >= reps);
  const heavy = (e: Exercise | undefined, kg: number) => !!e && e.state.method === "two-set" && (e.state.weightKg ?? 0) >= kg;
  const max = (e: Exercise | undefined) => (e?.state.method === "bodyweight" ? e.state.testedMax : null);
  return {
    intensity: passed(pull, 15) && passed(dips, 20),
    specialize: heavy(pull, 20) && heavy(dips, 40),
    pullups: max(pull),
    dips: max(dips),
  };
}

export interface AreaResult {
  area: BodyArea;
  label: string;
  stage: Stage;
  items: { item: ScreenItem; score: ScreenScore | null; on?: string }[];
  /** Pain sites in this area above PAIN_OK. */
  painful: { id: string; label: string; value: number }[];
  /** Flagged feet from the posture check (ankles only). */
  feetFlag: boolean;
  /** Why this stage, in one line. */
  why: string;
  /** What training looks like at this stage. */
  rule: string;
  /** Drills for items scoring 0 or 1 (and flagged feet), one line each. */
  drills: string[];
  /** Retest date for an area at Correct (YYYY-MM-DD). */
  retestOn: string | null;
  /** True when a training pain above PAIN_STOP pulled the area back. */
  droppedBack: boolean;
}

const RULES: Record<BodyArea, Record<Stage, string>> = {
  upper: {
    1: "Easy sessions only until the screen is done.",
    2: "Pushing and pulling stay at an easier step and a slow tempo. Shoulder and wrist drills join every warm-up.",
    3: "Bodyweight Method until 15 pull-ups and 20 dips, then weighted.",
    4: "2-Set Method: weighted pull-ups and dips toward +20 kg × 10 and +40 kg × 10.",
    5: "Skills and heavy strength work open up.",
  },
  hips: {
    1: "Easy sessions only until the screen is done.",
    2: "Squats and lunges stay bodyweight at a slow tempo. Hip and hamstring drills join every warm-up.",
    3: "Legs build with full range first; load goes on while the screen stays clean.",
    4: "Heavier leg work, jumps and sprints.",
    5: "Event-specific leg work.",
  },
  ankles: {
    1: "Easy sessions only until the screen is done.",
    2: "Ankle rocks and short-foot drills daily. Runs stay easy until the retest.",
    3: "Runs and jumps build a little each week.",
    4: "Faster runs, hills and plyometrics.",
    5: "Event-specific running.",
  },
};

export interface LadderOptions {
  exercises?: Exercise[];
  /** Feet flagged by the latest posture feet check (low or flat arch, heel in or out). */
  feetFlag?: boolean;
  /** Highest pain per area logged in training since the last screen (0–10). */
  trainingPain?: Partial<Record<BodyArea, number>>;
}

/**
 * Each area's stage:
 * - Not every item scored → Evaluate.
 * - Any item at 0 or 1, pain above 2/10 in the area, flagged feet (ankles), or training pain above 3/10 → Correct.
 * - Otherwise Build. Upper body moves on by the program's gates (Intensity, Specialize); hips and ankles have no
 *   gate yet and stay at Build.
 */
export function areaResult(area: BodyArea, cur: CurrentScreen, opts: LadderOptions = {}): AreaResult {
  const items = SCREEN_ITEMS.filter((i) => i.area === area).map((item) => ({ item, score: cur.scores[item.id] ?? null, on: cur.scoredOn[item.id] }));
  const painful = PAIN_SITES.filter((p) => p.area === area && (cur.pain[p.id] ?? 0) > PAIN_OK).map((p) => ({ id: p.id, label: p.label, value: cur.pain[p.id]! }));
  const feetFlag = area === "ankles" && !!opts.feetFlag;
  const droppedBack = (opts.trainingPain?.[area] ?? 0) > PAIN_STOP;
  const weak = items.filter((x) => x.score != null && x.score < 3);
  const drills = weak.map((x) => `${x.item.name}: ${x.item.drills}`);
  if (feetFlag) drills.push("Arches: short-foot drills, toe yoga, calf raises");

  let stage: Stage;
  let why: string;
  if (items.some((x) => x.score == null)) {
    stage = 1;
    why = "Not screened yet";
  } else if (weak.length || painful.length || feetFlag || droppedBack) {
    stage = 2;
    const reasons = [
      ...weak.map((x) => `${x.item.name.toLowerCase()} ${x.score === 0 ? "stopped" : "minor flaw"}`),
      ...painful.map((p) => `${p.label.toLowerCase()} pain ${p.value}/10`),
      ...(feetFlag ? ["arches flagged"] : []),
      ...(droppedBack ? [`training pain above ${PAIN_STOP}/10`] : []),
    ];
    why = reasons.join(" · ");
  } else {
    stage = 3;
    why = "All clean, no pain";
    if (area === "upper" && opts.exercises) {
      const g = upperGates(opts.exercises);
      if (g.specialize) {
        stage = 5;
        why = "Past +20 kg pull-ups and +40 kg dips";
      } else if (g.intensity) {
        stage = 4;
        why = "Past 15 pull-ups and 20 dips";
      }
    }
  }
  // The next retest is dated from the area's latest look: a scored item or a pain rating for one of its sites.
  const looks = [...items.map((x) => x.on), ...PAIN_SITES.filter((p) => p.area === area).map((p) => cur.painOn?.[p.id])];
  const last = looks.reduce<string | null>((m, d) => (d && (!m || d > m) ? d : m), null);
  const retestOn = stage === 2 && last ? addDays(last, RETEST_DAYS) : null;
  return { area, label: AREA_LABEL[area], stage, items, painful, feetFlag, why, rule: RULES[area][stage], drills, retestOn, droppedBack };
}

export interface Ladder {
  screened: boolean;
  /** Every item has a score (no gaps). */
  complete: boolean;
  totals: ScreenTotals;
  areas: AreaResult[];
  /** The lowest area stage: where the person as a whole stands. */
  overall: Stage;
  /** Earliest retest due, if any area is at Correct. */
  nextRetest: string | null;
  firstOn: string | null;
  lastOn: string | null;
  /** Any pain above PAIN_STOP on the map → suggest a physical therapist if it lasts past 2 weeks. */
  seePt: boolean;
}

export function ladder(logs: LogEntry[], today: string, opts: LadderOptions = {}): Ladder {
  const cur = currentScreen(logs, today);
  const areas = AREAS.map((a) => areaResult(a, cur, opts));
  const totals = screenTotals(cur.scores, cur.pain);
  const retests = areas.map((a) => a.retestOn).filter((d): d is string => !!d).sort();
  return {
    screened: cur.lastOn != null,
    complete: totals.scored === SCREEN_ITEMS.length,
    totals,
    areas,
    overall: Math.min(...areas.map((a) => a.stage)) as Stage,
    nextRetest: retests[0] ?? null,
    firstOn: cur.firstOn,
    lastOn: cur.lastOn,
    seePt: totals.maxPain > PAIN_STOP,
  };
}

/** Settings' line for an area (page review, Dec 18): "Hips and legs · Correct · retest due" / "· retest Dec 19". */
export function areaRungLine(a: Pick<AreaResult, "label" | "stage" | "retestOn"> & Partial<Pick<AreaResult, "items" | "painful" | "feetFlag">>, today: string): string {
  const retest = a.retestOn ? (a.retestOn <= today ? " · retest due" : ` · retest ${formatDay(a.retestOn, false)}`) : "";
  // What holds it there, as Learn says it (page review, Dec 19): "Deep squat 1 · Knees 3/10".
  const low = (a.items ?? []).filter((x) => x.score === 0 || x.score === 1).map((x) => `${x.item.name.replace(/ hold$/, "")} ${x.score}`);
  const pain = (a.painful ?? []).map((p) => `${p.label} ${p.value}/10`);
  const why = [...low, ...pain, ...(a.feetFlag ? ["Feet flagged"] : [])];
  return `${a.label} · ${STAGE_LABEL[a.stage]}${retest}${why.length ? ` · ${why.join(" · ")}` : ""}`;
}

/** Settings' closed Foundation and testing hint (page review, Dec 19): the due area, else the last screen. */
export function foundationHint(l: Ladder, today: string): string {
  if (!l.screened) return "Not screened yet · screen each block, test week";
  const due = l.areas.filter((a) => a.retestOn && a.retestOn <= today);
  if (due.length) return `${due.map((a) => a.label).join(" and ")} · retest due`;
  return `Last screen ${formatDay(l.lastOn!, false)} · screen each block, test week`;
}

/** What a retest covers, for its button: "3 checks", or "pain map" when only pain holds areas at Correct. */
export function retestScope(l: Ladder, marks: PassMarks = {}): string {
  const n = retestItems(l, marks).length;
  return n ? `${n} ${n === 1 ? "check" : "checks"} + pain map` : "pain map";
}

/** Items to rescore at a retest: those below 3 in areas at Correct. */
export function retestItems(l: Ladder, marks: PassMarks = {}): ScreenItem[] {
  const ids = new Set(l.areas.filter((a) => a.stage === 2).flatMap((a) => a.items.filter((x) => x.score != null && x.score < 3).map((x) => x.item.id)));
  return screenItems(marks).filter((i) => ids.has(i.id));
}

/** Feet flag from the latest feet posture check: any arch low/flat or heel not straight. */
export function feetFlagged(logs: LogEntry[], today: string): boolean {
  const feet = logs
    .filter((l) => l.kind === "posture" && l.posture?.view === "feet" && l.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0];
  const f = feet?.posture?.feet;
  if (!f) return false;
  return [f.left, f.right].some((s) => s.arch === "flat" || s.arch === "low" || s.heel !== "straight");
}

/** One line for the screen log in Log and the backup sheet. */
export function screenSummary(s: ScreenData): string {
  const t = screenTotals(s.scores, s.pain);
  const head = s.retest ? `Retest ${t.score}/${t.scored * 3}` : `Foundation screen ${t.score}/${SCREEN_MAX}`;
  return `${head} · ${t.clean} clean · ${t.minor} minor · ${t.stops} stops${t.maxPain ? ` · pain up to ${t.maxPain}/10` : " · no pain"}`;
}

// ---------- The ladder applied to training (philosophy rebuild stage 3) ----------

/** Which area a lift loads: the library's area when it has one (calf raises → ankles), else leg lifts load hips and legs and everything else the upper body. */
export function liftArea(ex: { id?: string; movement: Exercise["movement"] } | undefined): BodyArea {
  const lib = ex?.id ? exerciseInfo(ex.id) : undefined;
  if (lib) return lib.area;
  return ex?.movement === "legs" ? "hips" : "upper";
}

/** At most this many Correct drills start a workout's warm-up (about 5 minutes). */
export const CORRECT_DRILLS = 3;

export interface CorrectDrill {
  id: string;
  name: string;
  /** Before training: pulses or slow reps, never long holds. */
  target: string;
  area: BodyArea;
  /** Library entry for its How sheet. */
  libraryId?: string;
  /** After training: the loaded holds (mobility drills only). */
  after?: string;
}

/**
 * The drills for areas at Correct, weakest check first: the best drill for each weak check (library CHECK_DRILLS),
 * the screen's movement drill for a movement check, and the short-foot drill for flagged arches. Mobility is pulsed
 * before training and held after it (program warm-up rule + loaded mobility routine).
 */
export function correctDrills(l: Ladder): CorrectDrill[] {
  const out: CorrectDrill[] = [];
  const mobility = (checkId: string, area: BodyArea) => {
    const lib = exerciseInfo(CHECK_DRILLS[checkId]?.[0] ?? "");
    if (!lib) return;
    out.push({ id: `fd-${checkId}`, name: `Correct: ${lib.name}`, target: lib.dose?.before ?? "3 × 5 pulses", area, libraryId: lib.id, after: lib.dose?.after });
  };
  for (const a of l.areas.filter((x) => x.stage === 2)) {
    const weak = a.items.filter((x) => x.score != null && x.score < 3).sort((x, y) => (x.score ?? 0) - (y.score ?? 0));
    for (const x of weak) {
      if (x.item.kind === "mobility") mobility(x.item.id, a.area);
      else {
        const m = movementDrill(x.item.id);
        if (m) out.push({ id: `fd-${x.item.id}`, name: m.name, target: m.target, area: a.area, libraryId: m.libraryId });
      }
    }
    if (a.feetFlag) mobility("arches", a.area);
  }
  return out.slice(0, CORRECT_DRILLS);
}

const GATE_WHY: Record<BodyArea, string> = {
  upper: "Upper body is at Correct: an easier step and 3 s down, no grinding. Your working numbers stay where they are.",
  hips: "Hips and legs are at Correct: bodyweight, 3 s down, full range. Your working weight stays where it is.",
  ankles: "Ankles and feet are at Correct: keep it easy.",
};

/**
 * Applies the ladder to a workout (only once screened):
 * - Correct drills start the warm-up.
 * - Lifts loading an area at Correct become lighter days ("light", so progression never moves): bodyweight for
 *   legs (2-Set weights go to 0), one rep fewer per set for Bodyweight Method lifts.
 */
/** Page review (Dec 18): an automatic max test before any foundation check is held — practice only, no working sets. */
export const TEST_WAITS = "Do the foundation check first: this max test waits for it, so today's set is practice and sets no working sets.";

export function withLadder(w: Workout, l: Ladder, exercises: Exercise[]): Workout {
  if (!l.screened) {
    // No automatic max test before a screen (Training Philosophy: test before train, evaluate before test).
    return { ...w, blocks: w.blocks.map((b) => (b.type === "lift" && b.kind === "test" && !b.light ? { ...b, light: { why: TEST_WAITS } } : b)) };
  }
  const have = new Set(w.blocks.map((b) => (b.type === "step" ? b.id : "")));
  const picked = correctDrills(l);
  const drills: WorkoutStepEntry[] = picked
    .filter((d) => !have.has(d.id))
    .map((d) => ({ type: "step", id: d.id, name: d.name, section: "warmup", target: d.target, done: false, ...(d.libraryId ? { libraryId: d.libraryId } : {}) }));
  // The loaded holds go after training (mobility drills only).
  const holds: WorkoutStepEntry[] = picked
    .filter((d) => d.after && !have.has(`${d.id}-hold`))
    .map((d) => ({ type: "step", id: `${d.id}-hold`, name: `${d.name.replace(/^Correct: /, "Correct holds: ")}`, section: "finish", target: d.after, done: false, ...(d.libraryId ? { libraryId: d.libraryId } : {}) }));
  const stage = (a: BodyArea) => l.areas.find((x) => x.area === a)!.stage;
  const blocks = w.blocks.map((b) => {
    if (b.type !== "lift" || b.kind === "test" || b.light) return b;
    const area = liftArea(exercises.find((e) => e.id === b.exerciseId));
    if (stage(area) !== 2) return b;
    return lighten(b, area, GATE_WHY[area]);
  });
  return { ...w, blocks: [...drills, ...blocks, ...holds] };
}

/** A lighter day for one lift ("light", so progression never moves): bodyweight legs, one rep fewer for Bodyweight Method. */
function lighten(b: WorkoutLift, area: BodyArea, why: string): WorkoutLift {
  // Bodyweight legs need no loaded warm-up sets.
  const kept = b.method === "two-set" && area === "hips" ? b.sets.filter((s) => s.done || (s.tag !== "warmup" && s.tag !== "ramp")) : b.sets;
  const sets = kept.map((s) => {
    if (s.done || (s.tag !== "work" && s.tag !== "extra")) return s;
    if (b.method === "two-set") return area === "hips" ? { ...s, weightKg: 0 } : s;
    return s.targetReps != null ? { ...s, targetReps: Math.max(1, s.targetReps - 1) } : s;
  });
  return { ...b, sets, light: { why } };
}

/** Pain logged during a lift (0–10). Above PAIN_STOP the lift stops and its area drops back to Correct. */
export function liftPain(b: WorkoutLift, score: number): WorkoutLift {
  if (score > PAIN_STOP) {
    return { ...b, pain: score, light: { why: `Pain ${score}/10: stop this lift. Its area moves back to Correct until a retest passes.` } };
  }
  return { ...b, pain: score };
}

/** Highest pain per area logged in finished workouts after the last screen (the ladder's drop-back input). */
export function trainingPain(workouts: Workout[], exercises: Exercise[], since: string | null, today: string): Partial<Record<BodyArea, number>> {
  const out: Partial<Record<BodyArea, number>> = {};
  for (const w of workouts) {
    if (w.status !== "finished" || w.date > today || (since && w.date < since)) continue;
    for (const b of w.blocks) {
      if (b.type !== "lift" || !b.pain) continue;
      const a = liftArea(exercises.find((e) => e.id === b.exerciseId));
      out[a] = Math.max(out[a] ?? 0, b.pain);
    }
  }
  return out;
}

// ---------- "Any pain now?" at the finish → the next session (page review, Dec 17) ----------

/** Pain after a session carries to the next one for at most this many days; longer is one for a physical therapist. */
export const AFTER_PAIN_DAYS = 14;

/** Whether a lift loads an area: legs load hips, knees and feet; everything else the upper body. */
export function loadsArea(ex: Pick<Exercise, "movement"> | undefined, area: BodyArea): boolean {
  return area === "upper" ? liftArea(ex) === "upper" : ex?.movement === "legs";
}

export interface AfterPain {
  area: BodyArea;
  site: string;
  /** The site's label, lower case ("hips", "lower back"). */
  where: string;
  score: number;
  date: string;
  title: string;
  /** "Pain 5/10 at hips after Legs on Dec 16: …" */
  why: string;
}

/**
 * Pain above PAIN_STOP given at a finish ("Any pain now?" → Niggle or Pain, where, 0–10) lightens the next session
 * that loads that area: the newest such answer per area within AFTER_PAIN_DAYS, until a later finished workout has
 * loaded the area. Pure; Start workout applies it with `withAfterPain`, readiness and Log show `why`.
 */
export function afterPainCarry(workouts: Workout[], exercises: Exercise[], today: string): AfterPain[] {
  const from = addDays(today, -AFTER_PAIN_DAYS);
  const done = workouts.filter((w) => w.status === "finished" && w.date <= today);
  const at = (w: Workout) => `${w.date}|${w.finishedAt ?? w.startedAt}`;
  const out = new Map<BodyArea, AfterPain>();
  for (const w of [...done].sort((a, b) => at(b).localeCompare(at(a)))) {
    if (w.date < from || (w.afterPain !== "niggle" && w.afterPain !== "pain") || (w.afterPainScore ?? 0) <= PAIN_STOP) continue;
    const site = PAIN_SITES.find((p) => p.id === w.afterPainSite);
    if (!site || out.has(site.area)) continue;
    const loadedSince = done.some((x) => x.id !== w.id && at(x) > at(w) && x.blocks.some((b) => b.type === "lift" && b.sets.some((s) => s.done) && loadsArea(exercises.find((e) => e.id === b.exerciseId), site.area)));
    if (loadedSince) continue;
    const where = site.label.toLowerCase();
    out.set(site.area, {
      area: site.area,
      site: site.id,
      where,
      score: w.afterPainScore!,
      date: w.date,
      title: w.title,
      why: `Pain ${w.afterPainScore}/10 at ${where} after ${w.title} on ${formatDay(w.date, false)}: lighter today, 3 s down, full range. Stop if it goes above ${PAIN_STOP}/10.`,
    });
  }
  return [...out.values()];
}

/** The finish answer as one Log line ("Pain after: hips 5/10 · the next session that loads it opens lighter"), or null. */
export function afterPainLine(w: Pick<Workout, "afterPain" | "afterPainSite" | "afterPainScore">): string | null {
  if (w.afterPain !== "niggle" && w.afterPain !== "pain") return null;
  const site = PAIN_SITES.find((p) => p.id === w.afterPainSite)?.label.toLowerCase();
  const head = `${w.afterPain === "pain" ? "Pain" : "Niggle"} after${site ? `: ${site}` : ""}${w.afterPainScore != null ? ` ${w.afterPainScore}/10` : ""}`;
  return site && (w.afterPainScore ?? 0) > PAIN_STOP ? `${head} · the next session that loads it opens lighter` : head;
}

/** Lifts loading an area with pain carried from the last finish become lighter days, the same way the ladder lightens them. */
export function withAfterPain(w: Workout, carry: AfterPain[], exercises: Exercise[]): Workout {
  if (!carry.length) return w;
  const blocks = w.blocks.map((b) => {
    if (b.type !== "lift" || b.kind === "test" || b.light) return b;
    const ex = exercises.find((e) => e.id === b.exerciseId);
    const c = carry.find((x) => loadsArea(ex, x.area));
    return c ? lighten(b, ex?.movement === "legs" ? "hips" : "upper", c.why) : b;
  });
  return { ...w, blocks };
}

// ---------- Posture findings → the ladder (F2) ----------

/** Which area each posture finding belongs to. */
export const FINDING_AREA: Record<string, BodyArea> = {
  shoulderTilt: "upper", headTilt: "upper", forwardHead: "upper", cva: "upper", roundedShoulders: "upper",
  hipTilt: "hips", lateralShift: "hips", kneeIn: "hips", kneeOut: "hips", hipsForward: "hips", kneeHyperextension: "hips",
  footOut: "ankles", footIn: "ankles", archLow: "ankles", archHigh: "ankles",
};

export interface PostureLink {
  area: BodyArea;
  label: string;
  stage: Stage;
  findings: string[];
  /** One line on what the findings change. */
  line: string;
  /** The area's retest date when it's at Correct (YYYY-MM-DD). */
  retestOn: string | null;
}

/**
 * F2 "What this changes": flagged posture findings grouped by area, with what that means on the ladder. Posture
 * is screening, so findings never move an area by themselves (flagged arches aside, which cap ankles at Correct);
 * they add drills and say which retest will show whether they're fixed.
 */
export function postureLinks(findings: { key: string; label: string; severity: "ok" | "mild" | "notable" }[], l: Ladder): PostureLink[] {
  const out: PostureLink[] = [];
  for (const area of AREAS) {
    const fs = findings.filter((f) => f.severity !== "ok" && FINDING_AREA[f.key] === area);
    if (!fs.length) continue;
    const a = l.areas.find((x) => x.area === area)!;
    const n = fs.length === 1 ? "This finding points" : `These ${fs.length} findings point`;
    let line: string;
    if (!l.screened) line = `${n} to ${a.label.toLowerCase()}. The foundation screen checks that area properly; until then the drills join your warm-up if posture warm-up is on.`;
    else if (a.stage === 2) line = `${n} to ${a.label.toLowerCase()}, already at Correct. Their drills join the Correct work until the retest; check posture again then.`;
    else line = `${n} to ${a.label.toLowerCase()}, which passed the screen (${STAGE_LABEL[a.stage]}). Training stays as it is; the drills join your warm-up if posture warm-up is on, and the next screen rechecks it.`;
    out.push({ area, label: a.label, stage: a.stage, findings: fs.map((f) => f.label), line, retestOn: a.retestOn });
  }
  return out;
}

/**
 * Learn's area card (page review, Dec 17, Learn fix 1): what holds an area at Correct, in the person's own results —
 * "Deep squat scored 1 · Knees 4/10 · Feet flagged". Empty when nothing is flagged.
 */
export function areaFindings(a: AreaResult): string {
  const low = a.items.filter((x) => x.score === 0 || x.score === 1).map((x) => `${x.item.name.replace(/ hold$/, "")} scored ${x.score}`);
  const pain = a.painful.map((p) => `${p.label} ${p.value}/10`);
  return [...low, ...pain, ...(a.feetFlag ? ["Feet flagged"] : [])].join(" · ");
}

/** An area at Correct: its retest, "Retest due Dec 22", or "Retest now" once the date has come. */
export function retestStatus(a: AreaResult, today: string): { due: boolean; text: string } | null {
  if (a.stage !== 2 || !a.retestOn) return null;
  return a.retestOn <= today ? { due: true, text: "Retest now" } : { due: false, text: `Retest due ${formatDay(a.retestOn, false)}` };
}

export interface PostureRow {
  view: "front" | "back" | "side" | "feet";
  date: string;
  /** "Hips level", or "Nothing stood out" for a view with nothing flagged. */
  label: string;
  value: string;
  severity: "ok" | "mild" | "notable";
  /** The flagged finding's area and rung: "Hips and legs · Correct" (just the area before the first screen). */
  area: string | null;
}

/**
 * Body's posture card (page review, Dec 17, D3): the latest check of each view as rows, each flagged finding with
 * its area's rung, and the next check `recheckDays` after the oldest of those checks (Tevin, Dec 21: 14 days).
 */
export function postureCard(logs: LogEntry[], l: Ladder, today: string, recheckDays: number): { rows: PostureRow[]; nextOn: string | null } {
  const latest = new Map<string, LogEntry>();
  for (const x of logs
    .filter((x) => x.kind === "posture" && x.posture && x.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)))
    if (!latest.has(x.posture!.view)) latest.set(x.posture!.view, x);
  const rows: PostureRow[] = [];
  for (const v of ["front", "side", "back", "feet"] as const) {
    const x = latest.get(v);
    if (!x) continue;
    const off = x.posture!.findings.filter((f) => f.severity !== "ok");
    if (!off.length) rows.push({ view: v, date: x.date, label: "Nothing stood out", value: "", severity: "ok", area: null });
    for (const f of off) {
      const a = FINDING_AREA[f.key] ? l.areas.find((y) => y.area === FINDING_AREA[f.key]) : undefined;
      rows.push({ view: v, date: x.date, label: f.label, value: f.value, severity: f.severity, area: a ? (l.screened ? `${a.label} · ${STAGE_LABEL[a.stage]}` : a.label) : null });
    }
  }
  const oldest = [...latest.values()].map((x) => x.date).sort()[0];
  return { rows, nextOn: oldest ? addDays(oldest, recheckDays) : null };
}
