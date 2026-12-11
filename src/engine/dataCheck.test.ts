import { describe, expect, it } from "vitest";
import type { LogEntry, PlanItem } from "../data/model";
import { dataCheck } from "./dataCheck";
import type { Workout } from "./workout";

const item = (id: string, p: Partial<PlanItem> = {}) => ({ id, kind: "session", title: id, area: "Strength", start: "2026-12-14", end: "2026-12-14", status: "todo", owner: "me", detail: "", results: "", ...p }) as PlanItem;
const log = (id: string, p: Partial<LogEntry>) => ({ id, createdAt: "2026-12-01T12:00:00Z", source: "app", date: "2026-12-01", kind: "run", ...p }) as LogEntry;

describe("data check", () => {
  it("is quiet on clean data", () => {
    expect(dataCheck([item("a")], [log("l", { itemId: "a" })], [], "2026-12-02")).toEqual([]);
  });
  it("finds spreadsheet errors and bad dates in the plan", () => {
    const issues = dataCheck([item("legs", { detail: "#ERROR!" }), item("x", { start: "Dec 1" }), item("y", { start: "2026-12-05", end: "2026-12-04" })], [], [], "2026-12-02");
    expect(issues.map((i) => i.key)).toEqual(["err-legs-detail", "date-x", "range-y"]);
    expect(issues[2].fixes[0]).toMatchObject({ type: "item-patch", patch: { end: "2026-12-05" } });
    expect(issues[0].fixes[0].type).toBe("ask");
  });
  it("flags typos, orphans and duplicate meals", () => {
    const logs = [
      log("s", { kind: "strength", exerciseName: "Hack squat", sets: [{ reps: 10, weightKg: 1043 }] }),
      log("m", { kind: "meal", title: "Soup", kcal: 40000 }),
      log("w", { kind: "weigh-in", weightLb: 20.7 }),
      log("o", { itemId: "gone" }),
      log("d1", { kind: "meal", title: "Soup", kcal: 400, time: "17:34", date: "2026-11-30" }),
      log("d2", { kind: "meal", title: "Soup", kcal: 400, time: "17:34", date: "2026-12-01", createdAt: "2026-12-01T12:05:00Z" }),
    ];
    const keys = dataCheck([], logs, [], "2026-12-02").map((i) => i.key);
    expect(keys).toEqual(["set-s", "meal-m", "weigh-w", "orphan-o", "dup-d2"]);
  });
  it("finds workouts left open", () => {
    const w = { id: "w1", title: "Legs", date: "2026-11-30", status: "active" } as Workout;
    expect(dataCheck([], [], [w], "2026-12-02")[0].fixes[0].type).toBe("workout-finish");
    expect(dataCheck([], [], [{ ...w, date: "2026-12-01" }], "2026-12-02")).toEqual([]);
  });

  it("flags quality tests without conditions and incomplete screens (Dec 2026)", () => {
    const t = log("t1", { kind: "benchmark", benchmarkId: "t-pushups", value: 20, date: "2026-12-01" });
    const ok = log("t2", { kind: "benchmark", benchmarkId: "t-pushups", value: 21, date: "2026-12-01", test: { conditions: ["warmup"] } });
    const sc = log("s1", { kind: "screen", date: "2026-12-01", screen: { scores: { lunge: 3 } } });
    const keys = dataCheck([], [t, ok, sc], [], "2026-12-02").map((i) => i.key);
    expect(keys).toEqual(["cond-t1", "screen-s1"]);
  });

  it("summarises health for About (Dec 2026)", async () => {
    const { healthRows } = await import("./dataCheck");
    const t = log("t1", { kind: "benchmark", benchmarkId: "t-pushups", value: 20, date: "2026-12-01" });
    const rows = healthRows({ items: [], logs: [t], workouts: [], today: "2026-12-10", screened: true, missingChecks: 0, garminAt: "2026-12-10T12:00:00Z", backupAt: "2026-11-20T00:00:00Z" });
    expect(rows.map((r) => [r.label, r.value, r.ok])).toEqual([
      ["Data check", "1 to look at", false],
      ["Screen results for every area", "OK", true],
      ["Test conditions saved", "1 missing · 2026-12-01", false],
      ["Garmin", "Synced 2026-12-10", true],
      ["Backup", "Last 2026-11-20", false],
    ]);
  });
});
