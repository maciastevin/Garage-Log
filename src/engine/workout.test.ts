import { describe, expect, it } from "vitest";
import type { LogEntry, PlanItem } from "../data/model";
import type { Exercise } from "./types";
import { buildWorkout, exerciseRecords, liftLine, liftResult, newBests, nextUp, nudgeWeightKg, parseStepSets, previousSets, progressOf, stepEntry, practiceOutcome, stepSetsLine, testCounted, TEST_NOT_COUNTED, withStepSets, type Workout, type WorkoutLift, type WorkoutStepEntry } from "./workout";

const hack: Exercise = { id: "hackSquat", name: "Hack squat", movement: "legs", state: { method: "two-set", weightKg: 104.33, incrementKg: 2.27 } };
const findEx: Exercise = { id: "lunges", name: "Lunges", movement: "legs", state: { method: "two-set", weightKg: null, incrementKg: 2.27 } };
const pull: Exercise = { id: "pullups", name: "Pull-ups", movement: "pull", isPullup: true, state: { method: "bodyweight", variation: "Pull-up", testedMax: 10, repsPerSet: 5, needsRetest: false } };
const item: PlanItem = {
  id: "legs",
  title: "Legs",
  kind: "session",
  area: "Strength",
  start: "2026-12-07",
  end: "2026-12-07",
  status: "todo",
  owner: "me",
  detail: "",
  results: "",
  steps: [
    { id: "w1", name: "Leg swings", section: "warmup", target: "10/side" },
    { id: "f1", name: "Calf raises", section: "finish", target: "3 × 15" },
  ],
};

describe("build a workout", () => {
  const w = buildWorkout(item, [hack, findEx, pull], "2026-12-07", "2026-12-07T17:00:00Z");
  it("puts warm-up steps first, lifts in plan order, finish steps last", () => {
    expect(w.blocks.map((b) => (b.type === "lift" ? b.exerciseId : b.id))).toEqual(["w1", "hackSquat", "lunges", "pullups", "f1"]);
    expect(w.id).toBe("legs_2026-12-07");
  });
  it("gives a 2-Set lift its warm-ups plus two working sets", () => {
    const h = w.blocks[1] as WorkoutLift;
    expect(h.sets.map((s) => s.tag)).toEqual(["warmup", "warmup", "warmup", "work", "work"]);
    expect(h.sets.filter((s) => s.tag === "work").map((s) => s.targetReps)).toEqual([10, 15]);
  });
  it("gives a find three ramp sets and the set you log", () => {
    expect((w.blocks[2] as WorkoutLift).sets.map((s) => s.tag)).toEqual(["ramp", "ramp", "ramp", "find"]);
  });
  it("counts progress across sets and steps", () => {
    // calf raises "3 × 15" is a finisher with 3 set rows, so it counts 3, not 1
    expect(progressOf(w)).toEqual({ done: 0, total: 2 + 5 + 4 + 4 + 2 });
  });
});

describe("finish → progression", () => {
  const lift = (p: Partial<WorkoutLift>): WorkoutLift => ({ type: "lift", exerciseId: "x", name: "X", kind: "work", method: "two-set", restMinutes: [5, 7], instruction: "", sets: [], ...p });
  it("sends only working sets, in order, with the weights done", () => {
    const r = liftResult(lift({
      sets: [
        { tag: "warmup", weightKg: 50, reps: 6, done: true },
        { tag: "work", weightKg: 100, reps: 10, doneWeightKg: 102.5, done: true },
        { tag: "work", weightKg: 80, reps: 13, done: true },
        { tag: "extra", weightKg: 60, reps: 12, done: true },
      ],
    }));
    expect(r).toEqual({ kind: "work", sets: [{ reps: 10, weightKg: 102.5, rir: undefined }, { reps: 13, weightKg: 80, rir: undefined }] });
  });
  it("counts an unchecked working set as missed", () => {
    const r = liftResult(lift({ sets: [{ tag: "work", weightKg: 100, reps: 10, done: true }, { tag: "work", weightKg: 80, done: false }] }));
    expect(r?.sets.map((s) => s.reps)).toEqual([10, 0]);
  });
  it("saves nothing for a lift you didn't do", () => {
    expect(liftResult(lift({ sets: [{ tag: "warmup", weightKg: 50, reps: 6, done: true }, { tag: "work", done: false }] }))).toBeNull();
  });
  it("sends the logged find set and the bodyweight reserve", () => {
    expect(liftResult(lift({ kind: "find", sets: [{ tag: "ramp", reps: 8, doneWeightKg: 40, done: true }, { tag: "find", reps: 10, doneWeightKg: 43, done: true }] }))).toEqual({
      kind: "find",
      sets: [{ reps: 10, weightKg: 43, rir: 2 }],
    });
    const bw = liftResult(lift({ method: "bodyweight", sets: [5, 5, 5, 5].map((n, i) => ({ tag: "work" as const, reps: n, done: true, rir: i === 3 ? 3 : undefined })) }));
    expect(bw?.sets[3]).toEqual({ reps: 5, weightKg: undefined, rir: 3 });
    // Not tapped: RIR stays unset so the engine can count reps past the target as reserve (it used to be 0).
    const untapped = liftResult(lift({ method: "bodyweight", sets: [5, 5, 5, 7].map((n) => ({ tag: "work" as const, reps: n, done: true })) }));
    expect(untapped?.sets[3].rir).toBeUndefined();
  });
});

describe("records", () => {
  const logs: LogEntry[] = [
    { id: "a", date: "2026-11-30", kind: "strength", createdAt: "x", source: "app", exerciseId: "hackSquat", sets: [{ reps: 10, weightKg: 100 }], allSets: [{ tag: "warmup", reps: 6, weightKg: 140 }, { tag: "extra", reps: 12, weightKg: 90 }] },
    { id: "b", date: "2026-12-02", kind: "strength", createdAt: "y", source: "app", exerciseId: "pullups", sets: [{ reps: 6 }, { reps: 7 }] },
  ];
  it("finds the heaviest set, best e1RM and most reps, ignoring warm-ups", () => {
    const r = exerciseRecords(logs, "hackSquat");
    expect(r.heaviest).toEqual({ weightKg: 100, reps: 10, date: "2026-11-30" });
    expect(r.best1rm?.weightKg).toBe(100);
    expect(exerciseRecords(logs, "pullups").mostReps).toEqual({ reps: 7, date: "2026-12-02" });
  });
  it("flags new bests from a finished lift", () => {
    const before = exerciseRecords(logs, "hackSquat");
    const b: WorkoutLift = { type: "lift", exerciseId: "hackSquat", name: "Hack", kind: "work", method: "two-set", restMinutes: [5, 7], instruction: "", sets: [{ tag: "work", reps: 10, weightKg: 102.5, done: true }] };
    expect(newBests(before, b).sort()).toEqual(["e1rm", "heaviest"]);
    expect(newBests({}, b)).toEqual([]);
  });
  it("shows last session's sets as Previous", () => {
    expect(previousSets(logs, "hackSquat", "2026-12-07").length).toBe(2);
    expect(previousSets(logs, "hackSquat", "2026-11-30")).toEqual([]);
  });
});

describe("runner helpers", () => {
  const w = {
    id: "x", itemId: "i", date: "2026-12-01", title: "t", area: "Strength", status: "active", startedAt: "",
    blocks: [
      { type: "step", id: "f", name: "Cool down", section: "finish", done: false },
      { type: "lift", exerciseId: "hack", name: "Hack squat", method: "two-set", kind: "work", restMinutes: [2, 3], instruction: "",
        sets: [{ tag: "warmup", done: true }, { tag: "work", targetReps: 10, done: false }, { tag: "work", targetReps: 15, done: false }] },
      { type: "step", id: "a", name: "Bike 5 min", section: "warmup", done: true },
    ],
  } as unknown as Workout;

  it("finds the next thing in warm up, main, finish order", () => {
    expect(nextUp(w)).toEqual({ block: 1, set: 1 });
    const allLifted = { ...w, blocks: w.blocks.map((b) => (b.type === "lift" ? { ...b, sets: b.sets.map((s) => ({ ...s, done: true })) } : b)) } as Workout;
    expect(nextUp(allLifted)).toEqual({ block: 0 });
    const all = { ...allLifted, blocks: allLifted.blocks.map((b) => (b.type === "step" ? { ...b, done: true } : b)) } as Workout;
    expect(nextUp(all)).toBeNull();
  });

  it("steps weight by one plate in the lifter's unit", () => {
    const lb = (kg: number) => Math.round(kg / 0.45359237);
    expect(lb(nudgeWeightKg(liftKg(230), "lb", 1))).toBe(235);
    expect(lb(nudgeWeightKg(liftKg(232), "lb", -1))).toBe(225);
    expect(nudgeWeightKg(undefined, "lb", -1)).toBe(0);
    expect(nudgeWeightKg(40, "kg", 1)).toBe(42.5);
    expect(nudgeWeightKg(41, "kg", -1)).toBe(37.5);
  });
});

const liftKg = (lb: number) => lb * 0.45359237;

describe("planned weights in the user's unit", () => {
  it("round to 5 lb so every set is loadable", async () => {
    const { roundPlanToUnit } = await import("./workout");
    const w = buildWorkout(item, [hack], "2026-12-07", "2026-12-07T17:00:00Z");
    const lb = (kg?: number) => (kg == null ? kg : Math.round(kg / 0.45359237));
    const r = roundPlanToUnit(w, "lb").blocks.find((b) => b.type === "lift") as WorkoutLift;
    expect(r.sets.map((s) => lb(s.weightKg))).toEqual([45, 115, 160, 230, 175]);
  });
});

describe("liftLine (Today card = the workout)", () => {
  const item = { id: "s", kind: "session", area: "Strength", title: "Legs", start: "2026-12-07", end: "2026-12-07", status: "todo", owner: "me", detail: "", results: "" } as PlanItem;
  const hack = { id: "hack", name: "Hack squat", movement: "legs", state: { method: "two-set", weightKg: 104.33, incrementKg: 2.27 } } as Exercise;
  const pull = { id: "pull", name: "Pull-up", movement: "pull", isPullup: true, state: { method: "bodyweight", testedMax: 14, repsPerSet: 7, needsRetest: false, variation: "full" } } as Exercise;
  it("reads the work sets of the built workout", () => {
    const w = buildWorkout(item, [hack, pull], "2026-12-07", "");
    const lifts = w.blocks.filter((b): b is WorkoutLift => b.type === "lift");
    expect(liftLine(lifts[0], "lb")).toMatch(/^\d+ lb × 10 · \d+ × 15$/);
    expect(liftLine(lifts[1], "lb")).toBe("4 × 7");
  });
  it("says when today is lighter", () => {
    const w = buildWorkout(item, [hack], "2026-12-07", "");
    const b = { ...(w.blocks.find((x) => x.type === "lift") as WorkoutLift), light: { why: "Slightly off" } };
    expect(liftLine(b, "lb")).toMatch(/lighter today$/);
  });
  it("max test and find weight", () => {
    const w = buildWorkout(item, [pull], "2026-12-07", "", true);
    expect(liftLine(w.blocks.find((x) => x.type === "lift") as WorkoutLift, "lb")).toBe("max test");
  });
});

describe("finisher sets", () => {
  it("reads sets × amount, metres and rest from a step target", () => {
    expect(parseStepSets("3 × 15+ · 2 min rest")).toEqual({ count: 3, amount: 15, unit: "reps", restSec: 120 });
    expect(parseStepSets("4 × 40 m, heavy but unbroken")).toEqual({ count: 4, amount: 40, unit: "m" });
    expect(parseStepSets("3–5 min")).toBeNull();
    expect(parseStepSets("8/side")).toBeNull();
    expect(parseStepSets(undefined)).toBeNull();
  });

  it("only finisher steps become set rows", () => {
    const fin = stepEntry({ id: "f1", name: "Calf raises", section: "finish", target: "3 × 15+ · 2 min rest" });
    expect(fin.sets).toHaveLength(3);
    expect(fin.sets![0]).toEqual({ target: 15, done: false });
    expect(fin.restSec).toBe(120);
    expect(stepEntry({ id: "w1", name: "Lunges", section: "warmup", target: "2 × 10" }).sets).toBeUndefined();
    expect(stepEntry({ id: "f2", name: "Easy jog", section: "finish", target: "3–5 min" }).sets).toBeUndefined();
  });

  it("counts each set in progress and points next up at the open set", () => {
    const fin = stepEntry({ id: "f1", name: "Calf raises", section: "finish", target: "3 × 15" });
    fin.sets![0].done = true;
    const w = { id: "x", itemId: "i", date: "2026-12-07", title: "Legs", area: "Strength", status: "active", startedAt: "", blocks: [fin] } as Workout;
    expect(progressOf(w)).toEqual({ done: 1, total: 3 });
    expect(nextUp(w)).toEqual({ block: 0, set: 1 });
  });

  it("summarises done sets with the heaviest weight in the lifter's unit", () => {
    const b: WorkoutStepEntry = { type: "step", id: "f", name: "Calf raises", section: "finish", done: true, unit: "reps", sets: [
      { target: 15, amount: 15, weightKg: 20.41, done: true }, { target: 15, amount: 15, weightKg: 20.41, done: true }, { target: 15, done: false },
    ] };
    expect(stepSetsLine(b, "lb")).toBe("Calf raises 2 × 15 @ 45 lb");
    expect(stepSetsLine({ ...b, name: "Farmer carry", unit: "m", sets: [{ target: 40, done: true }, { target: 40, amount: 30, done: true }] }, "lb")).toBe("Farmer carry 40, 30 m");
    expect(stepSetsLine({ ...b, sets: [{ target: 15, done: false }] }, "lb")).toBeNull();
  });

  it("upgrades an open workout's finisher steps but leaves done ones alone", () => {
    const old = { id: "x", itemId: "i", date: "2026-12-07", title: "Legs", area: "Strength", status: "active", startedAt: "", blocks: [
      { type: "step", id: "a", name: "Calf raises", section: "finish", target: "3 × 15+", done: false },
      { type: "step", id: "b", name: "Farmer carry", section: "finish", target: "4 × 40 m", done: true },
    ] } as Workout;
    const up = withStepSets(old);
    expect((up.blocks[0] as WorkoutStepEntry).sets).toHaveLength(3);
    expect((up.blocks[1] as WorkoutStepEntry).sets).toBeUndefined();
    expect(withStepSets(up)).toBe(up);
  });
});

describe("workout max tests follow the testing rules (page review, Dec 18)", () => {
  const test = (extra: Partial<WorkoutLift> = {}): WorkoutLift => ({
    type: "lift", exerciseId: "push", name: "Push-ups", kind: "test", method: "bodyweight", restMinutes: [4, 4], instruction: "",
    sets: [{ tag: "test", reps: 20, done: true }], ...extra,
  });
  it("a held test (before any screen) logs light: no new max", () => {
    expect(liftResult(test({ light: { why: "wait" } }))).toEqual({ kind: "light", sets: [{ reps: 20 }] });
    expect(liftResult(test())).toEqual({ kind: "test", sets: [{ reps: 20 }] });
  });
  it("without Rested and Same warm-up it's not counted; a max on record stays", () => {
    const res = { kind: "test" as const, sets: [{ reps: 20 }] };
    expect(testCounted(test({ conditions: ["rested", "warmup"] }), res, true)).toEqual({ res, note: null });
    expect(testCounted(test({ conditions: ["warmup"] }), res, true)).toEqual({ res: { kind: "light", sets: res.sets }, note: `${TEST_NOT_COUNTED} Your last max stays.` });
    // No max on record (page review, Dec 19): it sets starting sets but is saved as practice, not counted.
    expect(testCounted(test(), res, false)).toEqual({ res, note: null, notCounted: true });
    expect(practiceOutcome(12, 6)).toBe("Practice max 12, not counted. Starting sets 4 × 6 until a rested retest.");
  });
});
