import { describe, expect, it } from "vitest";
import { platesPerSide, platesText } from "./plates";

describe("plate calculator", () => {
  it("loads a plate-loaded machine (no bar)", () => {
    expect(platesPerSide(230, "lb")).toEqual({ plates: [45, 45, 25], left: 0 });
    expect(platesText([45, 45, 25])).toBe("45 × 2 · 25");
  });
  it("takes the bar off first", () => {
    expect(platesPerSide(135, "lb", 45)).toEqual({ plates: [45], left: 0 });
    expect(platesPerSide(100, "kg", 20)).toEqual({ plates: [25, 15], left: 0 });
  });
  it("reports what the plates can't make", () => {
    expect(platesPerSide(232, "lb")).toEqual({ plates: [45, 45, 25], left: 2 });
    expect(platesPerSide(40, "lb", 45)).toEqual({ plates: [], left: 0 });
    expect(platesPerSide(0, "lb")).toBeNull();
  });
});
