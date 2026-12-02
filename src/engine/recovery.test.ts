import { describe, expect, it } from "vitest";
import { recoveryNote, sleepChip } from "./recovery";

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
