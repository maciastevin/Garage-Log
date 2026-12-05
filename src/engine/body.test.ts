import { describe, expect, it } from "vitest";
import type { LogEntry, PlanItem } from "../data/model";
import { addDays } from "./dates";
import { dailyReadings, latestAverage, projectTarget, rollingAverage, scaleChanges, scalesUsed, weekChange } from "./body";
import { itemQualities, logQualities } from "./qualities";
import type { Exercise } from "./types";

const weigh = (date: string, p: Partial<LogEntry>, at = "12:00"): LogEntry => ({
  id: date + at,
  date,
  kind: "weigh-in",
  createdAt: `${date}T${at}:00Z`,
  source: "app",
  ...p,
});

describe("scale trends", () => {
  it("keeps the latest reading of each day and skips missing fields", () => {
    const logs = [
      weigh("2026-12-01", { weightLb: 180, bodyFatPct: 18 }, "07:00"),
      weigh("2026-12-01", { weightLb: 181 }, "20:00"),
      weigh("2026-12-02", { weightLb: 179.6, waterPct: 55 }),
      { ...weigh("2026-12-03", {}), kind: "run" as const, distanceMi: 3 },
    ];
    expect(dailyReadings(logs, "weightLb")).toEqual([
      { date: "2026-12-01", value: 181 },
      { date: "2026-12-02", value: 179.6 },
    ]);
    expect(dailyReadings(logs, "bodyFatPct")).toEqual([{ date: "2026-12-01", value: 18 }]);
    expect(dailyReadings(logs, "waterPct")).toEqual([{ date: "2026-12-02", value: 55 }]);
    expect(dailyReadings(logs, "muscleMassLb")).toEqual([]);
  });

  it("averages the trailing 7 days, not the last 7 readings", () => {
    const r = [
      { date: "2026-12-01", value: 180 },
      { date: "2026-12-05", value: 178 },
      { date: "2026-12-09", value: 176 }, // Dec 1 falls out of the window
    ];
    expect(rollingAverage(r).map((p) => p.value)).toEqual([180, 179, 177]);
    expect(latestAverage(r)).toEqual({ date: "2026-12-09", value: 177 });
    expect(latestAverage([])).toBeNull();
  });

  it("projects the date a falling trend reaches the target", () => {
    // Body fat 20% falling 0.1 per day for 28 days.
    const r = Array.from({ length: 28 }, (_, i) => ({ date: addDays("2026-12-01", i), value: 20 - i * 0.1 }));
    const p = projectTarget(r, 15);
    expect(p).not.toBeNull();
    expect(p).not.toBe("reached");
    if (p && p !== "reached") {
      expect(p.perWeek).toBeCloseTo(-0.7, 1);
      // Latest average ≈ 17.6 (mean of the last 7), ~26 days more at 0.1/day.
      expect(p.date >= "2027-01-20" && p.date <= "2027-01-25").toBe(true);
    }
  });

  it("gives no projection when the trend goes the wrong way or data is thin", () => {
    const up = Array.from({ length: 21 }, (_, i) => ({ date: addDays("2026-12-01", i), value: 18 + i * 0.05 }));
    expect(projectTarget(up, 15)).toBeNull();
    const thin = [0, 3, 6].map((i) => ({ date: addDays("2026-12-01", i), value: 18 - i * 0.1 }));
    expect(projectTarget(thin, 15)).toBeNull();
  });
});

const ex = (id: string, qualities?: Exercise["qualities"]): Exercise => ({
  id,
  name: id,
  movement: "pull",
  qualities,
  state: { method: "bodyweight", variation: "Pull-up", testedMax: null, repsPerSet: null, needsRetest: false },
});
const item = (p: Partial<PlanItem>): PlanItem => ({
  id: "i",
  title: "Ring rows and handstand",
  kind: "session",
  area: "Strength",
  start: "2026-12-01",
  end: "2026-12-01",
  status: "todo",
  owner: "me",
  detail: "",
  results: "",
  ...p,
});

describe("qualities come from data", () => {
  it("uses the item's own qualities first", () => {
    expect(itemQualities(item({ qualities: ["gymnastics", "strength"] }))).toEqual(["strength", "gymnastics"]);
  });
  it("unions a strength session's exercises, ignoring the title", () => {
    expect(itemQualities(item({}), [ex("a"), ex("b", ["strength", "gymnastics"])])).toEqual(["strength", "gymnastics"]);
    expect(itemQualities(item({}), [])).toEqual(["strength"]);
  });
  it("falls back to the area, and non-training items have none", () => {
    expect(itemQualities(item({ area: "Run", title: "Sprint intervals" }))).toEqual(["endurance"]);
    expect(itemQualities(item({ area: "Race" }))).toEqual([]);
  });
  it("tags logs from their exercise or item", () => {
    const exs = [ex("pullups", ["strength", "gymnastics"])];
    const items = [item({ id: "r1", area: "Run", qualities: ["speed", "cardio"] })];
    const base = { id: "l", date: "2026-12-01", createdAt: "x", source: "app" as const };
    expect(logQualities({ ...base, kind: "strength", exerciseId: "pullups" }, exs, items)).toEqual(["strength", "gymnastics"]);
    expect(logQualities({ ...base, kind: "run", itemId: "r1" }, exs, items)).toEqual(["speed", "cardio"]);
    expect(logQualities({ ...base, kind: "run" }, exs, items)).toEqual(["endurance"]);
    expect(logQualities({ ...base, kind: "weigh-in" }, exs, items)).toEqual([]);
  });
});

describe("which scale", () => {
  const logs = [
    weigh("2026-12-01", { weightLb: 190, scale: "Bathroom" }),
    weigh("2026-12-02", { weightLb: 189 }),
    weigh("2026-12-03", { weightLb: 186, scale: "Gym InBody" }),
    weigh("2026-12-04", { weightLb: 189, scale: "bathroom " }),
    weigh("2026-12-05", { weightLb: 188, scale: "Bathroom" }),
  ];

  it("lists scales most recent first, without duplicates", () => {
    expect(scalesUsed(logs)).toEqual(["Bathroom", "Gym InBody"]);
    expect(scalesUsed([])).toEqual([]);
  });

  it("finds each switch and skips weigh-ins with no scale", () => {
    expect(scaleChanges(logs)).toEqual([
      { date: "2026-12-03", from: "Bathroom", to: "Gym InBody" },
      { date: "2026-12-04", from: "Gym InBody", to: "bathroom" },
    ]);
  });
});

describe("weekChange", () => {
  const d = (date: string, value: number) => ({ date, value });
  it("compares this week's average with last week's", () => {
    expect(weekChange([d("2026-11-26", 200), d("2026-11-27", 200), d("2026-12-03", 198), d("2026-12-04", 198)], "2026-12-04")).toBe(-2);
  });
  it("is null when the latest weigh-in is stale", () => {
    expect(weekChange([d("2026-11-01", 200), d("2026-11-20", 198)], "2026-12-04")).toBeNull();
  });
  it("is null when there's no weigh-in near a week ago", () => {
    expect(weekChange([d("2026-10-01", 205), d("2026-12-03", 198)], "2026-12-04")).toBeNull();
  });
});
