import { describe, expect, it } from "vitest";
import {
  applyStrength,
  defaultExercises,
  doneSummary,
  exercisesForSession,
  isEmptyFind,
  isTestSession,
  nextSessionFor,
  findLinePrefix,
  replaceResultLine,
  summarizeSets,
} from "./session";

const exs = defaultExercises();
const pullups = exs.find((e) => e.id === "pullups")!;

describe("applyStrength", () => {
  it("test then work: sets the max and progresses", () => {
    const t = applyStrength(pullups, "test", [{ reps: 10 }]);
    expect(t.exercise.state).toMatchObject({ testedMax: 10, repsPerSet: 5 });
    expect(t.summary).toBe("Pull-ups: max 10");

    const w = applyStrength(t.exercise, "work", [{ reps: 5 }, { reps: 5 }, { reps: 5 }, { reps: 5, rir: 3 }]);
    expect(w.exercise.state).toMatchObject({ repsPerSet: 6 });
    expect(w.outcome).toMatch(/\+1 rep/);
  });

  it("does not mutate the input", () => {
    applyStrength(pullups, "test", [{ reps: 12 }]);
    expect(pullups.state).toMatchObject({ testedMax: null });
  });

  it("2-Set progression adds weight", () => {
    const ex = { ...pullups, state: { method: "two-set" as const, weightKg: 10, incrementKg: 5 } };
    const r = applyStrength(ex, "work", [{ reps: 8, weightKg: 10 }, { reps: 12, weightKg: 7.5 }]);
    expect(r.exercise.state).toMatchObject({ weightKg: 15 });
    expect(r.summary).toBe("Pull-ups: 8 @ 10 kg, 12 @ 7.5 kg");
  });
});

describe("summarizeSets", () => {
  it("includes RIR on the last set", () => {
    expect(summarizeSets("Dips", "work", [{ reps: 6 }, { reps: 6, rir: 2 }])).toBe("Dips: 6, 6 (RIR 2)");
  });
});

describe("done today / next session", () => {
  it("summarizes a find as reps × weight, else uses the outcome", () => {
    expect(doneSummary("find", [{ reps: 10, weightKg: 40.82, rir: 2 }], "x", "lb")).toBe("10 × 90 lb · working weight set");
    expect(doneSummary("work", [{ reps: 10 }], "Same prescription next time.")).toBe("Same prescription next time.");
  });
  it("finds the next strength session containing the exercise", () => {
    const items = [
      { start: "2026-12-14", title: "Legs (gym)", kind: "session", area: "Strength", exercises: ["squats"] },
      { start: "2026-11-30", title: "Legs (gym)", kind: "session", area: "Strength", exercises: ["squats"] },
      { start: "2026-12-07", title: "Legs (gym)", kind: "session", area: "Strength", exercises: ["squats"] },
      { start: "2026-12-01", title: "Pull", kind: "session", area: "Strength", exercises: ["pullups"] },
    ];
    expect(nextSessionFor(items, exs, "squats", "2026-11-30")?.start).toBe("2026-12-07");
    expect(nextSessionFor(items, exs, "dips", "2026-11-30")).toBeUndefined();
  });
});

describe("results lines", () => {
  const p = findLinePrefix("Hack squat");
  const res = "Morning done\nHack squat: found 10 @ 41 kg\nLunges: found 10 @ 60 lb";
  it("replaces a find line whatever unit it was written in", () => {
    expect(replaceResultLine(res, p, "Hack squat: found 10 @ 100 lb")).toBe("Morning done\nHack squat: found 10 @ 100 lb\nLunges: found 10 @ 60 lb");
  });
  it("removes it, or appends when missing", () => {
    expect(replaceResultLine(res, p, null)).toBe("Morning done\nLunges: found 10 @ 60 lb");
    expect(replaceResultLine("", p, "Hack squat: found 1 @ 2 lb")).toBe("Hack squat: found 1 @ 2 lb");
    expect(replaceResultLine("a", findLinePrefix("Dips"), null)).toBe("a");
  });
});

describe("isEmptyFind", () => {
  it("is true for a find with 0 reps or no weight, false otherwise", () => {
    expect(isEmptyFind("find", [{ reps: 0, weightKg: 40 }])).toBe(true);
    expect(isEmptyFind("find", [{ reps: 10 }])).toBe(true);
    expect(isEmptyFind("find", [{ reps: 10, weightKg: 40 }])).toBe(false);
    expect(isEmptyFind("work", [{ reps: 0 }])).toBe(false);
  });
});

describe("exercisesForSession", () => {
  const ids = (title: string) => exercisesForSession(title, exs).map((e) => e.id);
  it("keeps the plan's explicit order and skips unknown ids", () => {
    const order = exercisesForSession("Legs", exs, ["squats", "nope", "pullups", "dips"]).map((e) => e.id);
    expect(order).toEqual(["squats", "pullups", "dips"]);
  });
  it("matches the dashboard's session titles", () => {
    expect(ids("Max test: pull-ups, dips, push-ups")).toEqual(["pullups", "dips", "pushups"]);
    expect(ids("Bodyweight Method · Pull + Push")).toEqual(["pullups", "dips", "pushups"]);
    expect(ids("Legs test + core")).toEqual(["squats"]);
    expect(ids("Hybrid: legs + conditioning")).toEqual(["squats"]);
    expect(ids("Easy run 2 mi + thoracic mobility")).toEqual([]);
  });
  it("prefers an explicit list", () => {
    expect(exercisesForSession("anything", exs, ["dips"]).map((e) => e.id)).toEqual(["dips"]);
  });
  it("detects test sessions", () => {
    expect(isTestSession("Max test: pull-ups, dips, push-ups")).toBe(true);
    expect(isTestSession("Re-test maxes")).toBe(true);
    expect(isTestSession("Bodyweight Method · Pull + Push")).toBe(false);
  });
});

describe("Today's lift line", () => {
  it("says what the workout will ask for", async () => {
    const { liftPlanLine } = await import("./session");
    const bw = { id: "p", name: "Pull-ups", movement: "pull", isPullup: true, state: { method: "bodyweight", variation: "Pull-up", testedMax: 10, repsPerSet: 5, needsRetest: false } } as never;
    const find = { id: "c", name: "Row", movement: "pull", state: { method: "two-set", weightKg: null, incrementKg: 2.27 } } as never;
    const work = { id: "h", name: "Hack", movement: "legs", state: { method: "two-set", weightKg: 104.33, incrementKg: 2.27 } } as never;
    expect(liftPlanLine(bw, false)).toBe("4 × 5");
    expect(liftPlanLine(bw, true)).toBe("max test");
    expect(liftPlanLine(find, true)).toBe("find your weight");
    expect(liftPlanLine(work, false, "lb")).toBe("230 lb × 10 · 175 × 15");
  });
});
