import { describe, expect, it } from "vitest";
import { LESSON_PACK, type Lesson } from "../data/lessons";
import { AREA_LESSONS, PHILOSOPHY_LESSONS, PHILOSOPHY_SERIES } from "../data/philosophyLessons";
import type { PlanItem } from "../data/model";
import { dailyLesson, forTodayCards, howLesson, lessonsForDay, libraryCards, searchLessons } from "./learn";
import { defaultExercises } from "./session";
import type { Exercise } from "./types";

const item = (p: Partial<PlanItem>): PlanItem => ({
  id: "x",
  title: "",
  kind: "session",
  area: "Strength",
  start: "2026-12-01",
  end: "2026-12-01",
  status: "todo",
  owner: "me",
  detail: "",
  results: "",
  ...p,
});
const exs = defaultExercises();
const exFor = (i: PlanItem): Exercise[] => exs.filter((e) => (i.exercises ?? []).includes(e.id));

describe("learn", () => {
  it("has no program or author names in anything shown", () => {
    const shown = [...LESSON_PACK, ...PHILOSOPHY_LESSONS].flatMap((l) => [l.title, l.summary, ...l.keyRules, ...l.cues, ...l.mistakes]).join(" ");
    expect(shown).not.toMatch(/bars ?eagle|barseagle|calimove|cali move|bigger leaner|ganbaru|stew smith|galpin|huberman/i);
  });

  it("gives every lift in Block 1 a How card", () => {
    for (const id of ["pullups", "pushups", "hackSquat", "lunges", "hamCurl", "cableRow", "inclineBench"]) {
      expect(howLesson(LESSON_PACK, id), id).not.toBeNull();
    }
    expect(howLesson(LESSON_PACK, "pullups")?.id).toBe("pull-ups");
    expect(howLesson(LESSON_PACK, "dips")?.id).toBe("dips");
    expect(howLesson(LESSON_PACK, "nope")).toBeNull();
  });

  it("puts the cards that match today's sessions first", () => {
    const items = [item({ id: "s", exercises: ["pullups", "pushups"] }), item({ id: "m", area: "Morning", start: "2026-11-30", end: "2026-12-06" })];
    const ids = lessonsForDay(LESSON_PACK, items, "2026-12-01", exFor).map((l) => l.id);
    expect(ids.slice(0, 2).sort()).toEqual(["pull-ups", "push-ups"]);
    expect(ids).toContain("morning-mobility");
    expect(ids).not.toContain("building-mileage");
  });

  it("doesn't offer a card written for other lifts (starter squat day ≠ hack squat leg day)", () => {
    const items = [item({ id: "s", exercises: ["squats"] })];
    const ids = lessonsForDay(LESSON_PACK, items, "2026-12-01", exFor).map((l) => l.id);
    expect(ids).not.toContain("leg-day");
    expect(ids.length).toBeGreaterThan(0);
  });

  it("picks one card a day without repeats until all are read", () => {
    const pack: Lesson[] = ["a", "b", "c"].map((id, i) => ({ id, order: i, title: id, qualities: ["strength"], summary: "", keyRules: [], cues: [], mistakes: [], exerciseIds: [] }));
    const today = [pack[1]];
    expect(dailyLesson(pack, today, {}, {}, "d1")?.id).toBe("b");
    expect(dailyLesson(pack, today, { b: "d1" }, {}, "d2")?.id).toBe("a");
    expect(dailyLesson(pack, today, { b: "d1" }, { d2: "c" }, "d2")?.id).toBe("c");
    expect(dailyLesson(pack, today, { a: "d2", b: "d1", c: "d3" }, {}, "d4")?.id).toBe("b");
    expect(dailyLesson([], [], {}, {}, "d1")).toBeNull();
  });

  it("filters by quality and searches by exercise name", () => {
    expect(searchLessons(LESSON_PACK, "endurance", "", exs).map((l) => l.id)).toContain("building-mileage");
    expect(searchLessons(LESSON_PACK, null, "dips", exs).map((l) => l.id)).toContain("dips");
    expect(searchLessons(LESSON_PACK, "mobility", "squat", exs).every((l) => l.qualities.includes("mobility"))).toBe(true);
  });
});

describe("each card once, at the right rung (page review, Dec 18)", () => {
  const all = [...LESSON_PACK, ...PHILOSOPHY_LESSONS];
  // Sample: a mobility session and an easy run today; hips at Correct (deep squat 1), ankles at Build.
  const items = [item({ id: "mob", title: "Mobility", area: "Mobility" }), item({ id: "run", title: "Easy run", area: "Run" })];
  const forDay = lessonsForDay(all, items, "2026-12-01", exFor);
  const above = [...PHILOSOPHY_SERIES, AREA_LESSONS.hips];
  const today = forTodayCards(forDay, { areaLessons: AREA_LESSONS, correctAreas: ["hips"], shownAbove: above });

  it("leaves out area cards for areas not at Correct and cards shown above", () => {
    expect(forDay.some((l) => l.id === AREA_LESSONS.ankles)).toBe(true); // the old behaviour this fixes
    expect(today.map((l) => l.id)).not.toContain(AREA_LESSONS.ankles);
    expect(today.map((l) => l.id)).not.toContain(AREA_LESSONS.hips);
    expect(today.length).toBeLessThanOrEqual(4);
  });

  it("the Library repeats nothing shown above it, so 'Why the squat waits' shows once", () => {
    const lib = libraryCards(all, { areaLessons: AREA_LESSONS, correctAreas: ["hips"], shownAbove: [...above, ...today.map((l) => l.id)] });
    expect(lib.map((l) => l.id)).not.toContain(AREA_LESSONS.ankles);
    const ids = [...above, ...today.map((l) => l.id), ...lib.map((l) => l.id)];
    expect(ids.filter((id) => id === AREA_LESSONS.hips)).toHaveLength(1);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
