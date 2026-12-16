import { describe, expect, it } from "vitest";
import { canRemove, insertAfterLifts, liftIds, planWithLift, planWithQuickStep, quickSets, quickStepBlock, searchExercises } from "./addExercise";
import { parseStepSets, stepEntry, stepSetsLine, type Workout } from "./workout";
import type { Exercise } from "./types";
import type { PlanItem } from "../data/model";

const ex = (id: string, name: string): Exercise => ({ id, name, movement: "legs", state: { method: "two-set", weightKg: 50, incrementKg: 2.27 } });
const all = [ex("hack", "Hack squat"), ex("gSplitSquat", "Split squat (garage)"), ex("ham", "Hamstring curl"), ex("pull", "Pull-up")];

const w: Workout = {
  id: "w", itemId: "i", date: "2026-12-16", title: "Legs", area: "Strength", status: "active", startedAt: "",
  blocks: [
    { type: "step", id: "wu", name: "Bike", section: "warmup", done: true },
    { type: "lift", exerciseId: "hack", name: "Hack squat", kind: "work", method: "two-set", restMinutes: [2, 4], instruction: "", sets: [{ tag: "work", done: false }] },
    { type: "step", id: "f1", name: "Calf raises", section: "finish", done: false },
  ],
};

describe("adding an exercise", () => {
  it("finds exercises by any word and skips ones already in", () => {
    expect(searchExercises(all, "squat").map((e) => e.id)).toEqual(["hack", "gSplitSquat"]);
    expect(searchExercises(all, "sq", ["hack"]).map((e) => e.id)).toEqual(["gSplitSquat"]);
    expect(searchExercises(all, "curl").map((e) => e.id)).toEqual(["ham"]);
    expect(searchExercises(all, "").map((e) => e.id)).toEqual(["hack", "ham", "pull", "gSplitSquat"]);
    expect(searchExercises(all, "zzz")).toEqual([]);
  });

  it("quick sets stay in sensible ranges", () => {
    expect(quickSets(3, 10)).toEqual({ sets: 3, reps: 10 });
    expect(quickSets(0, 10)).toBeNull();
    expect(quickSets(3, 0)).toBeNull();
    expect(quickSets(11, 10)).toBeNull();
    expect(quickSets(3, 2.5)).toBeNull();
  });

  it("a quick add logs set by set and lands in the results like a finisher", () => {
    const b = quickStepBlock(" Bicep curls ", 3, 12, "q1");
    expect(b).toMatchObject({ name: "Bicep curls", target: "3 × 12", section: "main", added: true, restSec: 60 });
    expect(b.sets).toHaveLength(3);
    const done = { ...b, done: true, sets: b.sets!.map((s) => ({ ...s, done: true, amount: 12, weightKg: 9.07 })) };
    expect(stepSetsLine(done, "lb")).toBe("Bicep curls 3 × 12 @ 20 lb");
  });

  it("goes in right after the last lift, before the finisher", () => {
    const one = insertAfterLifts(w, quickStepBlock("Curls", 3, 10, "q1"));
    expect(one.blocks.map((b) => (b.type === "lift" ? b.exerciseId : b.id))).toEqual(["wu", "hack", "q1", "f1"]);
    const two = insertAfterLifts(one, quickStepBlock("Dips", 3, 10, "q2"));
    expect(two.blocks.map((b) => (b.type === "lift" ? b.exerciseId : b.id))).toEqual(["wu", "hack", "q1", "q2", "f1"]);
    const noLifts = { ...w, blocks: [w.blocks[0], w.blocks[2]] };
    expect(insertAfterLifts(noLifts, quickStepBlock("Curls", 3, 10, "q1")).blocks.map((b) => (b.type === "step" ? b.id : ""))).toEqual(["wu", "q1", "f1"]);
    expect(liftIds(w)).toEqual(["hack"]);
  });

  it("an added block can come out until a set is done; planned ones can't", () => {
    const q = quickStepBlock("Curls", 3, 10, "q1");
    expect(canRemove(q)).toBe(true);
    expect(canRemove({ ...q, sets: q.sets!.map((s, i) => ({ ...s, done: i === 0 })) })).toBe(false);
    expect(canRemove(w.blocks[1])).toBe(false);
  });

  it("adding before the workout changes the plan the way Start workout reads it", () => {
    expect(planWithLift(["hack"], "ham")).toEqual({ exercises: ["hack", "ham"] });
    expect(planWithLift(["hack"], "hack")).toEqual({ exercises: ["hack"] });
    const item = { id: "i", steps: [{ id: "a", name: "Calf raises", section: "finish", target: "3 × 15+" }] } as PlanItem;
    const patch = planWithQuickStep(item, "Curls", 3, 10, "q1");
    expect(patch.steps).toHaveLength(2);
    const added = patch.steps![1];
    expect(added).toMatchObject({ section: "finish", target: "3 × 10" });
    expect(parseStepSets(added.target)).toMatchObject({ count: 3, amount: 10, unit: "reps" });
    expect(stepEntry(added).sets).toHaveLength(3);
  });
});
