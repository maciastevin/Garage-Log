import { describe, expect, it } from "vitest";
import type { LogEntry, PlanItem } from "../data/model";
import { weekStart } from "./dates";
import { parseCsv, parseDuration, parseGarminCsv } from "./garmin";
import { logsToRows, toCsv } from "./sheet";
import { activeDays, currentStreak, strengthSeries, weekCompletion, weeklyMiles, progressWarmupDaysLeft } from "./stats";

const log = (p: Partial<LogEntry>): LogEntry => ({
  id: Math.random().toString(36),
  date: "2026-12-01",
  kind: "run",
  createdAt: "2026-12-01T12:00:00Z",
  source: "app",
  ...p,
});

describe("dates", () => {
  it("weekStart is Monday", () => {
    expect(weekStart("2026-11-30")).toBe("2026-11-30"); // Monday
    expect(weekStart("2026-12-06")).toBe("2026-11-30"); // Sunday
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
  });
});

describe("streak", () => {
  it("counts back from today, or from yesterday if today is open", () => {
    const days = new Set(["2026-12-01", "2026-12-02", "2026-12-03"]);
    expect(currentStreak(days, "2026-12-03")).toBe(3);
    expect(currentStreak(days, "2026-12-04")).toBe(3);
    expect(currentStreak(days, "2026-12-05")).toBe(0);
  });
  it("counts done plan sessions", () => {
    const item = { kind: "session", status: "done", end: "2026-12-02", doneAt: "2026-12-02T18:00:00Z" } as PlanItem;
    expect(activeDays([], [item]).has("2026-12-02")).toBe(true);
  });
});

describe("weeklyMiles", () => {
  it("buckets runs by Monday week", () => {
    const w = weeklyMiles(
      [log({ date: "2026-12-01", distanceMi: 2 }), log({ date: "2026-12-05", distanceMi: 3.1 }), log({ date: "2026-12-08", distanceMi: 2.5 })],
      "2026-12-08",
      2
    );
    expect(w).toEqual([
      { week: "2026-11-30", miles: 5.1 },
      { week: "2026-12-07", miles: 2.5 },
    ]);
  });
});

describe("strengthSeries", () => {
  it("splits tests and work, using the weakest set for bodyweight work", () => {
    const s = strengthSeries(
      [
        log({ kind: "strength", exerciseId: "p", sessionKind: "test", method: "bodyweight", sets: [{ reps: 10 }], date: "2026-11-30" }),
        log({ kind: "strength", exerciseId: "p", sessionKind: "work", method: "bodyweight", sets: [{ reps: 5 }, { reps: 4 }], date: "2026-12-03" }),
      ],
      "p"
    );
    expect(s.tests.map((p) => p.value)).toEqual([10]);
    expect(s.work.map((p) => p.value)).toEqual([4]);
  });
});

describe("weekCompletion", () => {
  it("counts done or logged sessions in the current week", () => {
    const items = [
      { id: "a", kind: "session", status: "done", start: "2026-11-30", end: "2026-11-30" },
      { id: "b", kind: "session", status: "todo", start: "2026-12-01", end: "2026-12-01" },
      { id: "c", kind: "session", status: "todo", start: "2026-12-02", end: "2026-12-02" },
      { id: "d", kind: "phase", status: "todo", start: "2026-11-30", end: "2026-12-27" },
      // Not training sessions: the daily routine, the weekly review, a skipped session.
      { id: "am", kind: "session", status: "todo", start: "2026-11-30", end: "2026-12-06", area: "Morning" },
      { id: "rev", kind: "session", status: "todo", start: "2026-12-06", end: "2026-12-06", area: "Review" },
      { id: "sk", kind: "session", status: "skipped", start: "2026-12-03", end: "2026-12-03" },
    ] as PlanItem[];
    expect(weekCompletion(items, [log({ itemId: "b" })], "2026-12-02")).toEqual({ done: 2, planned: 3, due: 2 });
  });
  it("counts only training days, not meals or weigh-ins", () => {
    const logs = [log({ date: "2026-12-01", kind: "meal" }), log({ date: "2026-12-01", kind: "weigh-in" }), log({ date: "2026-12-02", kind: "strength" }), log({ date: "2026-12-03", kind: "readiness" })];
    expect([...activeDays(logs, [])]).toEqual(["2026-12-02"]);
  });
});

describe("Garmin CSV import", () => {
  const csv = [
    '﻿Activity Type,Date,Favorite,Title,Distance,Calories,Time,Avg HR',
    'Running,2026-11-20 06:31:04,false,"Tulsa Running",3.11,"312",00:32:15,148',
    'Strength,2026-11-21 12:00:00,false,Lunch,0.00,200,00:40:00,110',
    'Treadmill Running,2026-11-22 05:10:00,false,Treadmill,"1,234.5",50,1:02:03,',
  ].join("\r\n");

  it("parses quoted CSV", () => {
    expect(parseCsv('a,"b,c","d""e"\n1,2,3')).toEqual([
      ["a", "b,c", 'd"e'],
      ["1", "2", "3"],
    ]);
  });

  it("parses durations", () => {
    expect(parseDuration("00:32:15")).toBe(32.3);
    expect(parseDuration("32:15")).toBe(32.3);
    expect(parseDuration("x")).toBeUndefined();
  });

  it("keeps runs only and converts units", () => {
    const runs = parseGarminCsv(csv, "mi", "now");
    expect(runs).toHaveLength(2);
    expect(runs[0]).toMatchObject({
      id: "garmin-20261120063104",
      date: "2026-11-20",
      title: "Tulsa Running",
      distanceMi: 3.11,
      durationMin: 32.3,
      avgHr: 148,
      source: "garmin",
    });
    expect(runs[1].distanceMi).toBe(1234.5);
    expect(parseGarminCsv(csv, "km", "now")[0].distanceMi).toBe(1.93);
  });

  it("rejects a non-Garmin file", () => {
    expect(() => parseGarminCsv("a,b\n1,2", "mi")).toThrow(/Garmin/);
  });
});

describe("sheet export", () => {
  it("makes rows oldest first and escapes CSV", () => {
    const rows = logsToRows([
      log({ date: "2026-12-02", kind: "strength", exerciseName: "Dips", sets: [{ reps: 6 }, { reps: 6 }], note: 'felt "good", strong' }),
      log({ date: "2026-12-01", distanceMi: 2, durationMin: 21 }),
    ]);
    expect(rows[0][0]).toBe("2026-12-01");
    expect(rows[1][3]).toBe("6, 6");
    expect(toCsv([rows[1]])).toContain('"felt ""good"", strong"');
  });
  it("writes lift weights in the user's unit", () => {
    const l = log({ kind: "strength", exerciseName: "Hack squat", sets: [{ reps: 10, weightKg: 61.23 }] });
    expect(logsToRows([l], "lb")[0][3]).toBe("10@135lb");
    expect(logsToRows([l], "kg")[0][3]).toBe("10@61kg");
    expect(logsToRows([l])[0][3]).toBe("10@61kg");
  });
});

describe("progressWarmupDaysLeft", () => {
  const l = (date: string, kind: LogEntry["kind"] = "weigh-in") => ({ id: date + kind, date, kind, title: "" }) as LogEntry;
  it("waits a week from the first log, then shows everything", () => {
    expect(progressWarmupDaysLeft([], "2026-12-07")).toBe(7);
    expect(progressWarmupDaysLeft([l("2026-12-07")], "2026-12-07")).toBe(6);
    expect(progressWarmupDaysLeft([l("2026-12-07")], "2026-12-12")).toBe(1);
    expect(progressWarmupDaysLeft([l("2026-12-07")], "2026-12-13")).toBe(0);
  });
  it("ignores check-ins", () => {
    expect(progressWarmupDaysLeft([l("2026-11-01", "checkin")], "2026-12-07")).toBe(7);
  });
});
