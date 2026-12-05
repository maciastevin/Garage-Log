import { describe, expect, it } from "vitest";
import { editedLiftKg, kgToLiftUnit } from "./units";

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
