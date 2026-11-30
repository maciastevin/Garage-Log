import { describe, expect, it } from "vitest";
import type { LogEntry } from "../data/model";
import { parseMealEstimate, photoDue, photoSets } from "./photos";

const set = (date: string): LogEntry => ({ id: date, date, kind: "photo-set", createdAt: `${date}T08:00:00Z`, source: "app", photos: { front: "a", side: "b", back: "c" } });

describe("progress photos", () => {
  it("is due when there are no sets", () => {
    expect(photoDue([], "2026-12-01")).toEqual({ due: true, lastDate: null, nextDate: "2026-12-01", daysLeft: 0 });
  });
  it("is due every 14 days by default, or as set", () => {
    const logs = [set("2026-12-01"), set("2026-11-17")];
    expect(photoSets(logs).map((l) => l.date)).toEqual(["2026-11-17", "2026-12-01"]);
    expect(photoDue(logs, "2026-12-10")).toMatchObject({ due: false, lastDate: "2026-12-01", nextDate: "2026-12-15", daysLeft: 5 });
    expect(photoDue(logs, "2026-12-15").due).toBe(true);
    expect(photoDue(logs, "2026-12-10", 7).due).toBe(true);
  });
});

describe("meal estimate", () => {
  it("accepts Claude's JSON and rounds", () => {
    expect(parseMealEstimate({ name: "Chicken rice bowl", kcal: 640.4, proteinG: "48", carbsG: 70, fatG: 18, confidence: "medium" })).toEqual({
      name: "Chicken rice bowl",
      kcal: 640,
      proteinG: 48,
      carbsG: 70,
      fatG: 18,
      confidence: "medium",
    });
  });
  it("takes common alternate keys", () => {
    expect(parseMealEstimate({ name: "Shake", calories: 300, protein: 50 })).toMatchObject({ kcal: 300, proteinG: 50 });
  });
  it("rejects non-food and nonsense", () => {
    expect(parseMealEstimate({ name: "", kcal: 0 })).toBeNull();
    expect(parseMealEstimate({ name: "Pizza", kcal: 99999 })).toBeNull();
    expect(parseMealEstimate("a burger")).toBeNull();
    expect(parseMealEstimate({ name: "Toast", kcal: -5 })).toBeNull();
  });
});
