import { describe, expect, it } from "vitest";
import type { Goal, LogEntry, PlanItem } from "../data/model";
import { applyStrength, defaultExercises } from "./session";
import { bySessionOrder, canRerun, removeNote, stateAfterRemoving, goalProgress, moveSession, nextRace, openingWeek, qualityHeadlines, raceMiles, raceReadiness, sessionMinutes, skippedOn, swapSessions, weekBalance } from "./plan";
import type { Exercise } from "./types";

const item = (p: Partial<PlanItem>): PlanItem => ({
  id: "i",
  title: "",
  kind: "session",
  area: "Strength",
  start: "2026-11-30",
  end: "2026-11-30",
  status: "todo",
  owner: "me",
  detail: "",
  results: "",
  ...p,
});
const log = (p: Partial<LogEntry>): LogEntry => ({ id: Math.random().toString(36), date: "2026-12-01", kind: "run", createdAt: "2026-12-01T12:00:00Z", source: "app", ...p });
const exs = defaultExercises();
const exFor = (i: PlanItem): Exercise[] => exs.filter((e) => (i.exercises ?? []).includes(e.id));

describe("week balance", () => {
  it("counts minutes per quality, splitting a session across its qualities", () => {
    const items = [
      item({ id: "pull", exercises: ["pullups"], minutes: 60 }), // strength + gymnastics → 30 / 30
      item({ id: "run", area: "Run", title: "Easy run 3 mi", start: "2026-12-02", end: "2026-12-02" }), // 30 endurance
      item({ id: "m15", area: "Morning", title: "Morning 15", start: "2026-11-30", end: "2026-12-06" }), // 7 × 15 mobility
      item({ id: "skip", area: "Run", title: "Run 5 mi", status: "skipped", start: "2026-12-03", end: "2026-12-03" }),
      item({ id: "next", start: "2026-12-07", end: "2026-12-07", minutes: 50 }),
    ];
    const b = weekBalance(items, "2026-11-30", exFor);
    expect(b.minutes).toMatchObject({ strength: 30, gymnastics: 30, endurance: 30, mobility: 105, speed: 0 });
    expect(b.total).toBe(195);
  });
  it("estimates run minutes from miles", () => {
    expect(sessionMinutes(item({ area: "Run", title: "Long run 6 mi" }))).toBe(60);
    expect(sessionMinutes(item({ area: "Review" }))).toBe(0);
  });
});

describe("move and swap", () => {
  it("moves keeping length and swaps days", () => {
    expect(moveSession(item({ start: "2026-11-30", end: "2026-12-06" }), "2026-12-02")).toEqual({ start: "2026-12-02", end: "2026-12-08" });
    const [a, b] = swapSessions(item({ start: "2026-12-01", end: "2026-12-01" }), item({ start: "2026-12-03", end: "2026-12-03" }));
    expect(a.start).toBe("2026-12-03");
    expect(b.start).toBe("2026-12-01");
  });
});

describe("progress", () => {
  it("reads race distances from data or titles", () => {
    expect(raceMiles(item({ kind: "milestone", title: "Redbud 10-miler" }))).toBe(10);
    expect(raceMiles(item({ kind: "milestone", title: "Austin Spartan Super" }))).toBe(6.2);
    expect(raceMiles(item({ kind: "milestone", title: "Spartan Beast" }))).toBe(13.1);
    expect(raceMiles(item({ kind: "milestone", title: "Mystery race", distanceMi: 8 }))).toBe(8);
    expect(raceMiles(item({ kind: "milestone", title: "Mystery race" }))).toBeNull();
  });
  it("compares the longest recent run with each upcoming race", () => {
    const logs = [log({ date: "2026-11-25", distanceMi: 4 }), log({ date: "2026-10-01", distanceMi: 9 })];
    const races = [item({ id: "r", kind: "milestone", area: "Race", title: "Redbud 10-miler", start: "2027-04-03", end: "2027-04-03" })];
    expect(raceReadiness(logs, races, "2026-12-01")).toEqual([{ id: "r", title: "Redbud 10-miler", miles: 10, longest: 4, pct: 40, days: 123 }]);
  });
  it("gives one headline per quality", () => {
    const tested = exs.map((e) => (e.id === "pullups" && e.state.method === "bodyweight" ? { ...e, state: { ...e.state, testedMax: 6, variation: "Band-assisted pull-up" } } : e));
    const logs = [log({ date: "2026-11-30", distanceMi: 3, durationMin: 30 }), log({ kind: "mobility", date: "2026-12-01" })];
    const h = qualityHeadlines(logs, tested, "2026-12-01");
    expect(h.map((x) => x.quality)).toEqual(["strength", "hypertrophy", "gymnastics", "mobility", "power", "speed", "agility", "anaerobic", "cardio", "endurance"]);
    expect(h.find((x) => x.quality === "strength")?.value).toBe("6 pull-ups");
    expect(h.find((x) => x.quality === "gymnastics")?.value).toBe("Band-assisted");
    expect(h.find((x) => x.quality === "speed")?.value).toBe("10:00/mi");
    expect(h.find((x) => x.quality === "endurance")?.value).toBe("3 mi");
    expect(h.find((x) => x.quality === "mobility")?.value).toBe("1/7 days");
  });
  it("tracks goals up and down", () => {
    const weigh = [0, 1, 2].map((i) => log({ kind: "weigh-in", date: `2026-12-0${i + 1}`, bodyFatPct: 18 - i * 0.5 }));
    const g: Goal = { id: "g", title: "Lean", measure: "bodyfat", target: 12, start: 19, status: "active" };
    const p = goalProgress(g, weigh, exs, "2026-12-03");
    expect(p.current).toBe(17.5);
    expect(p.pct).toBe(21); // (19 - 17.5) / (19 - 12)
    const up: Goal = { id: "u", title: "Pull-ups", measure: "manual", target: 20, current: 5, status: "active" };
    expect(goalProgress(up, [], exs, "2026-12-03")).toEqual({ current: 5, pct: 25 });
  });
});

describe("deleting a lift", () => {
  const before = { method: "two-set" as const, weightKg: 100, incrementKg: 5 };
  const after = { ...before, weightKg: 105 };
  const ex = { ...exs[0], name: "Hack squat", state: after };
  const l = log({ id: "a", kind: "strength", sessionKind: "work", exerciseId: ex.id, prevState: before, resultState: after, date: "2026-12-01" });
  it("takes back the increase the latest log caused, and says so", () => {
    expect(stateAfterRemoving(l, ex, [l])).toEqual(before);
    expect(removeNote(l, ex, [l])).toMatch(/goes back/);
  });
  it("leaves the numbers alone after a later log or a manual change, and says so", () => {
    const later = log({ id: "b", kind: "strength", exerciseId: ex.id, date: "2026-12-05" });
    expect(stateAfterRemoving(l, ex, [l, later])).toBe(after);
    const edited = { ...ex, state: { ...after, weightKg: 90 } };
    expect(stateAfterRemoving(l, edited, [l])).toBe(edited.state);
    expect(removeNote(l, ex, [l, later])).toMatch(/stay as they are/);
  });
  it("says nothing when the log never moved the lift", () => {
    expect(removeNote({ ...l, resultState: before }, { ...ex, state: before }, [l])).toBe("");
  });
});

describe("edit and re-run", () => {
  it("allows re-running only the latest log while the exercise is in the state it produced", () => {
    const ex = { ...exs[0], state: { method: "bodyweight" as const, variation: "Pull-up", testedMax: 10, repsPerSet: 5, needsRetest: false } };
    const r = applyStrength(ex, "work", [{ reps: 5 }, { reps: 5 }, { reps: 5 }, { reps: 5, rir: 3 }]);
    const l = log({ id: "a", kind: "strength", exerciseId: ex.id, prevState: ex.state, resultState: r.exercise.state, date: "2026-12-01" });
    expect(canRerun(l, r.exercise, [l])).toBe(true);
    // A later session for the same lift: no longer the latest.
    const later = log({ id: "b", kind: "strength", exerciseId: ex.id, date: "2026-12-05" });
    expect(canRerun(l, r.exercise, [l, later])).toBe(false);
    // Exercise changed since (e.g. edited in Settings).
    expect(canRerun(l, { ...r.exercise, state: { ...ex.state, repsPerSet: 9 } }, [l])).toBe(false);
    // Old logs without saved state.
    expect(canRerun({ ...l, prevState: undefined }, r.exercise, [l])).toBe(false);
  });
});

describe("pull-up step headline", () => {
  it("waits for the test when the variation is still a ladder choice", async () => {
    const { qualityHeadlines } = await import("./plan");
    const pull = { id: "pullups", name: "Pull-ups", movement: "pull", isPullup: true, state: { method: "bodyweight", variation: "Your ladder step: band-assisted, negatives (5 s down) or full", testedMax: null, repsPerSet: null, needsRetest: false } } as never;
    const g = qualityHeadlines([], [pull], "2026-12-02").find((h) => h.quality === "gymnastics")!;
    expect(g.value).toBe("Test first");
  });
});

describe("skipping one day of a routine", () => {
  const routine = { id: "m", kind: "session", area: "Morning", title: "Morning 15", start: "2026-11-30", end: "2026-12-27", status: "todo", owner: "me", detail: "", results: "", minutes: 15, skippedDays: ["2026-12-07"] } as PlanItem;
  it("skips only that day", () => {
    expect(skippedOn(routine, "2026-12-07")).toBe(true);
    expect(skippedOn(routine, "2026-12-08")).toBe(false);
    expect(skippedOn({ ...routine, status: "skipped" }, "2026-12-08")).toBe(true);
  });
  it("the week's balance drops that day only", () => {
    const full = weekBalance([{ ...routine, skippedDays: [] }], "2026-12-07", () => []).total;
    const less = weekBalance([routine], "2026-12-07", () => []).total;
    expect(full - less).toBeGreaterThan(0);
    expect(less).toBeGreaterThan(0);
  });
});

describe("openingWeek", () => {
  it("opens this week when it has a session", () => {
    expect(openingWeek([item({ start: "2026-12-09", end: "2026-12-09" })], "2026-12-07")).toEqual({ week: "2026-12-07", startsOn: null });
  });
  it("jumps to the plan's first week when this week is empty", () => {
    const items = [item({ start: "2026-12-14", end: "2026-12-14" }), item({ start: "2026-12-16", end: "2026-12-16" })];
    expect(openingWeek(items, "2026-12-10")).toEqual({ week: "2026-12-14", startsOn: "2026-12-14" });
  });
  it("counts a routine that started earlier and runs through this week", () => {
    expect(openingWeek([item({ start: "2026-11-30", end: "2026-12-27" })], "2026-12-10")?.startsOn).toBeNull();
  });
  it("is null with no sessions ahead", () => {
    expect(openingWeek([item({ start: "2026-11-02", end: "2026-11-02" })], "2026-12-10")).toBeNull();
  });
});

describe("nextRace", () => {
  it("picks the soonest race not yet past", () => {
    const items = [
      item({ id: "a", kind: "milestone", area: "Race", title: "Old 5K", start: "2026-10-01", end: "2026-10-01" }),
      item({ id: "b", kind: "milestone", area: "Race", title: "Beast", start: "2027-10-16", end: "2027-10-17" }),
      item({ id: "c", kind: "milestone", area: "Race", title: "Super", start: "2027-05-15", end: "2027-05-15" }),
      item({ id: "d", kind: "milestone", area: "Strength", title: "Re-test", start: "2027-01-03", end: "2027-01-03" }),
    ];
    expect(nextRace(items, "2026-12-07")?.title).toBe("Super");
  });
});

describe("Today's order within a day (page review, Dec 17, Today fix 1)", () => {
  const it_ = (id: string, area: string, title: string, end = "2026-12-07") => ({ id, kind: "session", area, title, start: "2026-12-07", end, status: "todo", owner: "me", detail: "", results: "" }) as PlanItem;
  it("strength leads a day with a run; morning routines stay first, multi-day routines last", () => {
    const day = [it_("run", "Run", "Easy run 30 min"), it_("pull", "Strength", "Pull"), it_("mob", "Mobility", "Hips"), it_("am", "Morning", "Morning routine", "2026-12-13"), it_("pm", "Mobility", "Evening routine", "2026-12-13")];
    expect([...day].sort(bySessionOrder).map((i) => i.id)).toEqual(["am", "pull", "run", "mob", "pm"]);
  });
});
