import { describe, expect, it } from "vitest";
import { bodyFatGoal, daysToGo, goalLine, goalTag, goalTargetFromInput, raceItem, raceProblem, racesHint, upcomingRaces } from "./goals";
import { goalProgress, nextRace } from "./plan";
import type { Goal, LogEntry, PlanItem } from "../data/model";

const goal = (g: Partial<Goal>): Goal => ({ id: "g", title: "15 pull-ups", measure: "pullups-max", target: 15, status: "active", ...g });
const race = (id: string, title: string, d: string) => raceItem(title, d, id, "2026-12-16T00:00:00Z");

describe("goals and races", () => {
  it("tags each number goal with the quality it measures", () => {
    expect(goalTag("pullups-max")).toEqual({ quality: "strength" });
    expect(goalTag("pushups-max")).toEqual({ quality: "endurance" });
    expect(goalTag("longest-run")).toEqual({ quality: "endurance" });
    expect(goalTag("bodyfat")).toEqual({ label: "aesthetic" });
    expect(goalTag("manual")).toBeNull();
  });

  it("reads the current value with the target, never the option label", () => {
    expect(goalLine(goal({ date: "2027-05-15" }), 12)).toBe("12 now · goal 15 by May 15");
    expect(goalLine(goal({ measure: "bodyfat", target: 12 }), 18.44)).toBe("18.4% now · goal 12%");
    expect(goalLine(goal({ measure: "longest-run", target: 10 }), 6.2)).toBe("6.2 mi now · goal 10 mi");
    expect(goalLine(goal({ measure: "manual", target: 10 }), null)).toBe("No value yet · goal 10");
    expect(goalLine(goal({ measure: "manual", target: 10 }), 4)).not.toContain("Other");
  });

  it("races are one-day Race milestones, the same ones Season counts down to", () => {
    const items = [race("r2", "Redbud 10-miler", "2027-04-05"), race("r1", "Spartan Super", "2027-05-15"), race("old", "Turkey trot", "2026-11-26")] as PlanItem[];
    expect(upcomingRaces(items, "2026-12-16").map((r) => r.id)).toEqual(["r2", "r1"]);
    expect(nextRace(items, "2026-12-16")?.id).toBe("r2");
    expect(racesHint(items, "2026-12-16")).toBe("Next race: Redbud 10-miler · Apr 5");
    expect(racesHint([], "2026-12-16")).toBe("Your four goals, number goals and races");
    expect(items[0]).toMatchObject({ kind: "milestone", area: "Race", start: "2027-04-05", end: "2027-04-05" });
  });

  it("counts days to go and checks a new race", () => {
    expect(daysToGo("2027-05-15", "2026-12-16")).toBe("150 days");
    expect(daysToGo("2026-12-17", "2026-12-16")).toBe("1 day");
    expect(daysToGo("2026-12-16", "2026-12-16")).toBe("race day");
    expect(raceProblem("", "2027-05-15", "2026-12-16")).toBe("Name the race.");
    expect(raceProblem("Spartan", "", "2026-12-16")).toBe("Pick the race date.");
    expect(raceProblem("Spartan", "2026-12-01", "2026-12-16")).toMatch(/passed/);
    expect(raceProblem("Spartan", "2027-05-15", "2026-12-16")).toBeNull();
  });

  it("one body fat goal: the active dated goal first, else the target", () => {
    const g = [goal({ id: "a", measure: "bodyfat", target: 10 }), goal({ id: "b", measure: "bodyfat", target: 12, date: "2027-05-15" }), goal({ id: "c", measure: "bodyfat", target: 8, status: "retired" })];
    expect(bodyFatGoal(g, { bodyFatPct: 15 } as never)).toEqual({ pct: 12, date: "2027-05-15", from: "goal" });
    expect(bodyFatGoal([], { bodyFatPct: 15 } as never)).toEqual({ pct: 15, from: "target" });
    expect(bodyFatGoal([], undefined)).toBeNull();
  });
});

describe("one body fat goal, in your units, that moves (page review Dec 17)", () => {
  const today = "2026-12-17";
  const weigh = (date: string, weightLb: number, bodyFatPct?: number) =>
    ({ id: `w-${date}`, date, kind: "weigh-in", weightLb, bodyFatPct }) as unknown as LogEntry;

  it("the dated body fat goal wins over the Food and body target, so every screen shows 12%", () => {
    const g: Goal = { id: "g1", title: "Lean", measure: "bodyfat", target: 12, date: "2027-05-15", status: "active" };
    expect(bodyFatGoal([g], { bodyFatPct: 15 })).toEqual({ pct: 12, date: "2027-05-15", from: "goal" });
  });

  it("a weight goal reads in kg for a kg user and the bar sits above 0", () => {
    const g: Goal = { id: "g2", title: "Weigh 80 kg", measure: "weight", target: goalTargetFromInput("weight", 80, "kg"), status: "active", createdAt: "2026-12-01T12:00:00Z" };
    const logs = [weigh("2026-12-02", 190), weigh("2026-12-16", 184.5)];
    const { current, pct } = goalProgress(g, logs, [], today);
    expect(goalLine(g, current, "kg")).toBe("83.7 kg now · goal 80 kg");
    expect(pct).toBeGreaterThan(0);
  });

  it("a goal made before any reading starts at the first reading after, and fills on the second", () => {
    const g: Goal = { id: "g3", title: "12% body fat", measure: "bodyfat", target: 12, status: "active", createdAt: "2026-12-01T12:00:00Z" };
    expect(goalProgress(g, [weigh("2026-12-10", 190, 16)], [], today).pct).toBe(0);
    expect(goalProgress(g, [weigh("2026-12-10", 190, 16), weigh("2026-12-16", 188, 15)], [], today).pct).toBe(13); // 7-day average 15.5% of 16 → 12
  });

  it("the add form stores a kg target in lb, like weigh-ins", () => {
    expect(goalTargetFromInput("weight", 80, "kg")).toBe(176.4);
    expect(goalTargetFromInput("weight", 180, "lb")).toBe(180);
    expect(goalTargetFromInput("bodyfat", 12, "kg")).toBe(12);
  });
});
