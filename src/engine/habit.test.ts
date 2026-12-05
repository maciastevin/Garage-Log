import { describe, expect, it } from "vitest";
import type { PlanItem } from "../data/model";
import { addDays } from "./dates";
import { blockCount, latestIfThen, upNext, weekLine, weekOnPlan, weeksOnPlan, weekTally, whenLabel } from "./habit";

let n = 0;
const s = (date: string, status: PlanItem["status"] = "todo", area: PlanItem["area"] = "Strength"): PlanItem =>
  ({ id: `s${n++}`, title: `${area} ${date}`, kind: "session", area, start: date, end: date, status, owner: "me", detail: "", results: "" }) as PlanItem;

/** Five sessions Mon–Fri of the week starting `monday`, the first `done` of them done. */
const week = (monday: string, done: number) => [0, 1, 2, 3, 4].map((d) => s(addDays(monday, d), d < done ? "done" : "todo"));

describe("weeks on plan", () => {
  it("allows one miss per week", () => {
    expect(weekOnPlan({ done: 4, planned: 5 })).toBe(true);
    expect(weekOnPlan({ done: 3, planned: 5 })).toBe(false);
    expect(weekOnPlan({ done: 1, planned: 1 })).toBe(true);
    expect(weekOnPlan({ done: 0, planned: 0 })).toBe(false);
  });
  it("counts back; this week only counts once it's on plan", () => {
    const items = [...week("2026-11-16", 5), ...week("2026-11-23", 4), ...week("2026-11-30", 5), ...week("2026-12-07", 1)];
    expect(weeksOnPlan(items, [], "2026-12-09")).toBe(3);
    const done = [...items.slice(0, 15), ...week("2026-12-07", 4)];
    expect(weeksOnPlan(done, [], "2026-12-11")).toBe(4);
  });
  it("a missed week ends the run; a week with nothing planned is skipped", () => {
    const items = [...week("2026-11-16", 2), ...week("2026-11-30", 5), ...week("2026-12-07", 0)];
    expect(weeksOnPlan(items, [], "2026-12-08")).toBe(1);
  });
  it("skipped sessions and the review don't count as planned", () => {
    const items = [s("2026-12-07", "done"), s("2026-12-08", "skipped"), s("2026-12-13", "todo", "Review")];
    expect(weekTally(items, [], "2026-12-07")).toEqual({ done: 1, planned: 1 });
  });
});

describe("up next", () => {
  it("finds the next open session after a date", () => {
    const items = [s("2026-12-09", "done"), s("2026-12-10", "skipped"), s("2026-12-12", "todo", "Review"), s("2026-12-11")];
    expect(upNext(items, "2026-12-09")).toMatchObject({ date: "2026-12-11", inDays: 2 });
    expect(upNext(items, "2026-12-11")).toBeNull();
  });
  it("says when like a person", () => {
    expect(whenLabel("2026-12-10", 1)).toBe("Tomorrow");
    expect(whenLabel("2026-12-11", 2)).toBe("Friday");
    expect(whenLabel("2026-12-21", 12)).toBe("Mon, Dec 21");
  });
  it("week line", () => {
    expect(weekLine({ done: 2, planned: 5 }, 0)).toBe("2 of 5 this week, 3 to go.");
    expect(weekLine({ done: 5, planned: 5 }, 3)).toBe("All 5 sessions done this week. 3 weeks in a row on plan.");
    expect(weekLine({ done: 1, planned: 1 }, 0)).toBe("This week's session is done.");
  });
});

describe("if-then plan", () => {
  const checkin = (date: string, weekOf: string, ifThen?: string) =>
    ({ id: date, date, kind: "checkin", createdAt: `${date}T12:00:00Z`, source: "app", checkin: { weekOf, proposedKcal: null, decision: "keep", summary: "", ifThen } }) as import("../data/model").LogEntry;
  it("shows through the week after the check-in, then goes away", () => {
    const logs = [checkin("2026-12-06", "2026-11-30", "If work runs late, I'll run at 6 pm")];
    expect(latestIfThen(logs, "2026-12-06")).toMatch(/run at 6/);
    expect(latestIfThen(logs, "2026-12-13")).toMatch(/run at 6/);
    expect(latestIfThen(logs, "2026-12-14")).toBeNull();
    expect(latestIfThen([checkin("2026-12-06", "2026-11-30")], "2026-12-08")).toBeNull();
  });
});

describe("block count", () => {
  it("counts done sessions in the phase around a date", () => {
    const phase = { id: "p", title: "Starter block · 4 weeks", kind: "phase", area: "Strength", start: "2026-11-30", end: "2026-12-27", status: "todo", owner: "me", detail: "", results: "" } as PlanItem;
    const items = [phase, ...week("2026-11-30", 5), ...week("2026-12-07", 2)];
    expect(blockCount(items, "2026-12-08")).toEqual({ done: 7, planned: 10, name: "Starter block" });
    expect(blockCount(items, "2027-01-08")).toBeNull();
  });
});
