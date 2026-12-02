import { describe, expect, it } from "vitest";
import type { LogEntry, PlanItem } from "../data/model";
import { HEADERS, logRow, padRows, planRow, reconcile } from "./sheetSync";

const item = (p: Partial<PlanItem>): PlanItem => ({
  id: "s1",
  title: "Legs",
  kind: "session",
  area: "Strength",
  start: "2026-12-01",
  end: "2026-12-01",
  status: "todo",
  owner: "me",
  detail: "Squat day",
  results: "",
  updatedAt: "2026-11-30T10:00:00Z",
  ...p,
});
const weigh: LogEntry = { id: "w1", date: "2026-12-01", kind: "weigh-in", createdAt: "2026-12-01T07:00:00Z", source: "app", weightLb: 183.4, bodyFatPct: 18.2 };
const meal: LogEntry = { id: "m1", date: "2026-12-01", kind: "meal", createdAt: "2026-12-01T08:00:00Z", source: "app", title: "Eggs", kcal: 450, proteinG: 32, time: "07:30" };
const lift: LogEntry = {
  id: "l1",
  date: "2026-12-01",
  kind: "strength",
  createdAt: "2026-12-01T18:00:00Z",
  source: "app",
  exerciseId: "pullups",
  exerciseName: "Pull-ups",
  sessionKind: "work",
  sets: [{ reps: 6 }, { reps: 6 }],
  outcome: "Same next time.",
};
const LAST = "2026-12-01T20:00:00Z";
const NOW = "2026-12-02T09:00:00Z";
let n = 0;
const ids = () => `new-${++n}`;

/** What the app last wrote, as Sheets would read it back (all strings). */
const asRead = (rows: (string | number)[][]) => rows.map((r) => r.map((c) => String(c)));

describe("sheet sync", () => {
  const items = [item({}), item({ id: "ph", kind: "phase", title: "Phase 1" })];
  const logs = [weigh, meal, lift];
  const first = reconcile(items, logs, {}, "", NOW, ids);

  it("renders every tab with a header, only sessions on Plan", () => {
    expect(first.changes).toEqual([]);
    expect(first.tabs.Plan).toEqual([HEADERS.Plan, planRow(items[0])]);
    expect(first.tabs.Body[1]).toEqual(logRow(weigh));
    expect(first.tabs.Fuel[1].slice(2)).toEqual(["2026-12-01", "07:30", "Eggs", 450, 32, "", ""]);
    expect(first.tabs.Log[1][5]).toBe("6, 6");
  });

  it("changes nothing when the sheet matches the app", () => {
    const sheet = { Plan: asRead(first.tabs.Plan), Log: asRead(first.tabs.Log), Body: asRead(first.tabs.Body), Fuel: asRead(first.tabs.Fuel) };
    const r = reconcile(items, logs, sheet, LAST, NOW, ids);
    expect(r.changes).toEqual([]);
  });

  it("adds rows typed into the sheet without an id", () => {
    const body = [...asRead(first.tabs.Body), ["", "", "2026-12-02", "182.8", "18", "", "", "from the gym scale"]];
    const fuel = [...asRead(first.tabs.Fuel), ["", "", "2026-12-02", "12:15", "Burrito", "900", "40", "", ""]];
    const plan = [...asRead(first.tabs.Plan), ["", "", "2026-12-03", "", "Easy run 3 mi", "Run", "", "", ""]];
    const r = reconcile(items, logs, { Plan: plan, Body: body, Fuel: fuel }, LAST, NOW, ids);
    expect(r.added).toBe(3);
    const w = r.changes.find((c) => c.tab === "Body")!;
    expect(w.op).toBe("set");
    expect(w.data).toMatchObject({ kind: "weigh-in", date: "2026-12-02", weightLb: 182.8, bodyFatPct: 18, note: "from the gym scale" });
    const m = r.changes.find((c) => c.tab === "Fuel")!;
    expect(m.data).toMatchObject({ kind: "meal", title: "Burrito", kcal: 900, proteinG: 40, time: "12:15" });
    const p = r.changes.find((c) => c.tab === "Plan")!;
    expect(p.data).toMatchObject({ kind: "session", title: "Easy run 3 mi", area: "Run", start: "2026-12-03", end: "2026-12-03", status: "todo" });
    // The rewritten tabs now hold the new rows, with their new ids.
    expect(r.tabs.Body.length).toBe(3);
    expect(r.tabs.Body.some((row) => row[0] === w.id)).toBe(true);
  });

  it("lets a row go when its entry was deleted in the app (never brings it back)", () => {
    const sheet = { Fuel: asRead(first.tabs.Fuel) };
    const r = reconcile(items, [weigh, lift], sheet, LAST, NOW, ids);
    expect(r.changes).toEqual([]);
    expect(r.tabs.Fuel).toEqual([HEADERS.Fuel]);
    // The first sync of a sheet made elsewhere still imports rows with ids.
    expect(reconcile(items, [weigh, lift], sheet, "", NOW, ids).added).toBe(1);
  });

  it("applies a sheet edit when the app hasn't changed since the last sync", () => {
    const plan = asRead(first.tabs.Plan);
    plan[1][6] = "done";
    plan[1][2] = "2026-12-02";
    plan[1][3] = "2026-12-02";
    const r = reconcile(items, logs, { Plan: plan }, LAST, NOW, ids);
    expect(r.edited).toBe(1);
    expect(r.changes[0]).toMatchObject({ collection: "items", id: "s1", op: "merge", data: { status: "done", start: "2026-12-02", updatedBy: "sheet" } });
  });

  it("keeps the app's version when both changed and the sheet time isn't later", () => {
    const changed = [item({ status: "done", updatedAt: "2026-12-02T08:00:00Z" })];
    const plan = asRead(first.tabs.Plan);
    plan[1][7] = "Edited in the sheet";
    const r = reconcile(changed, logs, { Plan: plan }, LAST, NOW, ids);
    expect(r.changes).toEqual([]);
    // ...but a later sheet time wins.
    plan[1][1] = "2026-12-02T08:30:00Z";
    const r2 = reconcile(changed, logs, { Plan: plan }, LAST, NOW, ids);
    expect(r2.changes[0].data).toMatchObject({ detail: "Edited in the sheet" });
  });

  it("never changes strength sets from the sheet, but takes the note", () => {
    const log = asRead(first.tabs.Log);
    log[1][5] = "10, 10";
    log[1][10] = "elbow felt fine";
    const r = reconcile(items, logs, { Log: log }, LAST, NOW, ids);
    expect(r.changes).toHaveLength(1);
    expect(r.changes[0].data).toMatchObject({ note: "elbow felt fine" });
    expect(r.changes[0].data).not.toHaveProperty("sets");
    expect(r.changes[0].data).not.toHaveProperty("kind");
  });

  it("skips unusable rows and ignores rows deleted in the sheet", () => {
    const body = [HEADERS.Body, ["", "", "yesterday", "abc", "", "", "", ""]];
    const r = reconcile(items, logs, { Body: body }, LAST, NOW, ids);
    expect(r.skipped).toBe(1);
    expect(r.changes).toEqual([]);
    // w1 wasn't in the sheet: it is written back, not deleted.
    expect(r.tabs.Body.some((row) => row[0] === "w1")).toBe(true);
  });

  it("treats numbers Sheets formats as text as equal", () => {
    const body = asRead(first.tabs.Body);
    body[1][3] = "183.40";
    const r = reconcile(items, logs, { Body: body }, LAST, NOW, ids);
    expect(r.changes).toEqual([]);
  });

  it("reads rows written before the scale column as unchanged, and takes a scale typed in the sheet", () => {
    const old = asRead(first.tabs.Body).map((row) => row.slice(0, 8));
    expect(reconcile(items, logs, { Body: old }, LAST, NOW, ids).changes).toEqual([]);
    const body = asRead(first.tabs.Body);
    body[1][8] = "Gym InBody";
    const r = reconcile(items, logs, { Body: body }, LAST, NOW, ids);
    expect(r.changes).toHaveLength(1);
    expect(r.changes[0].data).toMatchObject({ scale: "Gym InBody" });
  });

  it("pads with blank rows to clear what a longer write left behind", () => {
    expect(padRows([["a", "b"]], 3, 3)).toEqual([["a", "b", ""], ["", "", ""], ["", "", ""]]);
  });
});

describe("formula-looking text", () => {
  it("is written as text and read back without the apostrophe", async () => {
    const { planRow, fieldsFromRow } = await import("./sheetSync");
    const row = planRow({ id: "x", kind: "session", title: "Legs", area: "Strength", start: "2026-12-14", end: "2026-12-14", status: "todo", owner: "me", detail: "+5 lb if you hit both", results: "" } as never);
    expect(row[7]).toBe("'+5 lb if you hit both");
    expect(fieldsFromRow("Plan", row)?.detail).toBe("+5 lb if you hit both");
  });
  it("never copies a #ERROR! cell into the app", async () => {
    const { fieldsFromRow } = await import("./sheetSync");
    const f = fieldsFromRow("Plan", ["x", "", "2026-12-14", "2026-12-14", "Legs", "Strength", "todo", "#ERROR!", ""])!;
    expect("detail" in f).toBe(false);
  });
});
