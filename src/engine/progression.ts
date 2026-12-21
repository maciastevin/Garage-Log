/**
 * Barseagle progression rules (see docs/barseagle-rules.md).
 * Pure functions only — no storage or UI here, so everything is unit-tested.
 */
import type {
  BodyweightState,
  CycleDay,
  Exercise,
  Movement,
  Prescription,
  SetResult,
  TwoSetState,
} from "./types";

// ---------- shared helpers ----------

export const PLATE_STEP_KG = 2.5;

export function roundToStep(value: number, step = PLATE_STEP_KG): number {
  return Math.round(value / step) * step;
}

// ---------- 5-day cycle: Pull / Rest / Push / Legs / Rest ----------

export const CYCLE: CycleDay[] = ["pull", "rest", "push", "legs", "rest"];

function toUtcDays(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** Index (0–4) into CYCLE for a date, counted from the cycle start date. */
export function cycleIndex(cycleStart: string, date: string): number {
  const diff = toUtcDays(date) - toUtcDays(cycleStart);
  return ((diff % CYCLE.length) + CYCLE.length) % CYCLE.length;
}

export function cycleDay(cycleStart: string, date: string): CycleDay {
  return CYCLE[cycleIndex(cycleStart, date)];
}

// ---------- warm-ups ----------

/** Warm-up sets as % of the first working-set weight: 50/70%, legs 20/50/70%. */
export function warmupWeights(workingWeightKg: number, movement: Movement): number[] {
  if (workingWeightKg <= 0) return [];
  const pcts = movement === "legs" ? [0.2, 0.5, 0.7] : [0.5, 0.7];
  return pcts.map((p) => roundToStep(workingWeightKg * p)).filter((w) => w > 0);
}

// ---------- Bodyweight Method ----------

export const BW_SETS = 4;
export const BW_REP_CAP = 15;
export const BW_RIR_TO_PROGRESS = 2;

/** Starting reps per set: 40–60% of tested max, we use the 50% midpoint. */
export function bodyweightStartingReps(testedMax: number): number {
  return Math.min(BW_REP_CAP, Math.max(1, Math.round(testedMax * 0.5)));
}

export function applyBodyweightTest(state: BodyweightState, maxReps: number): BodyweightState {
  return {
    ...state,
    testedMax: maxReps,
    repsPerSet: bodyweightStartingReps(maxReps),
    needsRetest: false,
  };
}

export type BodyweightOutcome = "add-rep" | "repeat" | "advance-variation";

export function progressBodyweight(
  state: BodyweightState,
  sets: SetResult[]
): { state: BodyweightState; outcome: BodyweightOutcome } {
  const target = state.repsPerSet;
  if (target == null) throw new Error("Bodyweight exercise has no prescription yet: run a max test first.");

  const working = sets.slice(0, BW_SETS);
  const allHit = working.length === BW_SETS && working.every((s) => s.reps >= target);
  if (!allHit) return { state, outcome: "repeat" };

  if (target >= BW_REP_CAP) {
    // 4×15 done: harder variation, then re-test.
    return { state: { ...state, needsRetest: true }, outcome: "advance-variation" };
  }

  // Reps in reserve on the last set: as tapped; if not tapped, reps done past the target count as reserve
  // (2 extra reps on the last set = at least 2 left at the target).
  const last = working[working.length - 1];
  const lastRir = last.rir ?? Math.max(0, last.reps - target);
  if (lastRir >= BW_RIR_TO_PROGRESS) {
    return { state: { ...state, repsPerSet: Math.min(BW_REP_CAP, target + 1) }, outcome: "add-rep" };
  }
  return { state, outcome: "repeat" };
}

// ---------- 2-Set Method ----------

export function twoSetTargets(isPullup: boolean, own?: [number, number]): [number, number] {
  if (own) return own;
  return isPullup ? [8, 12] : [10, 15];
}

/** Back-off set is about 20–25% lighter; we use 22.5% and round to the plate step. */
export function backoffWeight(topSetKg: number): number {
  return Math.max(0, roundToStep(topSetKg * 0.775));
}

export type TwoSetOutcome = "add-weight" | "repeat";

export function progressTwoSet(
  state: TwoSetState,
  isPullup: boolean,
  sets: SetResult[],
  own?: [number, number]
): { state: TwoSetState; outcome: TwoSetOutcome } {
  if (state.weightKg == null) return { state, outcome: "repeat" };
  const [t1, t2] = twoSetTargets(isPullup, own);
  const hit = sets.length >= 2 && sets[0].reps >= t1 && sets[1].reps >= t2;
  if (!hit) return { state, outcome: "repeat" };
  // Progress from the weight set 1 was actually lifted at (it may differ from the prescription). Hitting the
  // targets lighter than prescribed earns nothing: the prescription stays. Heavier counts from what was lifted.
  const lifted = sets[0].weightKg;
  // Within half a plate step counts as the prescription: the runner shows it rounded to 5 lb / 2.5 kg.
  const tolerance = 1.25;
  if (lifted != null && lifted < state.weightKg - tolerance) return { state, outcome: "repeat" };
  const base = lifted != null && lifted > state.weightKg + tolerance ? lifted : state.weightKg;
  return { state: { ...state, weightKg: Math.round((base + state.incrementKg) * 100) / 100 }, outcome: "add-weight" };
}

/**
 * "Find your weight" (first session of a 2-Set lift): the heaviest weight that went ~10 reps
 * with about 2 left becomes the set-1 working weight, kept as lifted.
 */
export function applyFoundWeight(state: TwoSetState, sets: SetResult[]): TwoSetState {
  const best = Math.max(0, ...sets.filter((s) => s.reps > 0).map((s) => s.weightKg ?? 0));
  // Keep what was lifted (a 90 lb stack stays 90 lb); prescriptions round for display.
  return best > 0 ? { ...state, weightKg: Math.round(best * 100) / 100 } : state;
}

/**
 * Soft check on a "find your weight" entry: more than 2 reps off the target (8–12 for a 10-rep target)
 * means the weight is likely too heavy or too light to start from. Advice only; saving is still allowed.
 */
export function findRepsWarning(reps: number, targetReps: number): string | null {
  if (!(reps > 0)) return null;
  if (reps < targetReps - 2) return "That weight is likely too heavy for your starting weight. Try again or save anyway.";
  if (reps > targetReps + 2) return "That weight is likely too light for your starting weight. Try again or save anyway.";
  return null;
}

/**
 * Copy for a forced max test. A "ladder step" variation (a choice of steps, e.g. for pull-ups) gets
 * "pick your step" copy instead of being pasted into the sentence.
 */
export function testInstruction(variation: string): string {
  const m = /^\s*your ladder step\s*:\s*(.+)$/i.exec(variation);
  if (m) {
    const steps = m[1].replace(/negatives\s*\(5 s down\)/i, "5-second negatives").replace(/\s+/g, " ").trim().replace(/\s*\.$/, "");
    return `Pick your step (${steps}): the hardest one you can do 3+ clean reps of. Then one all-out strict set. Rest 4 min before the next exercise.`;
  }
  return `One all-out strict set of ${variation}. Clean reps only. Rest 4 min before the next exercise.`;
}

/** Over 500 lb (≈226.8 kg) a found weight is probably a typo: ask before saving. */
export const HEAVY_FIND_KG = 500 * 0.45359237;
export function findHeavyWarning(weightKg: number | undefined): string | null {
  return weightKg != null && weightKg > HEAVY_FIND_KG ? "That's over 500 lb (227 kg). Check the number, or save anyway." : null;
}

/**
 * Deleting today's "find your weight" log: if the exercise still holds the weight that log set,
 * go back to the weight before it (`prevWeightKg`, null for a first find). Otherwise leave it.
 */
export function stateAfterRemovingFind(
  state: TwoSetState | BodyweightState,
  log: { sessionKind?: string; sets?: SetResult[]; prevWeightKg?: number | null }
): TwoSetState | BodyweightState {
  if (log.sessionKind !== "find" || state.method !== "two-set") return state;
  const found = applyFoundWeight({ ...state, weightKg: null }, log.sets ?? []).weightKg;
  if (found == null || state.weightKg !== found) return state;
  return { ...state, weightKg: log.prevWeightKg ?? null };
}

export function convertToTwoSet(exercise: Exercise, startingWeightKg: number, incrementKg = 5): Exercise {
  return { ...exercise, state: { method: "two-set", weightKg: startingWeightKg, incrementKg } };
}

// ---------- prescriptions ----------

/** 2-Set rest: the exercise's own [min, max] when valid, else the program's 5–7 min. */
export function twoSetRest(exercise: Exercise): [number, number] {
  const r = exercise.restMinutes;
  return Array.isArray(r) && r.length === 2 && r[0] > 0 && r[1] >= r[0] ? [r[0], r[1]] : [5, 7];
}

export function prescribe(exercise: Exercise): Prescription {
  const s = exercise.state;
  if (s.method === "bodyweight") {
    if (s.testedMax == null || s.repsPerSet == null || s.needsRetest) {
      return {
        kind: "test",
        instruction: s.needsRetest
          ? `You hit 4×${BW_REP_CAP}. Switch to a harder variation, then do one all-out set to set a new max.`
          : /^\s*your ladder step/i.test(s.variation)
            ? testInstruction(s.variation)
            : `Baseline test: one all-out set of ${s.variation}, clean reps only.`,
      };
    }
    return {
      kind: "work",
      method: "bodyweight",
      warmups: [],
      sets: Array.from({ length: BW_SETS }, () => ({ targetReps: s.repsPerSet as number })),
      restMinutes: [3, 4],
      instruction: `4 × ${s.repsPerSet} ${s.variation}. If the last set leaves 2+ reps in reserve, next time is 4 × ${Math.min(BW_REP_CAP, s.repsPerSet + 1)}.`,
    };
  }

  const [t1, t2] = twoSetTargets(!!exercise.isPullup, exercise.targets);
  if (s.weightKg == null) {
    return {
      kind: "find",
      targetReps: t1,
      instruction: `Find your weight: work up in small jumps until about ${t1} reps leaves 2 in the tank. Log that weight and reps: it becomes your set 1 weight.`,
    };
  }
  const back = backoffWeight(s.weightKg);
  return {
    kind: "work",
    method: "two-set",
    warmups: warmupWeights(s.weightKg, exercise.movement).map((weightKg) => ({ weightKg })),
    sets: [
      { targetReps: t1, weightKg: s.weightKg, toFailure: true },
      { targetReps: t2, weightKg: back, toFailure: true },
    ],
    restMinutes: twoSetRest(exercise),
    instruction: `Set 1 to failure at ${s.weightKg} kg (target ${t1}). Set 2 to failure at ${back} kg (target ${t2}). Hit both → +${s.incrementKg} kg next time.`,
  };
}

// ---------- level gates ----------

/** Bodyweight → 2-Set: 15 pull-ups and 20 dips. */
export function readyForTwoSet(pullupMax: number | null, dipMax: number | null): boolean {
  return (pullupMax ?? 0) >= 15 && (dipMax ?? 0) >= 20;
}

/** 2-Set → skills + 5-Set/Powerlifting: 10 reps at +20 kg pull-ups and +40 kg dips. */
export function readyForSkillsPhase(
  pullupAddedKgFor10: number | null,
  dipAddedKgFor10: number | null
): boolean {
  return (pullupAddedKgFor10 ?? 0) >= 20 && (dipAddedKgFor10 ?? 0) >= 40;
}
