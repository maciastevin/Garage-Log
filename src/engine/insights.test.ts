import { describe, expect, it } from "vitest";
import type { LogEntry, PlanItem } from "../data/model";
import { changeOver } from "./body";
import { progressInsights, span, strengthInsight } from "./insights";
import type { Exercise } from "./types";

let n = 0;
const log = (p: Partial<LogEntry>): LogEntry => ({ id: `l${n++}`, createdAt: `${p.date}T12:00:00Z`, title: "x", ...p } as LogEntry);
const hack: Exercise = { id: "hack", name: "Hack squat", movement: "legs", state: { method: "two-set", weightKg: 104, incrementKg: 2.27 } };
const pull: Exercise = { id: "pullups", name: "Pull-ups", movement: "pull", isPullup: true, state: { method: "bodyweight", step: "Strict pull-up", testedMax: 8 } as unknown as Exercise["state"] };
const lb = (x: number) => x * 0.45359237;
const today = "2026-12-16";

describe("progress insights", () => {
  const logs = [
    log({ date: "2026-11-30", kind: "strength", exerciseId: "hack", method: "two-set", sets: [{ reps: 10, weightKg: lb(230) }] }),
    log({ date: "2026-12-14", kind: "strength", exerciseId: "hack", method: "two-set", sets: [{ reps: 11, weightKg: lb(240) }] }),
    log({ date: "2026-12-01", kind: "strength", exerciseId: "pullups", method: "bodyweight", sets: [{ reps: 4 }, { reps: 4 }] }),
    log({ date: "2026-12-15", kind: "strength", exerciseId: "pullups", method: "bodyweight", sets: [{ reps: 5 }, { reps: 5 }] }),
    ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((i) => log({ date: `2026-12-${String(i + 1).padStart(2, "0")}`, kind: "weigh-in", weightLb: 194 - i * 0.2 })),
    log({ date: "2026-12-08", kind: "run", distanceMi: 3 }),
    log({ date: "2026-12-15", kind: "run", distanceMi: 5 }),
  ];
  const items = [
    { id: "a", kind: "session", title: "Pull", area: "Strength", start: "2026-12-14", end: "2026-12-14", status: "done" },
    { id: "b", kind: "session", title: "Run", area: "Run", start: "2026-12-16", end: "2026-12-16", status: "todo" },
  ] as PlanItem[];

  it("says how long a stretch was", () => {
    expect([1, 5, 7, 13, 14, 20].map(span)).toEqual(["in 1 day", "in 5 days", "in 1 week", "in 2 weeks", "in 2 weeks", "in 3 weeks"]);
  });

  it("picks the biggest strength gain", () => {
    // Pull-ups +1 of 4 (25%) beats hack +10 lb of 230 (4%).
    expect(strengthInsight(logs, [hack, pull], today, "lb")).toBe("Pull-ups up 1 rep per set in 2 weeks.");
    expect(strengthInsight(logs, [hack], today, "lb")).toBe("Hack squat top set up 10 lb in 2 weeks.");
  });

  it("gives up to three sentences: week, strength, weight", () => {
    const s = progressInsights({ logs, items, exercises: [hack, pull], today, weightUnit: "lb", distanceUnit: "mi" });
    expect(s).toEqual(["On track: 1 done, 1 still to come this week.", "Pull-ups up 1 rep per set in 2 weeks.", "Weight down 1.4 lb vs a week ago (7-day average)."]);
  });
  it("says how far behind, judged on sessions due by today", () => {
    const behind = [
      { id: "x", kind: "session", title: "Pull", area: "Strength", start: "2026-12-14", end: "2026-12-14", status: "todo" },
      { id: "y", kind: "session", title: "Run", area: "Run", start: "2026-12-18", end: "2026-12-18", status: "todo" },
    ] as unknown as Parameters<typeof progressInsights>[0]["items"];
    expect(progressInsights({ logs: [], items: behind, exercises: [], today, weightUnit: "lb", distanceUnit: "mi" })[0]).toBe("1 behind: 0 of 1 sessions due so far are done, 1 still to come.");
  });

  it("measures the 7-day average change", () => {
    expect(changeOver([{ date: "2026-12-01", value: 190 }])).toBeNull();
    expect(changeOver([{ date: "2026-12-01", value: 190 }, { date: "2026-12-03", value: 189 }])).toBeNull();
    expect(changeOver([{ date: "2026-12-01", value: 190 }, { date: "2026-12-09", value: 188 }])).toEqual({ delta: -2, days: 8 });
  });
});
