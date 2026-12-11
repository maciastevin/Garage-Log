import { describe, expect, it } from "vitest";
import type { LogEntry } from "../data/model";
import type { Exercise, ExerciseState } from "./types";
import { liftWhy } from "./liftWhy";
import { ladder, SCREEN_ITEMS, type ScreenScore } from "./foundation";

const bw = (repsPerSet: number): ExerciseState => ({ method: "bodyweight", variation: "Pull-up", testedMax: 12, repsPerSet, needsRetest: false });
const ts = (weightKg: number): ExerciseState => ({ method: "two-set", weightKg, incrementKg: 2.5 });
const pull: Exercise = { id: "pullups", name: "Pull-ups", movement: "pull", isPullup: true, state: bw(7) };
const hack: Exercise = { id: "hack", name: "Hack squat", movement: "legs", state: ts(100) };
const log = (exerciseId: string, p: Partial<LogEntry>): LogEntry => ({ id: "l" + Math.random(), date: "2027-01-10", createdAt: "2027-01-10T10:00:00Z", source: "app", kind: "strength", exerciseId, sessionKind: "work", ...p });

describe("why lines", () => {
  it("bodyweight: +1 rep or same, with the reps in reserve", () => {
    expect(liftWhy(pull, [log("pullups", { prevState: bw(6), resultState: bw(7), sets: [{ reps: 6 }, { reps: 6, rir: 2 }] })], "2027-01-12", false, null)).toBe("+1 rep: your last set had 2 left.");
    expect(liftWhy(pull, [log("pullups", { prevState: bw(7), resultState: bw(7), sets: [{ reps: 7, rir: 1 }] })], "2027-01-12", false, null)).toBe("Same reps: your last set had 1 left (2 needed to add a rep).");
  });
  it("2-Set: up after hitting both, same after a miss", () => {
    expect(liftWhy(hack, [log("hack", { prevState: ts(97.5), resultState: ts(100), sets: [{ reps: 10 }, { reps: 15 }] })], "2027-01-12", false, null, "kg")).toBe("Up 2.5 kg: you hit 10 and 15 last time.");
    expect(liftWhy(hack, [log("hack", { prevState: ts(100), resultState: ts(100), sets: [{ reps: 8 }, { reps: 15 }] })], "2027-01-12", false, null)).toBe("Same weight: set 1 got 8 of 10.");
  });
  it("the ladder comes first; lighter days and no history", () => {
    const all = Object.fromEntries(SCREEN_ITEMS.map((i) => [i.id, 3])) as Record<string, ScreenScore>;
    const l = ladder([{ id: "s", date: "2027-01-05", createdAt: "x", source: "app", kind: "screen", screen: { scores: { ...all, lunge: 1 } } }], "2027-01-12");
    expect(liftWhy(hack, [], "2027-01-12", false, l)).toMatch(/^Hips and legs are at Correct/);
    expect(liftWhy(pull, [], "2027-01-12", false, l)).toBe("");
    expect(liftWhy(pull, [log("pullups", { sessionKind: "light" })], "2027-01-12", false, null)).toBe("Last time was a lighter day, so the numbers held.");
  });
});
