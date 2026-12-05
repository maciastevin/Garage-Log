import { describe, expect, it } from "vitest";
import type { LogEntry } from "../data/model";
import { addDays } from "./dates";
import { measuredTdee, planTargets } from "./targets";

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
