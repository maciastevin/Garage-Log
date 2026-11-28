import { applyBodyweightTest, progressBodyweight, progressTwoSet } from "./progression";
import type { Exercise, SessionKind, SessionLog, SetResult } from "./types";

export interface AppData {
  version: 1;
  /** First Pull day of the 5-day cycle (YYYY-MM-DD). */
  cycleStart: string;
  exercises: Exercise[];
  sessions: SessionLog[];
}

export function defaultData(): AppData {
  const untested = (variation: string) => ({
    method: "bodyweight" as const,
    variation,
    testedMax: null,
    repsPerSet: null,
    needsRetest: false,
  });
  return {
    version: 1,
    cycleStart: "2026-11-30",
    exercises: [
      { id: "pullups", name: "Pull-ups", movement: "pull", isPullup: true, state: untested("Pull-up") },
      { id: "dips", name: "Dips", movement: "push", state: untested("Parallel-bar dip") },
      { id: "legs", name: "Split squats", movement: "legs", state: untested("Bulgarian split squat") },
    ],
    sessions: [],
  };
}

const OUTCOME_TEXT: Record<string, string> = {
  "add-rep": "Progress: +1 rep per set next time.",
  repeat: "Same prescription next time.",
  "advance-variation": "4×15 done — move to a harder variation and re-test.",
  "add-weight": "Both targets hit — add weight next time.",
};

/** Apply a logged session: update the exercise's state with the rules and append to history. */
export function logSession(
  data: AppData,
  exerciseId: string,
  kind: SessionKind,
  sets: SetResult[],
  date: string,
  note?: string
): { data: AppData; outcome: string } {
  const ex = data.exercises.find((e) => e.id === exerciseId);
  if (!ex) throw new Error(`Unknown exercise ${exerciseId}`);

  let nextState = ex.state;
  let outcome: string;

  if (kind === "test") {
    if (ex.state.method !== "bodyweight") throw new Error("Tests apply to Bodyweight Method exercises.");
    const max = sets[0]?.reps ?? 0;
    nextState = applyBodyweightTest(ex.state, max);
    outcome = `New max ${max}. Working sets: 4 × ${nextState.method === "bodyweight" ? nextState.repsPerSet : "?"}.`;
  } else if (ex.state.method === "bodyweight") {
    const r = progressBodyweight(ex.state, sets);
    nextState = r.state;
    outcome = OUTCOME_TEXT[r.outcome];
  } else {
    const r = progressTwoSet(ex.state, !!ex.isPullup, sets);
    nextState = r.state;
    outcome = r.outcome === "add-weight" ? `Both targets hit — next time ${r.state.weightKg} kg.` : OUTCOME_TEXT.repeat;
  }

  const session: SessionLog = {
    id: `${date}-${exerciseId}-${data.sessions.length + 1}`,
    date,
    exerciseId,
    exerciseName: ex.name,
    method: ex.state.method,
    kind,
    sets,
    outcome,
    note: note?.trim() || undefined,
  };

  return {
    outcome,
    data: {
      ...data,
      exercises: data.exercises.map((e) => (e.id === exerciseId ? { ...e, state: nextState } : e)),
      sessions: [...data.sessions, session],
    },
  };
}
