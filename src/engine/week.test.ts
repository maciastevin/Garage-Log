import { describe, expect, it } from "vitest";
import type { LogEntry, PlanItem } from "../data/model";
import { weekDays } from "./week";

const item = (id: string, start: string, end = start, status: PlanItem["status"] = "todo"): PlanItem =>
  ({ id, kind: "session", title: id, area: "Strength", start, end, status } as PlanItem);
const log = (date: string, kind: LogEntry["kind"]): LogEntry =>
  ({ id: date + kind, date, kind, title: kind, createdAt: date + "T12:00:00Z" } as LogEntry);

describe("week strip", () => {
  // Week of Mon Nov 30 – Sun Dec 6, 2026; today is Wed Dec 2.
  const items = [
    item("legs", "2026-11-30", "2026-11-30", "done"),
    item("pull", "2026-12-01"),
    item("push", "2026-12-02", "2026-12-02", "done"),
    item("run", "2026-12-02"),
    item("long", "2026-12-05"),
    item("skip", "2026-12-06", "2026-12-06", "skipped"),
    item("am", "2026-11-30", "2026-12-27"),
  ];
  const days = weekDays(items, [log("2026-12-03", "run"), log("2026-12-04", "meal")], "2026-12-02", "2026-12-02");

  it("runs Monday to Sunday", () => {
    expect(days.map((d) => d.date)).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
  });

  it("marks each day", () => {
    expect(days.map((d) => d.mark)).toEqual(["done", "missed", "partial", "done", "rest", "planned", "rest"]);
    expect(days[2]).toMatchObject({ sessions: 2, done: 1 });
  });

  it("starts on Monday from any day of the week", () => {
    expect(weekDays([], [], "2026-12-06", "2026-12-02")[0].date).toBe("2026-11-30");
  });
});
