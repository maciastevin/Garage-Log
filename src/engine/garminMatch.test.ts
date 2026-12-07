import { describe, expect, it } from "vitest";
import type { GarminActivity, LogEntry, PlanItem } from "../data/model";
import { areasFor, candidatesFor, planRunImport } from "./garminMatch";

const gRun = (date: string, mi: number, hms = "063000"): LogEntry => ({
  id: `garmin-${date.replace(/-/g, "")}${hms}`,
  date,
  kind: "run",
  createdAt: "now",
  source: "garmin",
  title: "Tulsa Running",
  distanceMi: mi,
  durationMin: mi * 10,
  avgHr: 150,
});
const runItem = (id: string, date: string, p: Partial<PlanItem> = {}): PlanItem => ({
  id,
  title: "Easy run",
  kind: "session",
  area: "Run",
  start: date,
  end: date,
  status: "todo",
  owner: "me",
  detail: "",
  results: "",
  ...p,
});

describe("Garmin runs", () => {
  it("links a run to that day's planned run and completes it", () => {
    const p = planRunImport([gRun("2026-12-03", 2.5)], [], [runItem("r", "2026-12-03")]);
    expect(p.complete).toEqual(["r"]);
    expect(p.create[0].itemId).toBe("r");
    expect(p.merge).toEqual([]);
  });

  it("merges into a run you logged by hand instead of adding a second", () => {
    const manual: LogEntry = { id: "m1", date: "2026-12-03", kind: "run", createdAt: "x", source: "app", distanceMi: 2.4, itemId: "r", note: "felt good" };
    const p = planRunImport([gRun("2026-12-03", 2.52)], [manual], [runItem("r", "2026-12-03", { status: "done" })]);
    expect(p.create).toEqual([]);
    expect(p.merge).toEqual([{ logId: "m1", patch: expect.objectContaining({ distanceMi: 2.52, garminActivityId: "garmin-20261203063000" }) }]);
  });

  it("adds an unplanned run on its own, and skips runs already synced or merged", () => {
    const merged: LogEntry = { id: "m1", date: "2026-12-01", kind: "run", createdAt: "x", source: "app", distanceMi: 3, garminActivityId: "garmin-20261201063000" };
    const p = planRunImport([gRun("2026-12-01", 3), gRun("2026-12-02", 1)], [merged], []);
    expect(p.create.map((l) => l.id)).toEqual(["garmin-20261202063000"]);
    expect(p.create[0].itemId).toBeUndefined();
  });

  it("doesn't merge runs of very different length", () => {
    const manual: LogEntry = { id: "m1", date: "2026-12-03", kind: "run", createdAt: "x", source: "app", distanceMi: 1 };
    expect(planRunImport([gRun("2026-12-03", 3)], [manual], []).create).toHaveLength(1);
  });
});

describe("other activities", () => {
  const a = (id: string, typeKey: string, date = "2026-12-02", linkedTo?: string): GarminActivity => ({ id, activityId: id, date, startTimeLocal: `${date} 17:00:00`, typeKey, title: typeKey, linkedTo });
  it("maps types to plan areas", () => {
    expect(areasFor("strength_training")).toEqual(["Strength"]);
    expect(areasFor("yoga")).toEqual(["Morning", "Mobility"]);
    expect(areasFor("trail_running")).toEqual(["Run"]);
  });
  it("offers same-day, fitting, unlinked activities for a workout, best fit first", () => {
    const acts = [a("y", "yoga"), a("s", "strength_training"), a("old", "strength_training", "2026-12-01"), a("other", "strength_training", "2026-12-02", "x_2026-12-02"), a("run", "running")];
    expect(candidatesFor({ id: "pull_2026-12-02", date: "2026-12-02", area: "Strength" }, acts).map((x) => x.id)).toEqual(["s", "y"]);
  });
});

describe("moving time backfill", () => {
  it("corrects Garmin runs saved with elapsed time, not ones edited by hand", () => {
    const saved = [
      { id: "garmin-1", date: "2026-11-21", kind: "run", source: "garmin", durationMin: 36.1, distanceMi: 1.09, createdAt: "x" },
      { id: "garmin-2", date: "2026-11-22", kind: "run", source: "garmin", durationMin: 30, distanceMi: 3, createdAt: "x", updatedAt: "y" },
    ] as LogEntry[];
    const incoming = [
      { id: "garmin-1", date: "2026-11-21", kind: "run", source: "garmin", durationMin: 11.4, distanceMi: 1.09, createdAt: "x" },
      { id: "garmin-2", date: "2026-11-22", kind: "run", source: "garmin", durationMin: 27, distanceMi: 3, createdAt: "x" },
    ] as LogEntry[];
    const plan = planRunImport(incoming, saved, []);
    expect(plan.merge).toEqual([{ logId: "garmin-1", patch: { durationMin: 11.4 } }]);
    expect(plan.create).toEqual([]);
  });
});

describe("deleted Garmin runs stay deleted", () => {
  it("never re-creates a run you deleted", async () => {
    const { planRunImport, garminIdsOf } = await import("./garminMatch");
    const run = { id: "garmin-1", date: "2026-12-03", kind: "run", source: "garmin", distanceMi: 3, durationMin: 25, createdAt: "x" } as never;
    expect(planRunImport([run], [], [], []).create).toHaveLength(1);
    expect(planRunImport([run], [], [], ["garmin-1"]).create).toHaveLength(0);
    expect(garminIdsOf({ id: "garmin-1", source: "garmin" })).toEqual(["garmin-1"]);
    expect(garminIdsOf({ id: "l-1", source: "app", garminActivityId: "garmin-2" })).toEqual(["garmin-2"]);
    expect(garminIdsOf({ id: "l-1", source: "app" })).toEqual([]);
  });
});

describe("late Garmin run and a planned run logged by hand (Dec 2026)", () => {
  it("merges on time when the typed distance was off", () => {
    const manual = { id: "m1", kind: "run", source: "app", createdAt: "2026-12-05T20:00:00Z", date: "2026-12-05", itemId: "long", title: "Long run 2.5 mi easy (ran 1.7 mi)", distanceMi: 1.7, durationMin: 25 } as LogEntry;
    const g = { id: "garmin-20261205120000", kind: "run", source: "garmin", createdAt: "2026-12-05T21:00:00Z", date: "2026-12-05", title: "Tulsa Running", distanceMi: 2.2, durationMin: 24 } as LogEntry;
    const p = planRunImport([g], [manual], []);
    expect(p.create).toEqual([]);
    expect(p.merge[0]).toMatchObject({ logId: "m1", patch: { distanceMi: 2.2, garminActivityId: g.id, title: "Long run 2.5 mi easy" } });
  });
});
