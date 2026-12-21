import { describe, expect, it } from "vitest";
import type { PlanItem } from "../data/model";
import { blockWeeks, testNeedsScreen } from "./block";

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

describe("season", () => {
  it("reads each block's step and warns when intensity is ahead of the foundation", async () => {
    const { phaseStep, seasonNote } = await import("./block");
    expect(phaseStep({ title: "Block 4 · Add intensity: weighted, intervals", detail: "" })).toBe(4);
    expect(phaseStep({ title: "Block 6 · Peak and taper", detail: "" })).toBe(5);
    expect(phaseStep({ title: "Block 2", detail: "Evaluate, correct, build" })).toBe(2);
    expect(phaseStep({ title: "Block 1 · Starter block", detail: "" })).toBe(3);
    expect(phaseStep({ title: "Block 9", detail: "" })).toBeNull();
    const ps = [item("b4", "phase", "Block 4 · Add intensity", "2027-02-22", "2027-03-21", "Plan")];
    expect(seasonNote(ps, ["hips and legs"], "2027-01-12")).toMatch(/^Block 4 · Add intensity plans heavier work\. Still at Correct: hips and legs\. That area stays at Build/);
    expect(seasonNote(ps, [], "2027-01-12")).toMatch(/^Intensity blocks start only when/);
  });
});

describe("break milestones and the test gate (page review, Dec 18, Plan fix 1)", () => {
  const it2 = (p: Partial<PlanItem>): PlanItem => ({ id: p.title!, kind: "session", area: "Strength", status: "todo", owner: "me", detail: "", results: "", start: "", end: "", title: "", ...p });
  const items = [
    it2({ kind: "phase", title: "Block 1", start: "2026-11-30", end: "2027-01-10", area: "Plan" }),
    it2({ kind: "milestone", title: "Christmas break", start: "2026-12-21", end: "2027-01-03", area: "Plan" }),
    it2({ title: "Walk", area: "Run", start: "2026-12-22", end: "2026-12-22" }),
    it2({ title: "Legs", start: "2026-12-14", end: "2026-12-14" }),
  ];
  it("a week covered by a break milestone reads Break, with or without sessions", () => {
    const b = blockWeeks(items, "2026-12-18", true)!;
    expect(b.weeks[3].job).toBe("break"); // Dec 21–27, one walk
    expect(b.weeks[4].job).toBe("break"); // Dec 28 – Jan 3, nothing planned
    expect(b.weeks[2].job).toBe("correct");
  });
  it("a test day needs a saved screen; a retest doesn't", () => {
    expect(testNeedsScreen("Legs · test day", false)).toBe(true);
    expect(testNeedsScreen("Legs · test day", true)).toBe(false);
    expect(testNeedsScreen("Legs", false)).toBe(false);
    expect(testNeedsScreen("Foundation retest", false)).toBe(false);
    expect(testNeedsScreen("Test day 2", false)).toBe(true);
    expect(testNeedsScreen("2-mile benchmark", false)).toBe(false);
  });
});

describe("the screen session (page review, Dec 18, Today fix 1)", () => {
  it("knows the plan's foundation screen session", async () => {
    const { isScreenSession } = await import("./block");
    expect(isScreenSession("Foundation screen")).toBe(true);
    expect(isScreenSession("Foundation check · 30 min")).toBe(true);
    expect(isScreenSession("Foundation retest")).toBe(false);
    expect(isScreenSession("Legs")).toBe(false);
  });
});

describe("screen sessions any saved screen finishes (page review, Dec 19)", () => {
  it("lists today's screen sessions still to do", async () => {
    const { screenSessionsDue } = await import("./block");
    const s = (id: string, title: string, status = "todo") => ({ id, kind: "session", title, start: "2026-12-07", end: "2026-12-07", status }) as unknown as PlanItem;
    expect(screenSessionsDue([s("a", "Foundation screen"), s("b", "Legs"), s("c", "Foundation screen", "done")], "2026-12-07").map((i) => i.id)).toEqual(["a"]);
    expect(screenSessionsDue([s("a", "Foundation screen")], "2026-12-08")).toEqual([]);
  });
});
