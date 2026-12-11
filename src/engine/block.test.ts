import { describe, expect, it } from "vitest";
import type { PlanItem } from "../data/model";
import { blockWeeks } from "./block";

const item = (id: string, kind: PlanItem["kind"], title: string, start: string, end = start, area: PlanItem["area"] = "Strength"): PlanItem => ({
  id, title, kind, area, start, end, status: "todo", owner: "me", detail: "", results: "",
});

describe("block weeks", () => {
  const items = [
    item("p2", "phase", "Block 2", "2026-12-28", "2027-01-24", "Plan"),
    item("a", "session", "Easy movement (break)", "2026-12-29"),
    item("b", "session", "Foundation screen", "2027-01-04"),
    item("c", "session", "Pull + hip reset", "2027-01-12"),
    item("d", "session", "Test day 1", "2027-01-19"),
  ];
  it("gives each week its job", () => {
    const b = blockWeeks(items, "2027-01-12", true)!;
    expect(b.phase.id).toBe("p2");
    expect(b.weeks.map((w) => w.job)).toEqual(["break", "evaluate", "correct", "test"]);
    expect(b.weeks.find((w) => w.current)!.n).toBe(3);
    expect(blockWeeks(items, "2027-01-12", false)!.weeks[2].job).toBe("build");
  });
  it("no phase → nothing", () => {
    expect(blockWeeks([], "2027-01-12", false)).toBeNull();
  });
});
