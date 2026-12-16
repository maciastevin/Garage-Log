import { describe, expect, it } from "vitest";
import type { LogEntry } from "../data/model";
import type { Exercise } from "./types";
import type { Workout, WorkoutLift } from "./workout";
import {
  SCREEN_ITEMS, SCREEN_MAX, MOBILITY_MAX, currentScreen, feetFlagged, ladder, retestItems, screenSummary, screenTotals,
  upperGates, correctDrills, fullPainMap, withLadder, liftPain, trainingPain, postureLinks, type ScreenScore,
} from "./foundation";

const all = (v: ScreenScore) => Object.fromEntries(SCREEN_ITEMS.map((i) => [i.id, v])) as Record<string, ScreenScore>;
const screen = (date: string, scores: Partial<Record<string, ScreenScore>>, extra: Partial<LogEntry["screen"]> = {}): LogEntry => ({
  id: `s-${date}-${Math.random()}`, date, kind: "screen", createdAt: `${date}T08:00:00Z`, source: "app",
  screen: { scores, ...extra },
});
const bw = (id: string, testedMax: number, isPullup = false): Exercise => ({
  id, name: id, movement: "pull", isPullup, state: { method: "bodyweight", variation: id, testedMax, repsPerSet: 7, needsRetest: false },
});
const two = (id: string, weightKg: number, isPullup = false): Exercise => ({
  id, name: id, movement: "pull", isPullup, state: { method: "two-set", weightKg, incrementKg: 2.5 },
});

describe("foundation screen", () => {
  it("has 13 rows scored 0/1/3: 8 mobility (out of 24), 39 in all", () => {
    expect(SCREEN_ITEMS).toHaveLength(13);
    expect(SCREEN_MAX).toBe(39);
    expect(MOBILITY_MAX).toBe(24);
  });

  it("totals clean, minor and stops", () => {
    const s = { ...all(3), hamstrings: 1 as const, lunge: 0 as const };
    const t = screenTotals(s, { knees: 4 });
    expect(t).toMatchObject({ score: 34, clean: 11, minor: 1, stops: 1, scored: 13, maxPain: 4 });
  });

  it("never screened → every area at Evaluate", () => {
    const l = ladder([], "2027-01-04");
    expect(l.screened).toBe(false);
    expect(l.overall).toBe(1);
    expect(l.areas.every((a) => a.stage === 1)).toBe(true);
  });

  it("a clean area is Build; a flaw puts its area at Correct with a retest in 2 weeks", () => {
    const l = ladder([screen("2027-01-05", { ...all(3), deepsquat: 1 })], "2027-01-06");
    const [upper, hips, ankles] = l.areas;
    expect(upper.stage).toBe(3);
    expect(hips.stage).toBe(2);
    expect(hips.retestOn).toBe("2027-01-19");
    expect(hips.drills[0]).toMatch(/Deep squat hold/);
    expect(ankles.stage).toBe(3);
    expect(l.overall).toBe(2);
    expect(l.nextRetest).toBe("2027-01-19");
    expect(retestItems(l).map((i) => i.id)).toEqual(["deepsquat"]);
  });

  it("pain above 2/10 puts its area at Correct even with clean scores", () => {
    const l = ladder([screen("2027-01-05", all(3), { pain: { shoulders: 3, knees: 2 } })], "2027-01-06");
    expect(l.areas[0].stage).toBe(2);
    expect(l.areas[0].painful[0]).toMatchObject({ id: "shoulders", value: 3 });
    expect(l.areas[1].stage).toBe(3);
    expect(l.seePt).toBe(false);
    expect(ladder([screen("2027-01-05", all(3), { pain: { knees: 5 } })], "2027-01-06").seePt).toBe(true);
  });

  it("a retest overrides only the items it scores", () => {
    const logs = [screen("2027-01-05", { ...all(3), deepsquat: 1, ankle: 1 }), screen("2027-01-19", { deepsquat: 3 }, { retest: true })];
    const cur = currentScreen(logs, "2027-01-20");
    expect(cur.scores.deepsquat).toBe(3);
    expect(cur.scores.ankle).toBe(1);
    expect(cur.firstOn).toBe("2027-01-05");
    const l = ladder(logs, "2027-01-20");
    expect(l.areas[1].stage).toBe(3);
    expect(l.areas[2].stage).toBe(2);
    // The retest isn't seen before its date.
    expect(ladder(logs, "2027-01-10").areas[1].stage).toBe(2);
  });

  it("a retest saved with no pain clears earlier pain (the map is saved whole)", () => {
    const first = screen("2026-12-01", { ...all(3), deepsquat: 1 }, { pain: fullPainMap({ knees: 4 }) });
    expect(ladder([first], "2026-12-16").areas.find((a) => a.area === "hips")!.stage).toBe(2);
    // "No pain anywhere" on the retest, and the deep squat now clean.
    const retest = screen("2026-12-16", { deepsquat: 3 }, { pain: fullPainMap({}), retest: true });
    const l = ladder([first, retest], "2026-12-16");
    expect(l.areas.find((a) => a.area === "hips")!.stage).toBe(3);
    expect(l.totals.maxPain).toBe(0);
    expect(l.seePt).toBe(false);
  });

  it("fills every pain spot, unrated as 0", () => {
    const m = fullPainMap({ knees: 3 });
    expect(Object.keys(m)).toHaveLength(9);
    expect(m.knees).toBe(3);
    expect(m.neck).toBe(0);
  });

  it("flagged feet cap ankles at Correct", () => {
    const l = ladder([screen("2027-01-05", all(3))], "2027-01-06", { feetFlag: true });
    expect(l.areas[2].stage).toBe(2);
    expect(l.areas[2].drills.join()).toMatch(/short-foot/);
  });

  it("training pain above 3/10 drops an area back to Correct", () => {
    const l = ladder([screen("2027-01-05", all(3))], "2027-01-06", { trainingPain: { hips: 4, upper: 3 } });
    expect(l.areas[1]).toMatchObject({ stage: 2, droppedBack: true });
    expect(l.areas[0].stage).toBe(3);
  });

  it("upper body climbs by the program's gates", () => {
    expect(upperGates([bw("pullups", 12, true), bw("dips", 20)]).intensity).toBe(false);
    expect(upperGates([bw("pullups", 15, true), bw("dips", 20)]).intensity).toBe(true);
    const ex = [two("pullups", 20, true), two("dips", 40)];
    expect(upperGates(ex)).toMatchObject({ intensity: true, specialize: true });
    const l = ladder([screen("2027-01-05", all(3))], "2027-01-06", { exercises: [two("pullups", 10, true), two("dips", 25)] });
    expect(l.areas[0].stage).toBe(4);
    // Hips have no gate: stay at Build.
    expect(l.areas[1].stage).toBe(3);
  });

  it("reads feet flags from the latest feet check", () => {
    const feet = (date: string, arch: "low" | "neutral"): LogEntry => ({
      id: date, date, kind: "posture", createdAt: `${date}T08:00:00Z`, source: "app",
      posture: { view: "feet", source: "you", findings: [], feet: { left: { arch, heel: "straight" }, right: { arch: "neutral", heel: "straight" } } },
    });
    expect(feetFlagged([feet("2027-01-01", "low")], "2027-01-05")).toBe(true);
    expect(feetFlagged([feet("2027-01-01", "low"), feet("2027-01-03", "neutral")], "2027-01-05")).toBe(false);
  });

  it("summarises a screen in one line", () => {
    expect(screenSummary({ scores: { ...all(3), lunge: 1 } })).toBe("Foundation screen 37/39 · 12 clean · 1 minor · 0 stops · no pain");
    expect(screenSummary({ scores: { lunge: 3 }, retest: true, pain: { knees: 1 } })).toBe("Retest 3/3 · 1 clean · 0 minor · 0 stops · pain up to 1/10");
  });
});

describe("the ladder in training", () => {
  const ex = (id: string, movement: "legs" | "pull", method: "two-set" | "bodyweight"): Exercise =>
    method === "two-set"
      ? { id, name: id, movement, state: { method, weightKg: 100, incrementKg: 2.5 } }
      : { id, name: id, movement, state: { method, variation: id, testedMax: 10, repsPerSet: 5, needsRetest: false } };
  const exercises = [ex("hack", "legs", "two-set"), ex("pullups", "pull", "bodyweight")];
  const lift = (exerciseId: string, method: "two-set" | "bodyweight"): WorkoutLift => ({
    type: "lift", exerciseId, name: exerciseId, kind: "work", method, restMinutes: [3, 4], instruction: "",
    sets: [{ tag: "warmup", weightKg: 50, done: false }, { tag: "work", weightKg: method === "two-set" ? 100 : undefined, targetReps: 5, done: false }],
  });
  const w: Workout = { id: "w", itemId: "i", date: "2027-01-12", title: "T", area: "Strength", status: "active", startedAt: "", blocks: [lift("hack", "two-set"), lift("pullups", "bodyweight")] };

  it("does nothing before the first screen", () => {
    expect(withLadder(w, ladder([], "2027-01-12"), exercises)).toBe(w);
  });

  it("adds Correct drills and gates lifts that load an area at Correct", () => {
    const l = ladder([screen("2027-01-05", { ...all(3), deepsquat: 1, hamstrings: 0 })], "2027-01-12");
    expect(correctDrills(l).map((d) => d.id)).toEqual(["fd-hamstrings", "fd-deepsquat"]);
    const out = withLadder(w, l, exercises);
    expect(out.blocks.slice(0, 2).map((b) => b.type === "step" && b.name)).toEqual(["Correct: Jefferson curls", "Correct: Resting squat"]);
    const [hack, pull] = out.blocks.filter((b): b is WorkoutLift => b.type === "lift");
    expect(hack.light?.why).toMatch(/Hips and legs are at Correct/);
    expect(hack.sets.map((s) => s.weightKg)).toEqual([0]);
    expect(pull.light).toBeUndefined();
    // Upper body at Correct: one rep fewer on Bodyweight Method lifts.
    const up = withLadder(w, ladder([screen("2027-01-05", { ...all(3), overhead: 1 })], "2027-01-12"), exercises);
    const p = up.blocks.find((b): b is WorkoutLift => b.type === "lift" && b.exerciseId === "pullups")!;
    expect(p.sets[1].targetReps).toBe(4);
  });

  it("pain above 3/10 stops the lift and drops its area back after the workout", () => {
    const mild = liftPain(lift("hack", "two-set"), 2);
    expect(mild.pain).toBe(2);
    expect(mild.light).toBeUndefined();
    const hurt = liftPain(lift("hack", "two-set"), 5);
    expect(hurt.light?.why).toMatch(/stop this lift/);
    const done: Workout = { ...w, status: "finished", blocks: [hurt] };
    const tp = trainingPain([done], exercises, "2027-01-05", "2027-01-20");
    expect(tp).toEqual({ hips: 5 });
    const l = ladder([screen("2027-01-05", all(3))], "2027-01-20", { trainingPain: tp });
    expect(l.areas[1]).toMatchObject({ stage: 2, droppedBack: true });
    expect(trainingPain([done], exercises, "2027-01-15", "2027-01-20")).toEqual({});
  });
});

describe("posture findings and the ladder", () => {
  it("groups flagged findings by area and says what they change", () => {
    const f = [
      { key: "hipTilt", label: "Hip height", severity: "mild" as const },
      { key: "lateralShift", label: "Weight shift", severity: "mild" as const },
      { key: "forwardHead", label: "Head position", severity: "ok" as const },
    ];
    expect(postureLinks(f, ladder([], "2027-01-06"))[0].line).toMatch(/^These 2 findings point to hips and legs\. The foundation screen/);
    const l = ladder([screen("2027-01-05", { ...all(3), lunge: 1 })], "2027-01-06");
    const links = postureLinks(f, l);
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ area: "hips", stage: 2, findings: ["Hip height", "Weight shift"] });
    expect(links[0].line).toMatch(/already at Correct/);
    expect(links[0].retestOn).toBe("2027-01-19");
    expect(postureLinks(f, ladder([screen("2027-01-05", all(3))], "2027-01-06"))[0].line).toMatch(/passed the screen \(Build\)/);
  });
});

describe("pass marks", () => {
  it("applies your own pass text to the checks and the retest list", async () => {
    const { screenItems } = await import("./foundation");
    const items = screenItems({ ankle: { pass: "Knee touches the wall with toes 12 cm away" }, lunge: { pass: "  " } });
    expect(items.find((i) => i.id === "ankle")!.pass).toBe("Knee touches the wall with toes 12 cm away");
    expect(items.find((i) => i.id === "lunge")!.pass).toBe(SCREEN_ITEMS.find((i) => i.id === "lunge")!.pass);
    const l = ladder([screen("2027-01-05", { ...all(3), ankle: 1 })], "2027-01-06");
    expect(retestItems(l, { ankle: { pass: "12 cm" } })[0].pass).toBe("12 cm");
  });
});
