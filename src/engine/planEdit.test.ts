import { describe, expect, it } from "vitest";
import type { PlanItem } from "../data/model";
import { applyLayout, copyWeek, currentLayout, laterCopies, layoutWarnings, newExercise, nextWeekId, PROGRAMS, sessionKey } from "./planEdit";

const S = (id: string, title: string, area: string, start: string, end = start, extra: Partial<PlanItem> = {}): PlanItem =>
  ({ id, kind: "session", title, area, start, end, status: "todo", results: "", ...extra } as PlanItem);
const items: PlanItem[] = [
  { id: "p0", kind: "phase", title: "Block 1", area: "Plan", start: "2026-11-30", end: "2026-12-27", status: "todo" } as PlanItem,
  S("b1w1legs", "Legs (gym) · find your weights", "Strength", "2026-11-30", "2026-11-30", { status: "done", results: "found 10 @ 230" }),
  S("b1w1pull", "Pull · test day", "Strength", "2026-12-02"),
  S("b1w1run", "Easy run 25 min + core", "Run", "2026-12-03"),
  S("b1w1push", "Push · test day", "Strength", "2026-12-04"),
  S("b1w1long", "Long run 2.5 mi", "Run", "2026-12-05"),
  S("b1w1am", "Morning routine", "Morning", "2026-11-30", "2026-12-06"),
  S("b1w2legs", "Legs (gym)", "Strength", "2026-12-07"),
  S("b1w2pull", "Pull (gym)", "Strength", "2026-12-09"),
  S("b1w2run", "Easy run 30 min", "Run", "2026-12-10"),
  S("b1w3pull", "Pull (gym)", "Strength", "2026-12-16"),
  S("extra-1", "Garage pull session", "Strength", "2026-12-12"),
  S("b2w1pull", "Pull", "Strength", "2026-12-30"),
];

describe("plan editing", () => {
  it("knows which weekly session an item is", () => {
    expect(["b1w1legs", "b1w1pull", "b1w1run", "b1w1push", "b1w1long", "b1w1am", "extra-1"].map((id) => sessionKey(items.find((i) => i.id === id)!))).toEqual([
      "legs", "pull", "run", "push", "long", null, "pull",
    ]);
  });

  it("finds the same session later in the block only", () => {
    expect(laterCopies(items.find((i) => i.id === "b1w1pull")!, items).map((i) => i.id)).toEqual(["b1w2pull", "extra-1", "b1w3pull"]);
  });

  it("names next week's copy", () => {
    expect(nextWeekId("b1w1pull", "2026-12-09")).toBe("b1w2pull");
    expect(nextWeekId("extra-1", "2026-12-19")).toBe("extra-1~2026-12-19");
    expect(nextWeekId("extra-1~2026-12-19", "2026-12-26")).toBe("extra-1~2026-12-26");
  });

  it("copies a week over the next one", () => {
    const { creates, removes } = copyWeek(items, "2026-12-02");
    expect(creates.map((c) => [c.id, c.start, c.status])).toEqual([
      ["b1w2legs", "2026-12-07", "todo"],
      ["b1w2pull", "2026-12-09", "todo"],
      ["b1w2run", "2026-12-10", "todo"],
      ["b1w2push", "2026-12-11", "todo"],
      ["b1w2long", "2026-12-12", "todo"],
      ["b1w2am", "2026-12-07", "todo"],
    ]);
    expect(creates[0].results).toBe("");
    expect(creates[5].end).toBe("2026-12-13");
    expect(removes).toEqual(["extra-1"]);
  });

  it("reads the current layout and applies a new one", () => {
    expect(currentLayout(items, "2026-12-01")).toEqual({ legs: 0, pull: 2, run: 3, push: 4, long: 5 });
    const four = PROGRAMS.find((p) => p.id === "four")!.layout;
    const changes = applyLayout(items, { ...four, pull: 1 }, "2026-12-07", "2026-12-27");
    expect(changes).toEqual([
      { id: "b1w2pull", patch: { start: "2026-12-08", end: "2026-12-08" } },
      { id: "b1w2run", patch: { status: "skipped", skippedBy: "program" } },
      { id: "b1w3pull", patch: { start: "2026-12-15", end: "2026-12-15" } },
      { id: "extra-1", patch: { start: "2026-12-08", end: "2026-12-08" } },
    ]);
    // Switching back restores what the program skipped, not what Tevin skipped himself.
    const after = items.map((i) => (i.id === "b1w2run" ? { ...i, status: "skipped" as const, skippedBy: "program" as const } : i));
    expect(applyLayout(after, PROGRAMS[0].layout, "2026-12-07", "2026-12-27").find((c) => c.id === "b1w2run")).toEqual({
      id: "b1w2run", patch: { status: "todo", skippedBy: null },
    });
  });

  it("warns about crowded or risky layouts", () => {
    expect(layoutWarnings(PROGRAMS[0].layout)).toEqual([]);
    expect(layoutWarnings({ legs: 0, pull: 0, push: 4, run: null, long: 1 })).toHaveLength(2);
    expect(layoutWarnings(PROGRAMS.find((p) => p.id === "three")!.layout)).toHaveLength(1);
  });

  it("makes a new exercise that starts by finding its weight", () => {
    expect(newExercise("Goblet squat", "legs", "two-set", ["gobletSquat"])).toMatchObject({ id: "gobletSquat2", state: { method: "two-set", weightKg: null } });
    expect(newExercise("Ring dips", "push", "bodyweight", []).state).toMatchObject({ method: "bodyweight", testedMax: null, needsRetest: true });
  });
});

describe("starter plan", () => {
  it("builds 4 weeks of the chosen program from this Monday (Mon–Wed) or next Monday (Thu–Sun)", async () => {
    const { starterPlan } = await import("./planEdit");
    const p = starterPlan("five", "2026-12-02");
    // Weeks 4–5 fall in the holiday break (Dec 21 – Jan 3), so the easier week moves to Jan 4–10.
    expect(p[0]).toMatchObject({ kind: "phase", start: "2026-11-30", end: "2027-01-10" });
    const sessions = p.filter((i) => i.kind === "session");
    // Evaluate first (page review, Dec 17): week 1 is the screen and easy movement, no strength; tests in week 2.
    const w1 = sessions.filter((i) => i.start <= "2026-12-06");
    expect(w1.find((i) => i.title === "Foundation screen")).toMatchObject({ start: "2026-11-30" });
    expect(w1.filter((i) => i.area === "Strength")).toEqual([]);
    expect(sessions.find((i) => i.id === "s0w2legs")).toMatchObject({ start: "2026-12-07", title: "Legs · test day", exercises: ["squats"] });
    expect(sessions.filter((i) => /test day/.test(i.title)).every((i) => i.start >= "2026-12-07" && i.start <= "2026-12-13")).toBe(true);
    expect(sessions.find((i) => i.id === "s0w3long")).toMatchObject({ start: "2026-12-19", title: "Long run 3 mi easy" });
    expect(starterPlan("three", "2026-12-04")[0].start).toBe("2026-12-07");
    expect(starterPlan("three", "2026-12-04").filter((i) => i.area === "Run")).toEqual([]);
  });

  it("a starter made Dec 17 puts no hard week in a break, and evaluates first after it", async () => {
    const { starterPlan, planBreaks } = await import("./planEdit");
    const { blockWeeks } = await import("./block");
    const breakPhase = { id: "xmas", kind: "phase", area: "Plan", title: "Christmas break", start: "2026-12-21", end: "2027-01-03", status: "todo", owner: "me", detail: "", results: "" } as PlanItem;
    const p = starterPlan("five", "2026-12-17", planBreaks([breakPhase]));
    const sessions = p.filter((i) => i.kind === "session");
    const inBreak = sessions.filter((i) => i.start >= "2026-12-21" && i.start <= "2027-01-03");
    expect(inBreak.filter((i) => i.area === "Strength")).toEqual([]);
    expect(inBreak.filter((i) => /test|screen/i.test(i.title))).toEqual([]);
    expect(sessions.find((i) => i.start === "2026-12-25" && /test/i.test(i.title))).toBeUndefined();
    // Page review (Dec 19): Break, Break, Evaluate, baselines, Correct/Build, then the lighter test week last.
    const weeks = blockWeeks(p, "2026-12-17", false, false)!.weeks;
    expect(weeks.map((w) => w.job)).toEqual(["break", "break", "evaluate", "baselines", "build", "test"]);
    expect(weeks.map((w) => w.label)).toEqual([
      "Break · easy movement", "Break · easy movement", "Evaluate · screen", "Evaluate · baselines", "Correct / Build · the screen decides", "Test week · lighter",
    ]);
    // The phase card says what each row says.
    expect(p[0].detail).toMatch(/^Weeks 1 and 2: break, easy movement only\. Week 3: the foundation check.*Week 4: baselines.*Week 5: correct or build.*Week 6: a lighter test week/);
  });
});

describe("test days follow the screen and the break (page review, Dec 18, Plan fix 1)", () => {
  it("a starter made Dec 18 keeps Dec 21 – Jan 3 as a break: no test day in it, the screen comes Jan 4", async () => {
    const { starterPlan } = await import("./planEdit");
    const p = starterPlan("five", "2026-12-18");
    const tests = p.filter((i) => i.kind === "session" && /test day/.test(i.title));
    expect(tests.length).toBeGreaterThan(0);
    expect(tests.every((i) => i.start > "2027-01-03")).toBe(true);
    expect(p.find((i) => i.title === "Foundation screen")!.start >= "2027-01-04").toBe(true);
    expect(p.find((i) => i.kind === "milestone")).toMatchObject({ title: "Holiday break", start: "2026-12-21", end: "2027-01-03" });
    // A plan that already names a break keeps its own.
    expect(starterPlan("five", "2026-12-18", [{ start: "2027-02-01", end: "2027-02-07" }]).some((i) => i.kind === "milestone")).toBe(false);
  });

  it("holidayBreak finds the Dec 21 – Jan 3 window near the start date", async () => {
    const { holidayBreak } = await import("./planEdit");
    expect(holidayBreak("2026-12-18")).toEqual({ start: "2026-12-21", end: "2027-01-03" });
    expect(holidayBreak("2027-01-02")).toEqual({ start: "2026-12-21", end: "2027-01-03" });
    expect(holidayBreak("2027-03-01")).toBeNull();
  });
});

describe("the starter made Dec 19 (page review, Dec 19, Plan fix 1)", () => {
  it("reads Break, Break, Evaluate, baselines, Correct/Build, then Test week · lighter last", async () => {
    const { starterPlan } = await import("./planEdit");
    const { blockWeeks } = await import("./block");
    const p = starterPlan("five", "2026-12-19");
    const weeks = blockWeeks(p, "2026-12-19", false, false)!.weeks;
    expect(weeks.map((w) => w.label)).toEqual([
      "Break · easy movement", "Break · easy movement", "Evaluate · screen", "Evaluate · baselines", "Correct / Build · the screen decides", "Test week · lighter",
    ]);
    expect(p.filter((i) => /retest \(lighter week\)/.test(i.title)).every((i) => i.start >= weeks[5].start)).toBe(true);
  });
});
