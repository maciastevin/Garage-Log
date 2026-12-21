import type { Quality } from "../engine/qualities";
import type { Exercise, Method, SessionKind, SetResult } from "../engine/types";

/** Collections in the shared database (same shape the Garage Log dashboard used). */
export const COLLECTIONS = ["items", "requests", "activity", "exercises", "logs", "settings", "foods", "lessons", "goals", "workouts", "garmin", "recovery"] as const;
export type CollectionName = (typeof COLLECTIONS)[number];

export type Area = "Strength" | "Run" | "Morning" | "Mobility" | "Review" | "Race" | "Plan" | "App";
export type ItemKind = "session" | "phase" | "milestone" | "task";
export type Status = "todo" | "doing" | "done" | "skipped";

/** A plan entry: a session, phase, milestone or task. */
export interface PlanItem {
  id: string;
  title: string;
  kind: ItemKind;
  area: Area;
  /** YYYY-MM-DD */
  start: string;
  /** YYYY-MM-DD */
  end: string;
  status: Status;
  owner: "me" | "claude";
  detail: string;
  /** Workout log text, readable by Claude. */
  results: string;
  doneAt?: string;
  updatedAt?: string;
  updatedBy?: string;
  /** Optional explicit exercise ids for a strength session. */
  exercises?: string[];
  /** Training qualities (GL-1). Missing = derived from exercises or the area. */
  qualities?: Quality[];
  /** Planned minutes (PL-2). Missing = a default by area. */
  minutes?: number;
  /** TD-3: where a strength session happens; picks each exercise's garage or gym version. */
  location?: "garage" | "gym";
  /** Phase: target share of minutes per quality, in percent (PL-2). */
  targetMix?: Partial<Record<Quality, number>>;
  /** Race milestone: distance in miles (PR-2). */
  distanceMi?: number;
  /** Start workout: the session's routine steps by section (Claude writes these from the plan). */
  steps?: Step[];
  /** Set when "Change program" skipped this session, so switching back restores it. */
  skippedBy?: "program" | null;
  /** Multi-day routine: days skipped one at a time ("Skip Mon only"), so one tap never skips the whole block. */
  skippedDays?: string[];
}

/** One routine step: "20 squats", "dead hang 20–30 s", "Cat-cows × 10". */
export interface Step {
  id: string;
  name: string;
  section: "warmup" | "main" | "finish";
  /** Shown target, e.g. "8/side", "3 rounds". */
  target?: string;
  /** For holds: a timer length. */
  seconds?: number;
  /** Added from Today with "+ Add exercise" (sets × reps); listed under the lifts on Today. */
  added?: boolean;
}

/** PR-4 / ST-2: a goal with its measure, target and date. */
export interface Goal {
  id: string;
  title: string;
  measure: "pullups-max" | "dips-max" | "pushups-max" | "bodyfat" | "weight" | "longest-run" | "manual";
  target: number;
  /** Value when the goal was set (for lower-is-better goals). */
  start?: number;
  /** For manual goals. */
  current?: number;
  unit?: string;
  date?: string;
  status: "active" | "done" | "retired";
  createdAt?: string;
}

export interface ClaudeRequest {
  id: string;
  text: string;
  status: "open" | "working" | "done";
  createdAt: string;
  reply?: string;
}

export interface ActivityEntry {
  id: string;
  at: string;
  who: string;
  text: string;
}

/** readiness: the morning check (R4) · benchmark: a test result (R2) · checkin: the weekly check-in decision (R5). */
export type LogKind = "strength" | "run" | "mobility" | "weigh-in" | "meal" | "photo-set" | "readiness" | "benchmark" | "checkin" | "posture" | "screen";

export interface LogEntry {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  kind: LogKind;
  createdAt: string;
  source: "app" | "garmin" | "claude";
  /** Plan item this log completes, if any. */
  itemId?: string;
  title?: string;
  note?: string;
  // strength
  exerciseId?: string;
  exerciseName?: string;
  method?: Method;
  sessionKind?: SessionKind;
  sets?: SetResult[];
  outcome?: string;
  /** A max test saved without Rested and Same warm-up (page review, Dec 19): practice, left out of Progress. */
  notCounted?: boolean;
  /** Every set done in a workout (warm-ups, ramps, extras), for records; `sets` stays what progression used. */
  allSets?: (SetResult & { tag: import("../engine/workout").SetTag })[];
  /** The workout this log came from. */
  workoutId?: string;
  /** Garmin activity merged into this log (no separate entry). */
  garminActivityId?: string;
  /** LG-3: exercise state before and after this log, so an edit can re-run the progression. */
  prevState?: import("../engine/types").ExerciseState;
  resultState?: import("../engine/types").ExerciseState;
  /** Find logs: the exercise's working weight before this find (null for a first find), so deleting it can undo it. */
  prevWeightKg?: number | null;
  // run (canonical units: miles, minutes)
  distanceMi?: number;
  durationMin?: number;
  avgHr?: number;
  /** R3: how hard it felt, 0–10 (runs and routines; workouts keep theirs on the workout). */
  effort?: number;
  // weigh-in (canonical units: pounds)
  weightLb?: number;
  bodyFatPct?: number;
  waterPct?: number;
  /** Muscle mass as the scale shows it, in lb. */
  muscleMassLb?: number;
  /** Tevin confirmed a meal that looks like a copy of another day's is real. */
  dupOk?: boolean;
  /** Which scale took this weigh-in (e.g. "Renpho bathroom", "Gym InBody"). Different scales read differently. */
  scale?: string;
  /** R8: tape measurements in inches (waist at the navel; neck below the Adam's apple). */
  waistIn?: number;
  neckIn?: number;
  // meal (title = what you ate)
  kcal?: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
  /** HH:MM local time eaten. */
  time?: string;
  /** Last edit (app or sheet); falls back to createdAt. */
  updatedAt?: string;
  /** "sheet" when the entry came from the Google Sheet. */
  via?: "sheet";
  // photo-set (BD-2): Google Drive file ids, never the images themselves
  photos?: Partial<Record<Pose, string>>;
  /** BD-5: Claude's note comparing this set with earlier ones; pending until you confirm it. */
  claudeNote?: { text: string; status: "pending" | "confirmed"; comparedWith?: string };
  /** readiness (R4). */
  readiness?: import("../engine/readiness").Readiness;
  /** benchmark (R2): which test and the result (seconds for holds and times, kg per hand for the carry). */
  benchmarkId?: string;
  /** Quality test (engine/tests): conditions it was done under, plus extra readings. */
  test?: import("../engine/tests").TestData;
  value?: number;
  /** checkin (R5): week checked, what was proposed and what Tevin chose. */
  checkin?: { weekOf: string; proposedKcal: number | null; previousKcal?: number; decision: "accept" | "keep" | "claude"; summary: string; /** Habit: the if-then plan for the week ahead ("If work runs late, I'll do the short version at 6 pm"). */ ifThen?: string };
  /** Set when Claude estimated it (FU-4); pending until confirmed. */
  estimate?: { by: "claude"; status: "pending" | "confirmed" };
  /** Meal: share of the serving as estimated or logged (0.5 = ate half). The numbers are already scaled. */
  portion?: number;
  /** Meal: the numbers for one full serving, kept when a portion is set so changing it never compounds rounding. */
  serving?: { kcal: number; proteinG: number; carbsG?: number; fatG?: number };
  /** Foundation screen or retest (engine/foundation): 0/1/3 per item and the pain map. */
  screen?: import("../engine/foundation").ScreenData;
  /** Posture check: measurements only. The photo itself is never saved or uploaded. */
  posture?: {
    view: "front" | "back" | "side" | "feet";
    /** device = measured on the phone; claude = read by Claude from the photo; you = rated by hand (feet check). */
    source: "device" | "claude" | "you";
    /** Feet check: the arch and heel rating behind the findings. */
    feet?: { left: { arch: "flat" | "low" | "neutral" | "high"; heel: "in" | "straight" | "out" }; right: { arch: "flat" | "low" | "neutral" | "high"; heel: "in" | "straight" | "out" } };
    /** spread: steady reading, how far apart the photos read this line (its unit); only when 2+ photos. */
    findings: { key: string; label: string; severity: "ok" | "mild" | "notable"; value: string; detail: string; spread?: number }[];
    /** Steady reading: photos combined into this check (missing = 1, checks before Dec 9 2026). */
    shots?: number;
    /** 3D joints from the photo (33 × x, y, z in metres, MediaPipe world space). Drives the 3D body view. */
    world?: number[];
    /** Photo landmarks (33 × x, y in image-height units). Poses the 3D figure's left–right and height. */
    image?: number[];
    /** Degrees of phone tilt levelled out (2D and 3D both use this one figure). */
    cameraTilt?: number;
    /** Phone roll read from door frames and wall edges (+ = clockwise), null when none were found. From Dec 9 2026. */
    roll?: number | null;
    /** `image` is saved already levelled by `roll`, so the 3D figure must not level it again on the feet. */
    levelled?: boolean;
    /** Side checks: which of your sides faced the camera. Different sides read differently, so compare like with like. */
    nearSide?: "left" | "right";
    /** Photo warnings shown when the check was taken. */
    warnings?: string[];
  };
}

export type Pose = "front" | "side" | "back";
export const POSES: Pose[] = ["front", "side", "back"];

/** A saved food or meal for one-tap logging (FU-3). */
export interface Food {
  id: string;
  name: string;
  kcal: number;
  proteinG: number;
  carbsG?: number;
  fatG?: number;
  uses?: number;
  lastUsedAt?: string;
  /** When its numbers were last confirmed against a conflicting meal; earlier conflicts stop showing. */
  confirmedAt?: string;
}

export interface Settings {
  id: "app";
  name?: string;
  weightUnit: "lb" | "kg";
  distanceUnit: "mi" | "km";
  /** First Pull day of the 2-Set Method's 5-day cycle. */
  cycleStart: string;
  restSound: boolean;
  /** Targets set by Claude, editable in Settings (ST-1). */
  targets?: Targets;
  drive?: { spreadsheetId: string; url: string; lastExportAt: string };
  /** Learn: lesson id → date read; date → the daily lesson that day (TD-7). */
  learn?: { read?: Record<string, string>; assigned?: Record<string, string> };
  /** Drive folder "Garage Log Photos" (BD-4). */
  photosFolderId?: string;
  /** GL-10 two-way backup sheet. rowCounts = rows last written per tab (to clear leftovers). */
  /** Garmin run ids you deleted, newest last (kept to 200), so a sync never brings them back. */
  garminDeleted?: string[];
  /** D2: weekly automatic backup to Google Drive (folder "Garage Log Backups"). */
  backup?: { folderId?: string; lastAt?: string; lastFileId?: string; error?: string };
  /** R6: easy runs stay under this heart rate. */
  easyHrCap?: number;
  /** R8: height in inches, for the waist/neck body-fat estimate. */
  heightIn?: number;
  /** R10: "Not feeling 100%" mode, dates inclusive. */
  easyMode?: { from: string; until: string; reason: "sick" | "run-down" | "injury" | "busy" | "medical" };
  /** Your own pass marks for the foundation screen checks (engine/foundation screenItems). */
  passMarks?: import("../engine/foundation").PassMarks;
  /** Posture warm-up: the drills for your latest posture checks start every workout's warm-up (engine/postureWarmup). */
  postureWarmup?: boolean;
  sheet?: { spreadsheetId: string; url: string; lastSyncAt: string; rowCounts?: Partial<Record<"Plan" | "Log" | "Body" | "Fuel", number>> };
}

export interface Targets {
  kcal?: number;
  proteinG?: number;
  /** Daily carbs and fat goals (g). Set in Settings or by the targets calculator; Fuel draws a bar for each one set. */
  carbsG?: number;
  fatG?: number;
  /** Progress photo set every N days (default 14). */
  photoEveryDays?: number;
  /** Body fat % goal for the Body trend line and projection. */
  bodyFatPct?: number;
  /** Bodyweight goal in lb. */
  weightLb?: number;
  /** Last calculator choices, so reopening it starts where Tevin left off. */
  calc?: { goalBodyFatPct: number; pace: "gentle" | "steady" | "fast"; job: "desk" | "mixed" | "on-feet"; trainingDays: number; setOn: string };
}

export const DEFAULT_SETTINGS: Settings = {
  id: "app",
  weightUnit: "lb",
  distanceUnit: "mi",
  cycleStart: "2027-05-16",
  restSound: true,
};

export interface AppState {
  items: PlanItem[];
  requests: ClaudeRequest[];
  activity: ActivityEntry[];
  exercises: Exercise[];
  logs: LogEntry[];
  settings: Settings;
  foods: Food[];
  /** Lesson cards from the database; the app falls back to the bundled pack when empty. */
  lessons: import("./lessons").Lesson[];
  goals: Goal[];
  workouts: import("../engine/workout").Workout[];
  /** Garmin activities that aren't runs (strength, yoga, walks…), waiting to be attached or already attached. */
  garmin: GarminActivity[];
  /** Garmin sleep, HRV, resting heart rate, steps and calories burned per day (id = date). */
  recovery: RecoveryDay[];
}

/** One morning's recovery numbers from Garmin (garmin_recovery). */
export interface RecoveryDay {
  id: string;
  date: string;
  sleepH?: number;
  sleepScore?: number;
  hrvAvg?: number;
  hrvWeeklyAvg?: number;
  hrvStatus?: string;
  restingHr?: number;
  /** Garmin all-day steps and step goal (today's is so far). */
  steps?: number;
  stepGoal?: number;
  /** Calories burned: active (movement) and total (active + resting). */
  activeKcal?: number;
  totalKcal?: number;
  /** When Garmin's cloud last updated the day, local "YYYY-MM-DDTHH:MM". Today's totals lag the watch until it syncs. */
  asOf?: string;
  fetchedAt?: string;
}

export interface GarminActivity {
  id: string;
  activityId: string;
  date: string;
  startTimeLocal: string;
  typeKey: string;
  title: string;
  durationMin?: number;
  movingMin?: number;
  distanceMi?: number;
  avgHr?: number;
  maxHr?: number;
  calories?: number;
  /** Where it went: a workout id, a log id, or "ignored". */
  linkedTo?: string;
}

export const KM_PER_MI = 1.609344;
export const KG_PER_LB = 0.45359237;
