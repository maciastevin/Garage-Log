import { describe, expect, it } from "vitest";
import { editedLiftKg, editedNumber, kgToLiftUnit, shownNumber } from "./units";
import { KG_PER_LB } from "../data/model";

describe("editing a lift weight", () => {
  it("an untouched field keeps the stored kilos exactly", () => {
    const shown = String(kgToLiftUnit(20, "lb"));
    expect(editedLiftKg(20, shown, shown, "lb")).toBe(20);
    expect(editedLiftKg(54.43, "120", " 120 ", "lb")).toBe(54.43);
  });
  it("a changed field converts from the display unit", () => {
    expect(editedLiftKg(20, "44", "50", "lb")).toBeCloseTo(22.68, 2);
    expect(editedLiftKg(20, "20", "22.5", "kg")).toBe(22.5);
  });
  it("blank or nonsense keeps the stored value", () => {
    expect(editedLiftKg(20, "44", "", "lb")).toBe(20);
    expect(editedLiftKg(20, "44", "-3", "lb")).toBe(20);
  });
});

describe("editing a weigh-in in kg", () => {
  const toKg = (lb: number) => lb * KG_PER_LB;
  const toLb = (kg: number) => kg / KG_PER_LB;
  it("shows kg and keeps the stored pounds when untouched", () => {
    const shown = shownNumber(182.37, toKg);
    expect(shown).toBe("82.7");
    expect(editedNumber(182.37, shown, shown, toLb)).toBe(182.37);
  });
  it("a typed 82 means 82 kg, not 82 lb", () => {
    expect(editedNumber(182.37, "82.7", "82", toLb)).toBeCloseTo(180.78, 1);
  });
  it("blank clears, junk is NaN", () => {
    expect(editedNumber(17, "17", "", (n) => n)).toBeUndefined();
    expect(Number.isNaN(editedNumber(17, "17", "abc") as number)).toBe(true);
  });
});
