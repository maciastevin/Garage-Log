import { describe, expect, it } from "vitest";
import { dayRole } from "./dates";

describe("dayRole", () => {
  it("today, past or future against today", () => {
    expect(dayRole("2026-12-07", "2026-12-07")).toBe("today");
    expect(dayRole("2026-12-04", "2026-12-07")).toBe("past");
    expect(dayRole("2026-12-10", "2026-12-07")).toBe("future");
  });
});
