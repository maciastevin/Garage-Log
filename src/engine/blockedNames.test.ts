import { expect, it } from "vitest";
import { blockedNames, nameHash } from "./blockedNames";

it("finds a blocked name whatever its case or spacing, and leaves ordinary text alone", () => {
  expect(nameHash("Two-Words")).toBe(nameHash("twowords"));
  expect(blockedNames("More Vitality's here")).toContain("vitality");
  expect(blockedNames("Pull-ups and dips, full range")).toEqual([]);
});
