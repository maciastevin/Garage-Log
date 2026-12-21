import { describe, expect, it } from "vitest";
import { readinessLine } from "./readiness";

describe("readinessLine (page review, Dec 19)", () => {
  it("reads feel, pain, soreness and sleep", () => {
    expect(readinessLine({ feel: "good", pain: "niggle", painWhere: "left elbow", sore: "some" })).toBe("Good · niggle at left elbow · some soreness");
    expect(readinessLine({ feel: "off", pain: "none", sore: "no", sleepH: 6 })).toBe("Slightly off · 6 h sleep");
  });
});
