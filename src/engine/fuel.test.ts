import { describe, expect, it } from "vitest";
import type { Food, LogEntry } from "../data/model";
import { averageIntake, calorieConflicts, mealAtPortion, rebalanceMacros, dayTotals, macroGoalCheck, portionLabel, scaleMeal, mealFields, mealSlot, likelyDuplicates, mealsBySlot, mealsOn, rankFoods, yesterdaysSlots } from "./fuel";

const meal = (date: string, title: string, kcal: number, proteinG: number, time?: string): LogEntry => ({
  id: `${date}-${title}`,
  date,
  kind: "meal",
  createdAt: `${date}T12:00:00Z`,
  source: "app",
  title,
  kcal,
  proteinG,
  time,
});

const logs: LogEntry[] = [
  meal("2026-12-01", "Eggs and toast", 450, 30, "07:15"),
  meal("2026-12-01", "Chicken rice bowl", 640, 48, "12:30"),
  meal("2026-12-01", "Steak and potatoes", 900, 60, "18:45"),
  meal("2026-12-02", "Shake", 300, 50, "15:30"),
  meal("2026-12-02", "Eggs and toast", 450, 30, "07:00"),
  { id: "w", date: "2026-12-02", kind: "weigh-in", createdAt: "x", source: "app", weightLb: 180 },
];

describe("fuel", () => {
  it("totals a day and orders meals by time", () => {
    expect(dayTotals(logs, "2026-12-01")).toEqual({ kcal: 1990, proteinG: 138, carbsG: 0, fatG: 0, meals: 3 });
    expect(mealsOn(logs, "2026-12-02").map((m) => m.title)).toEqual(["Eggs and toast", "Shake"]);
    expect(dayTotals(logs, "2026-12-05").meals).toBe(0);
  });

  it("averages only days with meals, before today", () => {
    // Dec 3: days Dec 2 and Dec 1 have meals (750 and 1990).
    expect(averageIntake(logs, "2026-12-03")).toEqual({ kcal: 1370, proteinG: 109, daysLogged: 2 });
    // Today's meals don't count yet.
    expect(averageIntake(logs, "2026-12-02")).toEqual({ kcal: 1990, proteinG: 138, daysLogged: 1 });
    expect(averageIntake(logs, "2026-11-01")).toBeNull();
  });

  it("slots meals by time of day", () => {
    expect(mealSlot("07:15")).toBe("Breakfast");
    expect(mealSlot("12:30")).toBe("Lunch");
    expect(mealSlot("15:30")).toBe("Snack");
    expect(mealSlot("18:45")).toBe("Dinner");
    expect(mealSlot("23:00")).toBe("Snack");
    expect(mealSlot(undefined)).toBe("Snack");
  });

  it("groups yesterday's meals for one-tap repeats", () => {
    const g = yesterdaysSlots(logs, "2026-12-02");
    expect(g.map((x) => [x.slot, x.kcal, x.proteinG])).toEqual([
      ["Breakfast", 450, 30],
      ["Lunch", 640, 48],
      ["Dinner", 900, 60],
    ]);
  });

  it("ranks saved foods by use, then recency", () => {
    const foods: Food[] = [
      { id: "a", name: "A", kcal: 1, proteinG: 1, uses: 1, lastUsedAt: "2026-12-02" },
      { id: "b", name: "B", kcal: 1, proteinG: 1, uses: 5, lastUsedAt: "2026-11-01" },
      { id: "c", name: "C", kcal: 1, proteinG: 1, uses: 1, lastUsedAt: "2026-12-03" },
    ];
    expect(rankFoods(foods).map((f) => f.id)).toEqual(["b", "c", "a"]);
  });

  it("copies food fields for a repeat", () => {
    expect(mealFields({ id: "f", name: "Shake", kcal: 300, proteinG: 50 })).toEqual({ title: "Shake", kcal: 300, proteinG: 50, carbsG: undefined, fatG: undefined });
    expect(mealFields(logs[0]).title).toBe("Eggs and toast");
  });
});

describe("meals by slot", () => {
  it("groups a day's meals in day order with subtotals", () => {
    const g = mealsBySlot([meal("2026-12-01", "Steak", 700, 60, "19:00"), meal("2026-12-01", "Eggs", 300, 20, "07:00"), meal("2026-12-01", "Toast", 200, 6, "07:05"), meal("2026-12-01", "Bar", 200, 20)]);
    expect(g.map((s) => s.slot)).toEqual(["Breakfast", "Lunch", "Snack", "Dinner"]);
    expect(g[0]).toMatchObject({ kcal: 500, proteinG: 26 });
    expect(g[0].meals.map((m) => m.title)).toEqual(["Eggs", "Toast"]);
    expect(g[1].meals).toEqual([]);
    expect(g[2].meals.map((m) => m.title)).toEqual(["Bar"]);
    expect(g[3].kcal).toBe(700);
  });
});

describe("likely duplicate meals", () => {
  it("flags the same meal at the same minute on a nearby day", () => {
    const a = { ...meal("2026-11-30", "Penicillin soup", 380, 24, "17:34"), via: "sheet" as const };
    const b = { ...meal("2026-12-01", "Penicillin soup", 380, 24, "17:34"), via: "sheet" as const };
    const c = meal("2026-12-01", "Protein shake", 130, 20, "18:17");
    const d = meal("2026-11-30", "Protein shake", 130, 20, "14:30");
    const dups = likelyDuplicates([a, b, c, d]);
    expect(dups).toHaveLength(1);
    expect(dups[0].meal).toBe(b);
    expect(likelyDuplicates([a, { ...b, dupOk: true }])).toEqual([]);
    expect(likelyDuplicates([a, { ...b, date: "2026-12-05" }])).toEqual([]);
  });
  it("leaves a habit meal alone: same breakfast logged each morning, or Same as yesterday", () => {
    const mon = { ...meal("2026-11-30", "Oats and whey", 520, 45, "07:30"), createdAt: "2026-11-30T13:31:00Z" };
    const tue = { ...meal("2026-12-01", "Oats and whey", 520, 45, "07:30"), createdAt: "2026-12-01T13:40:00Z" };
    expect(likelyDuplicates([mon, tue])).toEqual([]);
    // Two days entered within minutes of each other (a paste or import) still count.
    expect(likelyDuplicates([mon, { ...tue, createdAt: "2026-11-30T13:35:00Z" }])).toHaveLength(1);
  });
});

describe("macroGoalCheck", () => {
  it("adds macros at 4/4/9 kcal per gram", () => {
    expect(macroGoalCheck({ kcal: 1800, proteinG: 120, carbsG: 170, fatG: 60 })).toEqual({ kcal: 1700, over: false });
  });
  it("flags goals that add up to more than 5% over calories", () => {
    expect(macroGoalCheck({ kcal: 1800, proteinG: 120, carbsG: 250, fatG: 70 })?.over).toBe(true);
    expect(macroGoalCheck({ kcal: 1800, proteinG: 120, carbsG: 200, fatG: 60 })?.over).toBe(false); // 1,820 is within 5%
  });
  it("needs a calorie goal and a carb or fat goal", () => {
    expect(macroGoalCheck({ proteinG: 120, carbsG: 200 })).toBeNull();
    expect(macroGoalCheck({ kcal: 1800, proteinG: 120 })).toBeNull();
  });
});

describe("scaleMeal", () => {
  const lasagna = { kcal: 840, proteinG: 42, carbsG: 70, fatG: 41 };
  it("halves a fresh estimate", () => {
    expect(scaleMeal(lasagna, 1, 0.5)).toEqual({ kcal: 420, proteinG: 21, carbsG: 35, fatG: 21 });
  });
  it("rescales a logged half portion from the full serving, not from the half", () => {
    const half = scaleMeal(lasagna, 1, 0.5);
    expect(scaleMeal(half, 0.5, 1.5)).toEqual({ kcal: 1260, proteinG: 63, carbsG: 105, fatG: 63 });
  });
  it("keeps missing carbs and fat missing", () => {
    expect(scaleMeal({ kcal: 300, proteinG: 20 }, 1, 2)).toEqual({ kcal: 600, proteinG: 40, carbsG: undefined, fatG: undefined });
  });
  it("labels portions other than one serving", () => {
    expect(portionLabel(1)).toBeNull();
    expect(portionLabel(0.5)).toBe("½ serving");
    expect(portionLabel(2)).toBe("2 servings");
  });
});

describe("audit fixes (Dec 2026)", () => {
  it("changing a portion back and forth doesn't drift", () => {
    const m = { kcal: 130, proteinG: 3, carbsG: 22, fatG: 4 };
    const q = mealAtPortion(m, 0.25);
    const back = mealAtPortion(q, 1);
    expect({ kcal: back.kcal, proteinG: back.proteinG, carbsG: back.carbsG, fatG: back.fatG }).toEqual(m);
    expect(mealAtPortion(q, 2).kcal).toBe(260);
  });
  it("moves carbs (or fat) with the calorie goal", () => {
    expect(rebalanceMacros({ kcal: 1800, carbsG: 140, fatG: 100 }, 1600)).toEqual({ carbsG: 90 });
    expect(rebalanceMacros({ kcal: 1800, fatG: 60 }, 1890)).toEqual({ fatG: 70 });
    expect(rebalanceMacros({ kcal: 1800 }, 1600)).toEqual({});
  });
  it("finds a saved food logged at clearly different calories", () => {
    const food = { id: "f", name: "Crunchmaster multi-seed crackers (1 serving, 14 crackers)", kcal: 260, proteinG: 6 };
    const meal = { id: "m", kind: "meal", source: "app", date: "2026-12-04", createdAt: "2026-12-04T16:54:00Z", title: "Crunchmaster multi-seed crackers (14 crackers, 1 serving)", kcal: 130, proteinG: 3 } as LogEntry;
    expect(calorieConflicts([meal], [food], "2026-12-06")).toHaveLength(1);
    expect(calorieConflicts([meal], [{ ...food, confirmedAt: "2026-12-05T00:00:00Z" }], "2026-12-06")).toHaveLength(0);
    expect(calorieConflicts([{ ...meal, kcal: 250 }], [food], "2026-12-06")).toHaveLength(0);
  });
});

describe("fuelNextStep (page review, Dec 19)", () => {
  it("weigh-in, then targets, then the slot's same-as-yesterday, then a photo", async () => {
    const { fuelNextStep } = await import("./fuel");
    const base = { weighedIn: true, hasTargets: true, slotEmpty: true, sameYesterday: true, canPhoto: true };
    expect(fuelNextStep({ ...base, weighedIn: false, hasTargets: false })).toBe("weigh-in");
    expect(fuelNextStep({ ...base, hasTargets: false })).toBe("targets");
    expect(fuelNextStep(base)).toBe("same");
    expect(fuelNextStep({ ...base, slotEmpty: false })).toBe("photo");
    expect(fuelNextStep({ ...base, sameYesterday: false, canPhoto: false })).toBe("add");
  });
});
