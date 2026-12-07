import { describe, expect, it } from "vitest";
import {
  applyBodyweightTest,
  applyFoundWeight,
  findRepsWarning,
  findHeavyWarning,
  testInstruction,
  stateAfterRemovingFind,
  backoffWeight,
  bodyweightStartingReps,
  cycleDay,
  prescribe,
  progressBodyweight,
  progressTwoSet,
  readyForSkillsPhase,
  readyForTwoSet,
  warmupWeights,
} from "./progression";
import type { BodyweightState, Exercise, TwoSetState } from "./types";

const bw = (over: Partial<BodyweightState> = {}): BodyweightState => ({
  method: "bodyweight",
  variation: "Pull-up",
  testedMax: 10,
  repsPerSet: 5,
  needsRetest: false,
  ...over,
});

const sets = (reps: number[], lastRir = 0) =>
  reps.map((r, i) => ({ reps: r, rir: i === reps.length - 1 ? lastRir : undefined }));

describe("cycle", () => {
  it("runs Pull / Rest / Push / Legs / Rest and wraps", () => {
    const start = "2026-11-30";
    expect(cycleDay(start, "2026-11-30")).toBe("pull");
    expect(cycleDay(start, "2026-12-01")).toBe("rest");
    expect(cycleDay(start, "2026-12-02")).toBe("push");
    expect(cycleDay(start, "2026-12-03")).toBe("legs");
    expect(cycleDay(start, "2026-12-04")).toBe("rest");
    expect(cycleDay(start, "2026-12-05")).toBe("pull");
  });
  it("handles dates before the start", () => {
    expect(cycleDay("2026-11-30", "2026-11-29")).toBe("rest");
  });
});

describe("Bodyweight Method", () => {
  it("starts at ~50% of tested max", () => {
    expect(bodyweightStartingReps(10)).toBe(5);
    expect(bodyweightStartingReps(1)).toBe(1);
    expect(bodyweightStartingReps(40)).toBe(15);
  });

  it("test sets max and clears retest", () => {
    const s = applyBodyweightTest(bw({ testedMax: null, repsPerSet: null, needsRetest: true }), 12);
    expect(s).toMatchObject({ testedMax: 12, repsPerSet: 6, needsRetest: false });
  });

  it("an untapped reserve counts reps past the target", () => {
    expect(progressBodyweight(bw(), [5, 5, 5, 7].map((reps) => ({ reps }))).outcome).toBe("add-rep");
    expect(progressBodyweight(bw(), [5, 5, 5, 5].map((reps) => ({ reps }))).outcome).toBe("repeat");
    expect(progressBodyweight(bw(), sets([5, 5, 5, 7], 0)).outcome).toBe("repeat"); // a tapped 0 wins
  });

  it("adds a rep when all sets hit and last set has 2+ in reserve", () => {
    const r = progressBodyweight(bw(), sets([5, 5, 5, 5], 2));
    expect(r.outcome).toBe("add-rep");
    expect(r.state.repsPerSet).toBe(6);
  });

  it("repeats when last set had fewer than 2 in reserve", () => {
    expect(progressBodyweight(bw(), sets([5, 5, 5, 5], 1)).outcome).toBe("repeat");
  });

  it("repeats when a set is missed", () => {
    expect(progressBodyweight(bw(), sets([5, 5, 4, 5], 3)).outcome).toBe("repeat");
  });

  it("at 4×15 moves to a harder variation and flags a re-test", () => {
    const r = progressBodyweight(bw({ repsPerSet: 15 }), sets([15, 15, 15, 15], 0));
    expect(r.outcome).toBe("advance-variation");
    expect(r.state.needsRetest).toBe(true);
  });

  it("never prescribes more than 15", () => {
    const r = progressBodyweight(bw({ repsPerSet: 14 }), sets([14, 14, 14, 14], 3));
    expect(r.state.repsPerSet).toBe(15);
  });
});

describe("2-Set Method", () => {
  const ts: TwoSetState = { method: "two-set", weightKg: 20, incrementKg: 5 };

  it("back-off is ~22.5% lighter, rounded to 2.5 kg", () => {
    expect(backoffWeight(20)).toBe(15);
    expect(backoffWeight(100)).toBe(77.5);
    expect(backoffWeight(0)).toBe(0);
  });

  it("adds weight when both targets are hit (10 / 15)", () => {
    const r = progressTwoSet(ts, false, [{ reps: 10 }, { reps: 15 }]);
    expect(r).toEqual({ state: { ...ts, weightKg: 25 }, outcome: "add-weight" });
  });

  it("uses 8 / 12 targets for pull-ups", () => {
    expect(progressTwoSet(ts, true, [{ reps: 8 }, { reps: 12 }]).outcome).toBe("add-weight");
    expect(progressTwoSet(ts, false, [{ reps: 8 }, { reps: 12 }]).outcome).toBe("repeat");
  });

  it("keeps the weight on a miss", () => {
    expect(progressTwoSet(ts, false, [{ reps: 10 }, { reps: 14 }]).state.weightKg).toBe(20);
  });

  it("progresses from the weight set 1 was actually lifted at", () => {
    const st = { ...ts, weightKg: 100, incrementKg: 2.5 };
    // Lighter than prescribed and both targets hit: no step up, the prescription stays.
    expect(progressTwoSet(st, false, [{ reps: 10, weightKg: 80 }, { reps: 15, weightKg: 62 }])).toEqual({ state: st, outcome: "repeat" });
    // Heavier than prescribed: the next step counts from what was lifted.
    expect(progressTwoSet(st, false, [{ reps: 10, weightKg: 110 }, { reps: 15, weightKg: 85 }]).state.weightKg).toBe(112.5);
    // The runner shows the prescription rounded to a plate (100 kg shown as 99.79 = 220 lb): that is "as prescribed".
    expect(progressTwoSet(st, false, [{ reps: 10, weightKg: 99.79 }, { reps: 15, weightKg: 77.11 }]).state.weightKg).toBe(102.5);
  });
});

describe("warm-ups", () => {
  it("50/70% for upper body, 20/50/70% for legs", () => {
    expect(warmupWeights(100, "push")).toEqual([50, 70]);
    expect(warmupWeights(100, "legs")).toEqual([20, 50, 70]);
    expect(warmupWeights(0, "pull")).toEqual([]);
  });
});

describe("prescribe", () => {
  const pullups: Exercise = { id: "p", name: "Pull-ups", movement: "pull", isPullup: true, state: bw() };

  it("asks for a test before there is a max", () => {
    const p = prescribe({ ...pullups, state: bw({ testedMax: null, repsPerSet: null }) });
    expect(p.kind).toBe("test");
  });

  it("gives 4 working sets with 3–4 min rest", () => {
    const p = prescribe(pullups);
    if (p.kind !== "work") throw new Error("expected work");
    expect(p.sets).toHaveLength(4);
    expect(p.restMinutes).toEqual([3, 4]);
  });

  it("gives 2-Set prescription with warm-ups and 5–7 min rest", () => {
    const p = prescribe({ ...pullups, state: { method: "two-set", weightKg: 20, incrementKg: 5 } });
    if (p.kind !== "work") throw new Error("expected work");
    expect(p.sets.map((s) => [s.weightKg, s.targetReps])).toEqual([
      [20, 8],
      [15, 12],
    ]);
    expect(p.warmups.map((w) => w.weightKg)).toEqual([10, 15]);
    expect(p.restMinutes).toEqual([5, 7]);
  });

  it("uses an exercise's own 2-Set rest when set, else 5–7 min", () => {
    const two = { method: "two-set" as const, weightKg: 40, incrementKg: 2.27 };
    const lunges = { id: "lunges", name: "Walking lunges", movement: "legs" as const, state: two };
    const rest = (ex: Parameters<typeof prescribe>[0]) => {
      const p = prescribe(ex);
      if (p.kind !== "work") throw new Error("expected work");
      return p.restMinutes;
    };
    expect(rest({ ...lunges, restMinutes: [3, 4] })).toEqual([3, 4]);
    expect(rest(lunges)).toEqual([5, 7]);
    expect(rest({ ...lunges, restMinutes: [4, 2] })).toEqual([5, 7]);
  });
});

describe("level gates", () => {
  it("unlocks 2-Set at 15 pull-ups and 20 dips", () => {
    expect(readyForTwoSet(15, 20)).toBe(true);
    expect(readyForTwoSet(15, 19)).toBe(false);
    expect(readyForTwoSet(null, 30)).toBe(false);
  });
  it("unlocks skills at +20 kg pull-ups and +40 kg dips for 10", () => {
    expect(readyForSkillsPhase(20, 40)).toBe(true);
    expect(readyForSkillsPhase(17.5, 40)).toBe(false);
  });
});

describe("test copy", () => {
  it("asks to pick a step when the variation is a ladder-step choice", () => {
    const t = testInstruction("Your ladder step: band-assisted, negatives (5 s down) or full pull-ups");
    expect(t).toBe(
      "Pick your step (band-assisted, 5-second negatives or full pull-ups): the hardest one you can do 3+ clean reps of. Then one all-out strict set. Rest 4 min before the next exercise."
    );
    expect(testInstruction("Push-up")).toBe("One all-out strict set of Push-up. Clean reps only. Rest 4 min before the next exercise.");
  });
});

describe("2-Set find-your-weight", () => {
  it("asks before saving a found weight over 500 lb", () => {
    expect(findHeavyWarning(230)).toMatch(/over 500 lb/);
    expect(findHeavyWarning(200)).toBeNull();
    expect(findHeavyWarning(undefined)).toBeNull();
  });
  it("deleting a find log restores the weight before it, if nothing changed since", () => {
    const st: TwoSetState = { method: "two-set", weightKg: 40.82, incrementKg: 2.27 };
    const log = { sessionKind: "find", sets: [{ reps: 10, weightKg: 40.82 }] };
    expect(stateAfterRemovingFind(st, log)).toMatchObject({ weightKg: null });
    expect(stateAfterRemovingFind(st, { ...log, prevWeightKg: 36.29 })).toMatchObject({ weightKg: 36.29 });
    // progressed since (or a different log): leave it alone
    expect(stateAfterRemovingFind({ ...st, weightKg: 43.09 }, log)).toMatchObject({ weightKg: 43.09 });
    expect(stateAfterRemovingFind(st, { ...log, sessionKind: "work" })).toBe(st);
  });
  it("warns (softly) when found reps are more than 2 off the target", () => {
    expect(findRepsWarning(7, 10)).toMatch(/too heavy/);
    expect(findRepsWarning(13, 10)).toMatch(/too light/);
    expect(findRepsWarning(8, 10)).toBeNull();
    expect(findRepsWarning(12, 10)).toBeNull();
    expect(findRepsWarning(0, 10)).toBeNull();
  });
  const hack = { id: "hackSquat", name: "Hack squat", movement: "legs" as const, state: { method: "two-set" as const, weightKg: null, incrementKg: 2.5 } };
  it("prescribes a find session until a weight exists", () => {
    const p = prescribe(hack);
    expect(p.kind).toBe("find");
  });
  it("sets the working weight from the heaviest logged set, as lifted", () => {
    const s = applyFoundWeight(hack.state, [{ reps: 8, weightKg: 36.29 }, { reps: 10, weightKg: 40.82 }]); // 80, 90 lb
    expect(s.weightKg).toBe(40.82);
    expect(prescribe({ ...hack, state: s }).kind).toBe("work");
  });
  it("keeps the state when no weight was entered", () => {
    expect(applyFoundWeight(hack.state, [{ reps: 10 }]).weightKg).toBeNull();
    expect(progressTwoSet(hack.state, false, [{ reps: 10 }, { reps: 15 }]).outcome).toBe("repeat");
  });
});
