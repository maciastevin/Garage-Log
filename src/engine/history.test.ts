import { describe, expect, it } from "vitest";
import type { LogEntry } from "../data/model";
import { dotSize, groupByDay, liftMinutes, weekGrid } from "./history";
import type { Workout } from "./workout";

const log = (id: string, date: string, kind: LogEntry["kind"], extra: Partial<LogEntry> = {}): LogEntry =>
  ({ id, date, kind, title: id, createdAt: `${date}T${extra.createdAt ?? "12:00:00Z"}`, ...extra } as LogEntry);

describe("history grid", () => {
  const today = "2026-12-02"; // Wednesday
  const workouts = [{ id: "legs_2026-11-30", date: "2026-11-30", status: "finished", startedAt: "2026-11-30T17:00:00Z", finishedAt: "2026-11-30T17:52:00Z" } as Workout];
  const logs = [
    log("hack", "2026-11-30", "strength", { workoutId: "legs_2026-11-30" }),
    log("lunge", "2026-11-30", "strength", { workoutId: "legs_2026-11-30" }),
    log("run", "2026-12-01", "run", { durationMin: 31 }),
    log("am", "2026-12-01", "mobility"),
    log("meal", "2026-12-01", "meal"),
    log("old", "2026-11-24", "strength"),
  ];
  const g = weekGrid(logs, workouts, today, 3);

  it("rows run Monday to Sunday, newest week first", () => {
    expect(g.map((w) => w.start)).toEqual(["2026-11-30", "2026-11-23", "2026-11-16"]);
    expect(g[0].days[6]).toMatchObject({ date: "2026-12-06", future: true });
  });

  it("counts workout time once, runs by duration, other entries at a flat estimate", () => {
    expect(g[0].days[0]).toMatchObject({ minutes: 52, count: 2 });
    expect(g[0].days[1]).toMatchObject({ minutes: 46, count: 2 });
    expect(g[0]).toMatchObject({ minutes: 98, activeDays: 2 });
    expect(g[1].days[1]).toMatchObject({ minutes: 10, count: 1 });
  });

  it("estimates a lift logged outside a workout from its sets", () => {
    const sets = (n: number) => Array.from({ length: n }, () => ({ reps: 8 }));
    expect(liftMinutes(log("bw", "2026-12-01", "strength", { sets: sets(4) } as Partial<LogEntry>))).toBe(12);
    expect(liftMinutes(log("max", "2026-12-01", "strength", { sets: sets(1) } as Partial<LogEntry>))).toBe(5);
    expect(liftMinutes(log("none", "2026-12-01", "strength"))).toBe(10);
  });

  it("sizes dots by minutes", () => {
    expect([0, 10, 30, 60].map(dotSize)).toEqual([0, 1, 2, 3]);
  });

  it("groups entries by day, newest first", () => {
    const d = groupByDay(logs);
    expect(d.map((x) => x.date)).toEqual(["2026-12-01", "2026-11-30", "2026-11-24"]);
    expect(d[0].logs).toHaveLength(3);
  });
});
