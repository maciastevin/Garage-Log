export type Movement = "pull" | "push" | "legs";
export type CycleDay = Movement | "rest";
export type Method = "bodyweight" | "two-set";

/** Bodyweight Method: 4 working sets, add a rep when the last set leaves 2+ in reserve. */
export interface BodyweightState {
  method: "bodyweight";
  /** Current variation, e.g. "Pull-up" or "Archer pull-up". */
  variation: string;
  /** Most recent all-out test, or null if not tested yet. */
  testedMax: number | null;
  /** Prescribed reps for each of the 4 working sets. */
  repsPerSet: number | null;
  /** True after hitting 4×15: move to a harder variation and re-test. */
  needsRetest: boolean;
}

/** 2-Set Method: top set to failure, back-off set ~20–25% lighter to failure. */
export interface TwoSetState {
  method: "two-set";
  /** Working weight for set 1 (added weight for pull-ups/dips). Null until the first "find your weight" session. */
  weightKg: number | null;
  /** Jump after hitting both targets: 5 kg early on, later 2.5 kg. */
  incrementKg: number;
}

export type ExerciseState = BodyweightState | TwoSetState;

export interface Exercise {
  id: string;
  name: string;
  movement: Movement;
  /** Pull-ups use lower 2-Set targets (8 / 12 instead of 10 / 15). */
  isPullup?: boolean;
  /** TD-3: the version to do at each location, e.g. gym "Hack squat", garage "Goblet squat". */
  variants?: { garage?: string; gym?: string };
  /** Training qualities this exercise builds (GL-1). Missing = strength. */
  qualities?: import("./qualities").Quality[];
  /** 2-Set rep targets [set 1, set 2] when not the program's 10 / 15 (pull-ups 8 / 12), e.g. calf raises 15 / 20. */
  targets?: [number, number];
  /** 2-Set rest between sets in minutes, [min, max]. Defaults to the program's 5–7. */
  restMinutes?: [number, number];
  state: ExerciseState;
}

export interface SetResult {
  reps: number;
  weightKg?: number;
  /** Reps in reserve on this set (progression reads the last Bodyweight Method set; the rest are for stalls and review). */
  rir?: number;
}

/** light: a lighter day (readiness, pain or an in-session deload); the working weight stays. */
export type SessionKind = "test" | "work" | "find" | "light";

export interface SessionLog {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  exerciseId: string;
  exerciseName: string;
  method: Method;
  kind: SessionKind;
  sets: SetResult[];
  outcome: string;
  note?: string;
}

export interface WorkingSet {
  targetReps: number;
  weightKg?: number;
  /** True when the set is taken to failure (2-Set Method). */
  toFailure?: boolean;
}

export type Prescription =
  | { kind: "test"; instruction: string }
  /** 2-Set exercise with no working weight yet: work up to a weight for ~10 reps with 2 left, and log it. */
  | { kind: "find"; instruction: string; targetReps: number }
  | {
      kind: "work";
      method: Method;
      warmups: { weightKg: number }[];
      sets: WorkingSet[];
      restMinutes: [number, number];
      instruction: string;
    };
