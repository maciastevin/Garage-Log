import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type LogEntry } from "../data/model";
import { starterPlan } from "./planEdit";
import { missingStarterLifts, rowsToRestore } from "./restore";
import { defaultExercises } from "./session";

const [pullups] = defaultExercises();
const trained = { ...pullups, state: { ...pullups.state, testedMax: 12, repsPerSet: 8 } } as typeof pullups;
const log = { id: "l1", date: "2026-12-20", kind: "strength", createdAt: "", source: "app", exerciseId: "pullups" } as LogEntry;

describe("restore", () => {
  it("adds missing rows and never overwrites newer ones", () => {
    const now = [{ id: "a", n: 2 }];
    expect(rowsToRestore("logs", now, [{ id: "a", n: 1 }, { id: "b", n: 1 }], [])).toEqual([{ id: "b", n: 1 }]);
    const newer = { ...trained, state: { ...trained.state, repsPerSet: 9 } };
    expect(rowsToRestore("exercises", [newer], [trained], [])).toEqual([]);
  });
  it("brings progress back over an untouched starter lift, but not one with logs", () => {
    expect(rowsToRestore("exercises", [pullups], [trained], [])).toEqual([trained]);
    expect(rowsToRestore("exercises", [pullups], [trained], [log])).toEqual([]);
  });
  it("brings settings back only when none were changed here", () => {
    const mine = { ...DEFAULT_SETTINGS, weightUnit: "kg" as const };
    expect(rowsToRestore("settings", [{ ...DEFAULT_SETTINGS }], [mine], [])).toEqual([mine]);
    expect(rowsToRestore("settings", [{ ...DEFAULT_SETTINGS, name: "T" } as { id: string }], [mine], [])).toEqual([]);
  });
});

describe("starter lifts", () => {
  it("finds the lifts a starter plan names and the database doesn't have", () => {
    const plan = starterPlan("", "2026-12-07");
    expect(missingStarterLifts(plan, []).map((e) => e.id).sort()).toEqual(["dips", "pullups", "pushups", "squats"]);
    expect(missingStarterLifts(plan, [trained]).map((e) => e.id)).not.toContain("pullups");
  });
});
