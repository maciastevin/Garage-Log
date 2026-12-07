import { describe, expect, it } from "vitest";
import type { LogEntry, PlanItem } from "../data/model";
import { parseGarminCsv } from "./garmin";
import { qualityHeadlines } from "./plan";
import { runLogTitle } from "./runs";
import { exerciseRecords, latestBodyKg, loadsBodyweight, type Workout } from "./workout";
import { loggedDays, slopePerDay } from "./targets";
import { sessions } from "./load";
import { activeDays } from "./stats";

// Fixes from the Dec 2026 audit that don't belong to one rule file.

const run = (p: Partial<LogEntry>): LogEntry => ({ id: `r${Math.random()}`, kind: "run", source: "app", createdAt: "2026-12-01T12:00:00Z", date: "2026-12-01", ...p }) as LogEntry;

describe("audit fixes", () => {
  it("never shows a pace as 7:60", () => {
    const h = qualityHeadlines([run({ distanceMi: 1, durationMin: 7.995 })], [], "2026-12-06");
    expect(h.find((x) => x.quality === "speed")?.value).toBe("8:00/mi");
  });

  it("counts a session done in the evening on its local day", () => {
    const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
    const tz = env.TZ;
    env.TZ = "America/Chicago";
    try {
      const item = { id: "s", kind: "session", status: "done", start: "2026-12-06", end: "2026-12-06", doneAt: "2026-12-07T03:30:00Z" } as PlanItem;
      expect([...activeDays([], [item])]).toEqual(["2026-12-06"]);
    } finally {
      env.TZ = tz;
    }
  });

  it("reads moving time from a Garmin CSV when both columns are there", () => {
    const csv = ["Activity Type,Date,Title,Distance,Time,Moving Time,Avg HR", "Running,2026-12-01 06:00:00,Tulsa Running,2.00,00:22:00,00:20:00,150"].join("\n");
    const [r] = parseGarminCsv(csv, "mi");
    expect(r.durationMin).toBe(20);
  });
});

describe("run titles", () => {
  const mi = (x: number) => `${x} mi`;
  it("keeps the plan title when the run matches it", () => {
    expect(runLogTitle("Long run 2.5 mi easy", 2.6, mi)).toBe("Long run 2.5 mi easy");
    expect(runLogTitle("Easy run", 3, mi)).toBe("Easy run");
  });
  it("says what was run when it's more than 10% off", () => {
    expect(runLogTitle("Long run 2.5 mi easy", 1.7, mi)).toBe("Long run 2.5 mi easy (ran 1.7 mi)");
  });
});

describe("estimated 1RM", () => {
  const lg = (sets: { reps: number; weightKg: number }[], id = "dips"): LogEntry => ({ id: `s${Math.random()}`, kind: "strength", source: "app", createdAt: "2026-12-01T12:00:00Z", date: "2026-12-01", exerciseId: id, sets }) as LogEntry;
  it("ignores sets over 12 reps", () => {
    expect(exerciseRecords([lg([{ reps: 15, weightKg: 60 }])], "dips").best1rm).toBeUndefined();
  });
  it("adds body weight for weighted dips and pull-ups", () => {
    expect(exerciseRecords([lg([{ reps: 10, weightKg: 20 }])], "dips", 90).best1rm?.value).toBe(146.7);
    expect(loadsBodyweight({ id: "pullups", isPullup: true })).toBe(true);
    expect(loadsBodyweight({ id: "hackSquat", name: "Hack squat" })).toBe(false);
  });
  it("reads the latest weigh-in in kg", () => {
    expect(latestBodyKg([{ id: "w", kind: "weigh-in", date: "2026-12-06", createdAt: "x", source: "app", weightLb: 203.6 } as LogEntry])).toBe(92.4);
  });
});

describe("nutrition and load fixes", () => {
  const meal = (date: string, kcal: number): LogEntry => ({ id: `m${date}${kcal}`, kind: "meal", source: "app", createdAt: `${date}T12:00:00Z`, date, kcal }) as LogEntry;
  it("leaves partly logged days out of intake", () => {
    const days = loggedDays([meal("2026-12-01", 1800), meal("2026-12-02", 1900), meal("2026-12-03", 1700), meal("2026-12-04", 250)], "2026-12-01", "2026-12-06");
    expect([...days.keys()].sort()).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
  });
  it("fits a line through the trend", () => {
    expect(slopePerDay([{ date: "2026-12-01", value: 200 }, { date: "2026-12-08", value: 199 }, { date: "2026-12-15", value: 198 }])).toBeCloseTo(-1 / 7, 5);
  });
  it("doesn't count a workout left open overnight as hours of training", () => {
    const w = { id: "w", date: "2026-12-01", title: "Push", status: "finished", startedAt: "2026-12-01T18:00:00Z", finishedAt: "2026-12-02T14:00:00Z", blocks: [{ type: "lift" }] } as unknown as Workout;
    expect(sessions([], [w])[0]).toMatchObject({ minutes: 60, estimated: true });
  });
});
