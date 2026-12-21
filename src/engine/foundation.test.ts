import { describe, expect, it } from "vitest";
import type { LogEntry } from "../data/model";
import type { Exercise } from "./types";
import type { Workout, WorkoutLift, WorkoutStepEntry } from "./workout";
import {
  areaFindings,
  retestStatus,
  SCREEN_ITEMS, SCREEN_MAX, MOBILITY_MAX, currentScreen, feetFlagged, ladder, retestItems, screenSummary, screenTotals,
  upperGates, correctDrills, withLadder, liftPain, trainingPain, postureLinks, afterPainCarry, withAfterPain, fullPainMap, retestScope, areaRungLine, foundationHint, type ScreenScore,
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

  it("before the first screen, adds no drills and changes no work sets (only max tests are held)", () => {
    expect(withLadder(w, ladder([], "2027-01-12"), exercises)).toEqual(w);
  });

  it("adds Correct drills and gates lifts that load an area at Correct", () => {
    const l = ladder([screen("2027-01-05", { ...all(3), deepsquat: 1, hamstrings: 0 })], "2027-01-12");
    expect(correctDrills(l).map((d) => d.id)).toEqual(["fd-hamstrings", "fd-deepsquat"]);
    const out = withLadder(w, l, exercises);
    // Pulsed in the warm-up (library dose), held after training.
    const warm = out.blocks.slice(0, 2).filter((b): b is WorkoutStepEntry => b.type === "step");
    expect(warm.map((b) => [b.name, b.section, b.libraryId])).toEqual([
      ["Correct: Jefferson curl", "warmup", "m-jefferson-curl"],
      ["Correct: Resting squat", "warmup", "m-resting-squat"],
    ]);
    expect(warm[0].target).toBe("1 × 5 slow, no weight");
    const holds = out.blocks.filter((b): b is WorkoutStepEntry => b.type === "step" && b.section === "finish");
    expect(holds.map((b) => [b.id, b.name, b.target])).toEqual([
      ["fd-hamstrings-hold", "Correct holds: Jefferson curl", "2–3 × 5–10 with a 10–20 s hold"],
      ["fd-deepsquat-hold", "Correct holds: Resting squat", "Build to 30 s in and out, then minutes"],
    ]);
    // A movement check gets its slow movement drill, no holds.
    const mv = correctDrills(ladder([screen("2027-01-05", { ...all(3), lunge: 1 })], "2027-01-12"));
    expect(mv).toEqual([{ id: "fd-lunge", name: "Correct: supported split squat", target: "2 × 8 each leg, slow", area: "hips", libraryId: "gSplitSquat" }]);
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

  it("Learn's area card names the person's own findings and the retest (page review, Dec 17)", () => {
    const l = ladder([screen("2026-12-08", { ...all(3), overhead: 1, deepsquat: 1 }, { pain: { knees: 4 } })], "2026-12-17");
    const hips = l.areas.find((a) => a.area === "hips")!;
    expect(areaFindings(hips)).toBe("Deep squat scored 1 · Knees 4/10");
    expect(retestStatus(hips, "2026-12-17")).toEqual({ due: false, text: "Retest due Dec 22" });
    expect(retestStatus(hips, "2026-12-22")).toEqual({ due: true, text: "Retest now" });
    const upper = l.areas.find((a) => a.area === "upper")!;
    expect(areaFindings(upper)).toBe("Overhead reach scored 1");
    const ankles = l.areas.find((a) => a.area === "ankles")!;
    expect(ankles.stage).not.toBe(2);
    expect(retestStatus(ankles, "2026-12-17")).toBeNull();
  });
});

describe("pain after a session carries to the next one (page review, Dec 17)", () => {
  const ex = (id: string, movement: "legs" | "pull"): Exercise => ({ id, name: id, movement, state: { method: "two-set", weightKg: 100, incrementKg: 2.5 } });
  const exercises = [ex("hack", "legs"), ex("row", "pull")];
  const lift = (exerciseId: string, done = false): WorkoutLift => ({
    type: "lift", exerciseId, name: exerciseId, kind: "work", method: "two-set", restMinutes: [3, 4], instruction: "",
    sets: [{ tag: "warmup", weightKg: 50, done }, { tag: "work", weightKg: 100, targetReps: 5, done }],
  });
  const finished = (id: string, date: string, blocks: WorkoutLift[], pain?: Partial<Workout>): Workout =>
    ({ id, itemId: id, date, title: id === "legs1" ? "Legs" : "Pull", area: "Strength", status: "finished", startedAt: `${date}T17:00:00Z`, finishedAt: `${date}T18:00:00Z`, blocks, ...pain });
  const legsWithPain = finished("legs1", "2026-12-16", [lift("hack", true)], { afterPain: "pain", afterPainSite: "hips", afterPainScore: 5 });
  const next: Workout = { id: "legs2", itemId: "legs2", date: "2026-12-18", title: "Legs", area: "Strength", status: "active", startedAt: "", blocks: [lift("hack"), lift("row")] };

  it("Pain 5 at hips makes the next leg session open lighter with that reason", () => {
    const carry = afterPainCarry([legsWithPain], exercises, "2026-12-18");
    expect(carry).toHaveLength(1);
    const out = withAfterPain(next, carry, exercises);
    const [hack, row] = out.blocks.filter((b): b is WorkoutLift => b.type === "lift");
    expect(hack.light?.why).toBe("Pain 5/10 at hips after Legs on Dec 16: lighter today, 3 s down, full range. Stop if it goes above 3/10.");
    expect(hack.sets.map((s) => s.weightKg)).toEqual([0]);
    expect(row.light).toBeUndefined();
  });

  it("3/10 or less, or no site, changes nothing", () => {
    expect(afterPainCarry([{ ...legsWithPain, afterPainScore: 3 }], exercises, "2026-12-18")).toEqual([]);
    expect(afterPainCarry([{ ...legsWithPain, afterPainSite: undefined }], exercises, "2026-12-18")).toEqual([]);
    expect(afterPainCarry([{ ...legsWithPain, afterPain: "none" }], exercises, "2026-12-18")).toEqual([]);
  });

  it("stops once a later session has loaded the area, or after 14 days", () => {
    const pull = finished("pull1", "2026-12-17", [lift("row", true)]);
    expect(afterPainCarry([legsWithPain, pull], exercises, "2026-12-18")).toHaveLength(1);
    const legs2 = finished("legs2", "2026-12-18", [lift("hack", true)]);
    expect(afterPainCarry([legsWithPain, legs2], exercises, "2026-12-19")).toEqual([]);
    expect(afterPainCarry([legsWithPain], exercises, "2026-12-31")).toEqual([]);
  });

  it("feet pain lightens leg lifts; upper pain lightens the rest", () => {
    const feet = afterPainCarry([{ ...legsWithPain, afterPainSite: "feet" }], exercises, "2026-12-18");
    expect(feet[0].area).toBe("ankles");
    const elbows = afterPainCarry([{ ...legsWithPain, afterPainSite: "elbows", afterPainScore: 6 }], exercises, "2026-12-18");
    const out = withAfterPain(next, elbows, exercises).blocks.filter((b): b is WorkoutLift => b.type === "lift");
    expect(out.map((b) => !!b.light)).toEqual([false, true]);
  });
});

describe("a retest clears pain and old scores (page review, Dec 17, Start fix 1)", () => {
  const dec1 = screen("2026-12-01", all(3), { pain: { knees: 4 } });

  it("Dec 1 clean with knees 4, then a Dec 17 retest saved with No pain anywhere: hips at 3 · Build", () => {
    const before = ladder([dec1], "2026-12-17");
    const hips = () => (l: ReturnType<typeof ladder>) => l.areas.find((a) => a.area === "hips")!;
    expect(hips()(before).stage).toBe(2);
    expect(retestItems(before)).toEqual([]);
    expect(retestScope(before)).toBe("pain map");
    const retest = screen("2026-12-17", {}, { retest: true, pain: fullPainMap({}) });
    const after = ladder([dec1, retest], "2026-12-17");
    expect(hips()(after).stage).toBe(3);
    expect(hips()(after).why).toBe("All clean, no pain");
  });

  it("the next retest is dated from the retest, not from the first screen", () => {
    const still = screen("2026-12-17", {}, { retest: true, pain: fullPainMap({ knees: 4 }) });
    const l = ladder([dec1, still], "2026-12-17");
    expect(l.areas.find((a) => a.area === "hips")!.retestOn).toBe("2026-12-31");
  });

  it("the full map rates every site, unrated ones 0; the scope counts checks plus the pain map", () => {
    expect(fullPainMap({ hips: 2 })).toMatchObject({ hips: 2, knees: 0, neck: 0, feet: 0 });
    expect(Object.keys(fullPainMap({}))).toHaveLength(9);
    const l = ladder([screen("2026-12-01", { ...all(3), deepsquat: 1 })], "2026-12-17");
    expect(retestScope(l)).toBe("1 check + pain map");
  });
});

describe("where you stand in Settings (page review, Dec 18)", () => {
  it("reads each area's rung and retest", () => {
    const l = ladder([screen("2026-12-05", { ...all(3), deepsquat: 1 }, { pain: fullPainMap({ knees: 3 }) })], "2026-12-20");
    const hips = l.areas.find((a) => a.area === "hips")!;
    // With its findings, as Learn says them (page review, Dec 19).
    expect(areaRungLine(hips, "2026-12-20")).toBe("Hips and legs · Correct · retest due · Deep squat 1 · Knees 3/10");
    expect(areaRungLine(hips, "2026-12-10")).toBe("Hips and legs · Correct · retest Dec 19 · Deep squat 1 · Knees 3/10");
    expect(foundationHint(l, "2026-12-20")).toBe("Hips and legs · retest due");
    expect(foundationHint(l, "2026-12-10")).toBe("Last screen Dec 5 · screen each block, test week");
    expect(areaRungLine(l.areas.find((a) => a.area === "upper")!, "2026-12-20")).toBe("Upper body · Build");
    expect(retestScope(l)).toBe("1 check + pain map");
  });
});

describe("no automatic max test before a screen (page review, Dec 18)", () => {
  it("withLadder holds a test lift as practice when nothing is screened", () => {
    const w = { id: "w", itemId: "i", date: "2026-12-07", title: "Push", area: "Strength", status: "active", startedAt: "", blocks: [
      { type: "lift", exerciseId: "push", name: "Push-ups", kind: "test", method: "bodyweight", restMinutes: [4, 4], instruction: "", sets: [{ tag: "test", done: false }] },
    ] } as unknown as Workout;
    const out = withLadder(w, ladder([], "2026-12-07"), []);
    expect((out.blocks[0] as WorkoutLift).light?.why).toMatch(/^Do the foundation check first/);
  });
});

describe("postureCard (page review Dec 17; Tevin Dec 21: 14 days)", () => {
  it("rows per view with the area's rung, next check 14 days after the oldest view", async () => {
    const { postureCard, ladder: build } = await import("./foundation");
    const ITEMS = ["overhead", "behind", "wrists", "push", "pull", "hamstrings", "hipflexors", "hipswide", "deepsquat", "squat", "hinge", "lunge", "ankle"];
    const scores = Object.fromEntries(ITEMS.map((id) => [id, id === "deepsquat" ? 1 : 3]));
    const logs = [
      { id: "s", date: "2026-12-01", kind: "screen", createdAt: "2026-12-01T08:00:00Z", source: "app", screen: { scores, pain: {} } },
      { id: "f", date: "2026-12-04", kind: "posture", createdAt: "2026-12-04T08:00:00Z", source: "app", posture: { view: "front", source: "device", findings: [
        { key: "hipTilt", label: "Hips level", severity: "mild", value: "5.4°", detail: "" },
        { key: "lateralShift", label: "Weight shift", severity: "mild", value: "7%", detail: "" },
        { key: "shoulderTilt", label: "Shoulders level", severity: "ok", value: "1°", detail: "" }] } },
      { id: "t", date: "2026-12-12", kind: "posture", createdAt: "2026-12-12T08:00:00Z", source: "app", posture: { view: "feet", source: "you", findings: [{ key: "archLow", label: "Arches", severity: "ok", value: "hold", detail: "" }] } },
    ] as unknown as LogEntry[];
    const card = postureCard(logs, build(logs, "2026-12-14"), "2026-12-14", 14);
    expect(card.nextOn).toBe("2026-12-18");
    expect(card.rows.map((r) => [r.view, r.label, r.area])).toEqual([
      ["front", "Hips level", "Hips and legs · Correct"],
      ["front", "Weight shift", "Hips and legs · Correct"],
      ["feet", "Nothing stood out", null],
    ]);
  });
});
