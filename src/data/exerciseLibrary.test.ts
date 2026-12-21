import { describe, expect, it } from "vitest";
import { CHECK_DRILLS, EXERCISE_LIBRARY, STYLE_CUE, exerciseInfo, movementDrill } from "./exerciseLibrary";
import { SCREEN_ITEMS, liftArea } from "../engine/foundation";
import { progressTwoSet, twoSetTargets } from "../engine/progression";
import { QUALITIES } from "../engine/qualities";

describe("exercise library", () => {
  it("every entry is complete, with valid qualities and a style cue", () => {
    const ids = new Set<string>();
    for (const e of EXERCISE_LIBRARY) {
      expect(ids.has(e.id), e.id).toBe(false);
      ids.add(e.id);
      for (const k of ["name", "setup", "do", "rep", "stop", "why", "does"] as const) expect(e[k].length, `${e.id}.${k}`).toBeGreaterThan(2);
      expect(e.muscles.length, e.id).toBeGreaterThan(0);
      expect(e.qualities.length, e.id).toBeGreaterThan(0);
      for (const q of e.qualities) expect(QUALITIES).toContain(q);
      expect(STYLE_CUE[e.style]).toBeTruthy();
      if (e.kind === "mobility") expect(e.dose, e.id).toBeTruthy();
    }
  });

  it("follows the program's styles: pull-ups and dips explosive, second lifts and legs controlled", () => {
    expect(exerciseInfo("pullups")!.style).toBe("explosive");
    expect(exerciseInfo("dips")!.style).toBe("explosive");
    for (const id of ["cableRow", "inclineBench", "hackSquat", "lunges", "hamCurl"]) expect(exerciseInfo(id)!.style).toBe("controlled");
    for (const id of ["backExtensions", "shrugs", "wristCurls", "tricepsPushdown", "lateralRaise"]) expect(exerciseInfo(id)!.style).toBe("isolation");
  });

  it("links every mobility check and every movement check to a drill that exists", () => {
    for (const item of SCREEN_ITEMS) {
      if (item.kind === "mobility") {
        expect(CHECK_DRILLS[item.id]?.length, item.id).toBeGreaterThan(0);
        for (const id of CHECK_DRILLS[item.id]) expect(exerciseInfo(id), id).toBeTruthy();
      } else {
        const m = movementDrill(item.id);
        expect(m, item.id).toBeTruthy();
        if (m?.libraryId) expect(exerciseInfo(m.libraryId), m.libraryId).toBeTruthy();
      }
    }
    expect(exerciseInfo(CHECK_DRILLS.arches[0])).toBeTruthy();
  });

  it("shows no program or author names", () => {
    const shown = JSON.stringify(EXERCISE_LIBRARY);
    expect(shown).not.toMatch(/bars ?eagle|calimove|cali move|galper|vitality|movement ?tom|emmet|ido portal/i);
  });

  it("calf raises load the ankles; library-less lifts fall back to their movement", () => {
    expect(liftArea({ id: "gCalfRaise", movement: "legs" })).toBe("ankles");
    expect(liftArea({ id: "myOwnLift", movement: "legs" })).toBe("hips");
    expect(liftArea({ id: "myOwnPress", movement: "push" })).toBe("upper");
  });

  it("an exercise's own 2-Set targets replace 10 / 15", () => {
    expect(twoSetTargets(false, [15, 20])).toEqual([15, 20]);
    const st = { method: "two-set" as const, weightKg: 40, incrementKg: 2.5 };
    expect(progressTwoSet(st, false, [{ reps: 12, weightKg: 40 }, { reps: 16 }]).outcome).toBe("add-weight");
    expect(progressTwoSet(st, false, [{ reps: 12, weightKg: 40 }, { reps: 16 }], [15, 20]).outcome).toBe("repeat");
  });
});
