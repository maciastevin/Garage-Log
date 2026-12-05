import { describe, expect, it } from "vitest";
import { checkMeal, checkRun, checkWeighIn } from "./inputs";

describe("checkMeal", () => {
  it("accepts a normal meal", () => expect(checkMeal({ kcal: 650, proteinG: 45 })).toEqual({}));
  it("refuses 99,999 kcal and negative grams", () => {
    expect(checkMeal({ kcal: 99999 }).error).toMatch(/over 5,000/);
    expect(checkMeal({ kcal: 500, proteinG: -5 }).error).toMatch(/negative/);
    expect(checkMeal({ kcal: 500, carbsG: 900 }).error).toMatch(/Carbs over 300/);
  });
  it("asks before a very big meal", () => expect(checkMeal({ kcal: 3200 }).confirm).toMatch(/3,200 kcal/));
});

describe("checkWeighIn", () => {
  it("accepts a normal weigh-in", () => expect(checkWeighIn({ weightLb: 183.4, bodyFatPct: 17.3, waterPct: 55, muscleMassLb: 150 })).toEqual({}));
  it("refuses typos and wrong units", () => {
    expect(checkWeighIn({ weightLb: 1850 }).error).toMatch(/looks off/);
    expect(checkWeighIn({ weightLb: 40 }).error).toMatch(/looks off/);
    expect(checkWeighIn({ weightLb: 183, bodyFatPct: 173 }).error).toMatch(/Body fat/);
    expect(checkWeighIn({ weightLb: 183, muscleMassLb: 190 }).error).toMatch(/Muscle/);
  });
});

describe("checkRun", () => {
  it("accepts a normal run", () => expect(checkRun({ distanceMi: 3.1, durationMin: 28, avgHr: 145 })).toEqual({}));
  it("refuses impossible numbers", () => {
    expect(checkRun({ distanceMi: 0 }).error).toMatch(/distance/);
    expect(checkRun({ distanceMi: 310 }).error).toMatch(/looks off/);
    expect(checkRun({ distanceMi: 3, avgHr: 400 }).error).toMatch(/heart rate/);
  });
});
