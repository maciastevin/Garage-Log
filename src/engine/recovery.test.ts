import { describe, expect, it } from "vitest";
import { burnLine, clockTime, movementOn, recoveryNote, sleepChip } from "./recovery";
import type { RecoveryDay } from "../data/model";

const d = (date: string, p: object = {}) => ({ id: date, date, ...p });

describe("Garmin recovery", () => {
  it("maps hours to the sleep chips", () => {
    expect([4.9, 5.6, 6.4, 6.6, 7.4, 7.6, undefined].map(sleepChip)).toEqual([5, 6, 6, 7, 7, 8, undefined]);
  });
  it("writes one line for today", () => {
    const n = recoveryNote([d("2026-12-02", { sleepH: 6.5, sleepScore: 72, hrvAvg: 48, hrvStatus: "BALANCED", restingHr: 55 })], "2026-12-02")!;
    expect(n.line).toBe("Garmin: 6 h 30 m sleep · score 72 · HRV 48 (balanced) · resting HR 55");
    expect(n.flags).toEqual([]);
  });
  it("flags low HRV and a resting HR 5+ over the week", () => {
    const days = [d("2026-12-02", { restingHr: 61, hrvStatus: "LOW" }), d("2026-11-29", { restingHr: 55 }), d("2026-11-30", { restingHr: 55 }), d("2026-12-01", { restingHr: 56 })];
    const n = recoveryNote(days, "2026-12-02")!;
    expect(n.flags).toHaveLength(2);
    expect(n.flags[1]).toMatch(/6 above/);
  });
  it("is null without a reading for the day", () => {
    expect(recoveryNote([d("2026-12-01", { sleepH: 7 })], "2026-12-02")).toBeNull();
    expect(recoveryNote([d("2026-12-02")], "2026-12-02")).toBeNull();
  });
});

describe("connector payload", () => {
  it("reads days from structured content or JSON text", async () => {
    const { recoveryDays } = await import("../lib/garminSync");
    const day = { date: "2026-12-02", sleepH: 6.5, hrvStatus: "BALANCED", junk: 1 };
    expect(recoveryDays({ structuredContent: { days: [day] } })[0]).toMatchObject({ id: "2026-12-02", sleepH: 6.5, hrvStatus: "BALANCED" });
    expect(recoveryDays({ content: [{ type: "text", text: JSON.stringify({ days: [day] }) }] })).toHaveLength(1);
    expect(recoveryDays(null)).toEqual([]);
  });
});

describe("movement (steps and calories)", () => {
  const day = (date: string, x: Partial<RecoveryDay>) => ({ id: date, date, ...x });
  const days = [
    day("2026-12-02", { steps: 8412, stepGoal: 7500, activeKcal: 642, totalKcal: 2810 }),
    day("2026-12-01", { steps: 10000 }),
    day("2026-11-30", { steps: 9000 }),
    day("2026-11-29", { steps: 11000 }),
    day("2026-11-20", { steps: 50000 }),
  ];
  it("gives the day's steps, goal share, calories and the week-before average", () => {
    expect(movementOn(days, "2026-12-02")).toEqual({ date: "2026-12-02", steps: 8412, stepGoal: 7500, stepPct: 112, activeKcal: 642, totalKcal: 2810, avgSteps: 10000 });
  });
  it("is null when Garmin sent no steps or calories for the day", () => {
    expect(movementOn([day("2026-12-02", { sleepH: 7 })], "2026-12-02")).toBeNull();
    expect(movementOn(days, "2026-12-03")).toBeNull();
  });
  it("needs 3 earlier days for an average", () => {
    expect(movementOn(days.slice(0, 3), "2026-12-02")?.avgSteps).toBeUndefined();
  });
  it("says eaten vs burned, 'so far' today, and never without a burn", () => {
    expect(burnLine(1900, 2810, 642, true)).toBe("Garmin: burned 2,810 kcal so far (642 active)");
    expect(burnLine(2300, 2810, undefined, false)).toBe("Garmin: burned 2,810 kcal · 510 under what you burned");
    expect(burnLine(3000, 2810, 600, false)).toBe("Garmin: burned 2,810 kcal (600 active) · 190 over what you burned");
    expect(burnLine(1900, undefined, 600, true)).toBeNull();
    expect(burnLine(2325, 1270, 105, true, "2026-12-05T14:15")).toBe("Garmin: burned 1,270 kcal as of 2:15 PM (105 active)");
    expect(clockTime("2026-12-05T00:05")).toBe("12:05 AM");
    expect(clockTime("2026-12-05T12:30")).toBe("12:30 PM");
  });
});

describe("recovery verdict", () => {
  const day = (date: string, x: Partial<RecoveryDay>) => ({ id: date, date, ...x });
  it("says normal when nothing is off", () => {
    expect(recoveryNote([day("2026-12-09", { sleepH: 7.4, hrvAvg: 37, hrvWeeklyAvg: 33, hrvStatus: "BALANCED", restingHr: 56 })], "2026-12-09")!.verdict).toBe("Recovery looks normal: train as planned.");
  });
  it("flags HRV well under the week and short sleep", () => {
    const n = recoveryNote([day("2026-12-07", { sleepH: 5.4, hrvAvg: 26, hrvWeeklyAvg: 33, hrvStatus: "BALANCED", restingHr: 57 })], "2026-12-07")!;
    expect(n.flags).toHaveLength(2);
    expect(n.flags[0]).toMatch(/HRV 26 is well under your 7-day 33/);
    expect(n.flags[1]).toMatch(/Under 6 hours/);
    expect(n.verdict).toBe("Recovery looks low today. Go a little easier.");
  });
});
