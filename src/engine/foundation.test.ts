import { describe, expect, it } from "vitest";
import type { LogEntry } from "../data/model";
import type { Exercise } from "./types";
import {
  SCREEN_ITEMS, SCREEN_MAX, MOBILITY_MAX, currentScreen, feetFlagged, ladder, retestItems, screenSummary, screenTotals,
  upperGates, type ScreenScore,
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
