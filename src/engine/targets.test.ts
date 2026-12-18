import { describe, expect, it } from "vitest";
import type { LogEntry } from "../data/model";
import { addDays } from "./dates";
import { fuelWhy, measuredTdee, planTargets } from "./targets";

const base = { weightLb: 192, bodyFatPct: 21, goalBodyFatPct: 10, pace: "steady" as const, trainingDays: 5, job: "desk" as const, today: "2026-12-01" };

describe("targets calculator", () => {
  it("works out goal weight, calories and macros for a cut", () => {
    const p = planTargets(base);
    expect(p.leanLb).toBe(151.7);
    expect(p.goalWeightLb).toBe(168.5);
    expect(p.toLoseLb).toBe(23.5);
    expect(p.bmr).toBe(1856); // 370 + 21.6 × 68.8 kg
    expect(p.tdee).toBe(2784); // × (1.2 + 5 × 0.06)
    // 0.75% of 192 lb asks for 720 kcal/day; the 25%-of-maintenance cap trims it to 696.
    expect(p.lbPerWeek).toBe(1.4);
    expect(p.kcal).toBe(2090);
    expect(p.proteinG).toBe(170);
    expect(p.fatG).toBe(60);
    expect(p.carbsG).toBe(220);
    expect(p.weeks).toBe(17);
    expect(p.date).toBe("2027-03-30");
    expect(p.trimmed).toBe(true);
    expect(p.source).toBe("formula");
    expect(planTargets({ ...base, pace: "gentle" })).toMatchObject({ kcal: 2305, trimmed: false });
  });

  it("caps the deficit at 25% of maintenance and never below BMR", () => {
    const p = planTargets({ ...base, pace: "fast", trainingDays: 0 });
    expect(p.tdee).toBe(2227);
    expect(p.kcal).toBeGreaterThanOrEqual(p.bmr - 5);
    expect(p.trimmed).toBe(true);
  });

  it("holds weight when already at the goal", () => {
    const p = planTargets({ ...base, goalBodyFatPct: 25 });
    expect(p).toMatchObject({ toLoseLb: 0, weeks: 0, date: null, kcal: 2785 });
  });

  it("uses maintenance measured from logs when given", () => {
    expect(planTargets({ ...base, measuredTdee: 3000 })).toMatchObject({ tdee: 3000, source: "logs", kcal: 2280 });
  });
});

describe("measured maintenance", () => {
  const today = "2026-12-21";
  const logs: LogEntry[] = [];
  for (let i = 0; i < 21; i++) {
    const d = addDays(today, -20 + i);
    logs.push({ id: `m${i}`, date: d, kind: "meal", title: "day", kcal: 2500, createdAt: d } as LogEntry);
    logs.push({ id: `w${i}`, date: d, kind: "weigh-in", title: "w", weightLb: 195 - i * 0.1, createdAt: d } as LogEntry);
  }

  it("is intake minus the energy of the weight trend", () => {
    // Losing 0.1 lb/day on 2,500 kcal → about 2,850 maintenance.
    const m = measuredTdee(logs, today)!;
    expect(m.intakeDays).toBe(20) // today is still being logged, so it isn't counted;
    expect(m.tdee).toBeGreaterThan(2750);
    expect(m.tdee).toBeLessThan(2900);
  });

  it("needs two weeks of meals", () => {
    expect(measuredTdee(logs.filter((l) => l.kind !== "meal" || l.date > "2026-12-08"), today)).toBeNull();
  });
});

describe("why these numbers (Dec 2026)", () => {
  it("explains the calculator's targets, and hand-set ones", async () => {
    const { fuelWhy } = await import("./targets");
    const weigh = (d: string) => ({ id: d, date: d, kind: "weigh-in" as const, createdAt: `${d}T08:00:00Z`, source: "app" as const, weightLb: 185, bodyFatPct: 15 });
    const logs = ["2026-12-01", "2026-12-02", "2026-12-03"].map(weigh);
    const calc = { goalBodyFatPct: 10, pace: "steady" as const, job: "desk" as const, trainingDays: 5, setOn: "2026-12-01" };
    const lines = fuelWhy({ kcal: 2200, proteinG: 175, fatG: 55, carbsG: 200, calc }, logs, "2026-12-04");
    expect(lines[0]).toMatch(/^2,200 kcal: you burn about [\d,]+ a day \(estimated from your lean mass and activity\)/);
    expect(lines.join(" ")).toMatch(/Protein 175 g: about 1 g per lb of your goal weight \(175 lb\)/);
    expect(lines[lines.length - 1]).toMatch(/Pain free and healthy come before lean/);
    expect(fuelWhy({ kcal: 2200 }, [], "2026-12-04")[0]).toMatch(/set by hand or by Claude/);
    expect(fuelWhy({}, logs, "2026-12-04")).toEqual([]);
  });
});

describe("a dated body fat goal (page review, Dec 17, Fuel fix 1)", () => {
  const base = { weightLb: 185, bodyFatPct: 16, goalBodyFatPct: 12, pace: "steady" as const, trainingDays: 5, job: "desk" as const, today: "2026-12-17" };
  it("sets the pace that arrives by the date, never faster than the chosen pace", () => {
    const p = planTargets({ ...base, byDate: "2027-05-15" });
    expect(p.lbPerWeek).toBe(0.4);
    expect(p.date).toBe("2027-05-15");
    const undated = planTargets(base);
    expect(undated.lbPerWeek).toBeGreaterThan(1);
    const soon = planTargets({ ...base, byDate: "2027-01-07" });
    expect(soon.lbPerWeek).toBe(undated.lbPerWeek);
  });
  it("Why names the goal and its date, set by hand or by the calculator", () => {
    const hand = fuelWhy({ kcal: 2200, proteinG: 190 }, [], "2026-12-17", { pct: 12, date: "2027-05-15" });
    expect(hand[0]).toContain("toward 12% body fat by May 15");
    const noGoal = fuelWhy({ kcal: 2200 }, [], "2026-12-17", null);
    expect(noGoal[0]).not.toContain("toward");
  });
});

describe("Why's pace matches the target (page review, Dec 18, Fuel fix 1)", () => {
  // Weigh-ins Dec 4–18, the scale down about 1.2 lb a week; calculator targets, 12% by May 15.
  const logs: LogEntry[] = Array.from({ length: 15 }, (_, i) => {
    const d = addDays("2026-12-04", i);
    return { id: d, date: d, kind: "weigh-in", createdAt: `${d}T08:00:00Z`, source: "app", weightLb: Math.round((190 - (i * 1.2) / 7) * 10) / 10, bodyFatPct: 16 };
  });
  const calc = { goalBodyFatPct: 12, pace: "gentle" as const, job: "desk" as const, trainingDays: 5, setOn: "2026-12-01" };
  const goal = { pct: 12, date: "2027-05-15" };
  const tdee = Number(/burn about ([\d,]+) a day/.exec(fuelWhy({ kcal: 2000, calc }, logs, "2026-12-18", goal)[0])![1].replace(",", ""));

  it("657 under maintenance reads roughly 1.3 lb a week, and the scale line shows 1.2", () => {
    const lines = fuelWhy({ kcal: tdee - 657, calc }, logs, "2026-12-18", goal);
    expect(lines[0]).toContain("so about 657 under that loses roughly 1.3 lb a week toward 12% body fat by May 15.");
    expect(lines[1]).toBe("The scale shows 1.2 lb down vs a week ago (7-day average).");
  });

  it("0.3 lb or more apart, the scale line says the check-in moves the target", () => {
    const lines = fuelWhy({ kcal: tdee - 1000, calc }, logs, "2026-12-18", goal); // 2 lb a week
    expect(lines[0]).toContain("loses roughly 2 lb a week");
    expect(lines[1]).toBe("The scale shows 1.2 lb down vs a week ago (7-day average). If they stay this far apart, the weekly check-in moves the target.");
  });
});
