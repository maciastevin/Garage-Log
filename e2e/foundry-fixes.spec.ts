import { expect, test, type Page } from "@playwright/test";
import { hack, legDay, seed, settings } from "./seed";

// Project Foundry review, Dec 31 2026.
test.beforeEach(({ page }) => page.setDefaultTimeout(5000));
const stored = (page: Page, c: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(`garage-log:v2:${k}`) ?? "{}"), c);
const tab = (page: Page, name: string) => page.locator(".tabbar").getByRole("button", { name, exact: true }).click();

/** A small stand-in for Claude's shared database, which starts empty (the other screen tests use browser storage). */
async function emptyCloud(page: Page) {
  await page.addInitScript(() => {
    type Doc = Record<string, unknown>;
    const store: Record<string, Record<string, Doc>> = {};
    const subs: Record<string, ((s: unknown) => void)[]> = {};
    const snap = (c: string) => ({ docs: Object.entries(store[c] ?? {}).map(([id, d]) => ({ id, exists: true, data: () => d })), metadata: { fromCache: false } });
    const emit = (c: string) => (subs[c] ?? []).forEach((f) => f(snap(c)));
    const db = {
      collection: (c: string) => ({
        onSnapshot: (next: (s: unknown) => void) => { (subs[c] ??= []).push(next); setTimeout(() => next(snap(c)), 0); return () => {}; },
        doc: (id: string) => ({
          get: async () => ({ id, exists: !!store[c]?.[id], data: () => store[c]?.[id] }),
          set: async (d: Doc) => { (store[c] ??= {})[id] = d; emit(c); },
          update: async (d: Doc) => { store[c][id] = { ...store[c][id], ...d }; emit(c); },
          delete: async () => { delete store[c]?.[id]; emit(c); },
        }),
      }),
    };
    const w = window as unknown as { __store: typeof store; claude: unknown };
    w.__store = store;
    w.claude = { use: async (n: string) => { if (n === "db") return db; throw new Error(`no ${n}`); } };
  });
}

test("A starter plan made in an empty shared database comes with its lifts", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-02T09:00:00-06:00") });
  await emptyCloud(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Create my plan" }).click();
  const names = () => page.evaluate(() => Object.keys((window as unknown as { __store: Record<string, object> }).__store.exercises ?? {}).sort());
  await expect.poll(names).toEqual(["dips", "pullups", "pushups", "squats"]);
});

test("Deleting a mistaken lift takes back its weight increase", async ({ page }) => {
  const before = { method: "two-set", weightKg: 100, incrementKg: 5 };
  const after = { ...before, weightKg: 105 };
  const logs = { x: { id: "x", date: "2026-12-07", kind: "strength", exerciseId: "hack", exerciseName: "Hack squat", method: "two-set", sessionKind: "work", sets: [{ reps: 10, weightKg: 100 }, { reps: 15, weightKg: 77.5 }], prevState: before, resultState: after, outcome: "Both targets hit", createdAt: "2026-12-07T10:00:00Z", source: "app" } };
  await seed(page, { settings, exercises: { hack: { ...hack.hack, state: after } }, logs });
  await page.goto("/");
  await tab(page, "Log");
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Hack squat goes back to its numbers from before this entry.")).toBeVisible();
  await page.getByRole("button", { name: "Delete for good" }).click();
  await expect.poll(async () => (await stored(page, "exercises")).hack.state.weightKg).toBe(100);
});

test("A backup restores progress and settings in a fresh browser", async ({ page }) => {
  await seed(page, {});
  await page.goto("/");
  const state = { method: "bodyweight", variation: "Strict pull-up", testedMax: 12, repsPerSet: 8, needsRetest: false };
  const backup = {
    version: 2,
    exercises: [{ id: "pullups", name: "Pull-ups", movement: "pull", isPullup: true, state }],
    settings: { id: "app", weightUnit: "kg", distanceUnit: "mi", cycleStart: "2027-05-16", restSound: true, targets: { kcal: 2222, proteinG: 180 } },
    logs: [{ id: "l1", date: "2026-12-05", kind: "strength", exerciseId: "pullups", exerciseName: "Pull-ups", sets: [{ reps: 8 }], createdAt: "2026-12-05T10:00:00Z", source: "app" }],
  };
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByText("Connections and backup", { exact: true }).click();
  await page.locator('input[type=file][accept="application/json"]').setInputFiles({ name: "b.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  await expect(page.getByText(/^Restored 3 records/)).toBeVisible();
  expect((await stored(page, "exercises")).pullups.state.testedMax).toBe(12);
  expect((await stored(page, "settings")).app).toMatchObject({ weightUnit: "kg", targets: { kcal: 2222 } });
});

test("Finishing a workout again after a failed save doesn't progress the lift twice", async ({ page }) => {
  // 4 × 10 against a target of 8: run again at 9, it would earn another rep.
  const before = { method: "bodyweight", variation: "Strict pull-up", testedMax: 16, repsPerSet: 8, needsRetest: false };
  const after = { ...before, repsPerSet: 9 };
  const id = "pull_2026-12-07";
  const item = { ...legDay.legs, id: "pull", title: "Pull", exercises: ["pullups"], steps: [] };
  const sets = [0, 1, 2, 3].map(() => ({ tag: "work", targetReps: 8, reps: 10, rir: 3, done: true }));
  const workouts = { [id]: { id, itemId: "pull", date: "2026-12-07", title: "Pull", area: "Strength", status: "active", startedAt: "2026-12-07T14:00:00Z", blocks: [{ type: "lift", exerciseId: "pullups", name: "Pull-ups", kind: "work", method: "bodyweight", restMinutes: [3, 4], instruction: "", sets }] } };
  const logs = { [`l-${id}-pullups`]: { id: `l-${id}-pullups`, workoutId: id, date: "2026-12-07", kind: "strength", exerciseId: "pullups", exerciseName: "Pull-ups", sessionKind: "work", sets: [0, 1, 2, 3].map(() => ({ reps: 10, rir: 3 })), prevState: before, resultState: after, outcome: "Progress", createdAt: "2026-12-07T14:30:00Z", source: "app" } };
  await seed(page, { settings, items: { pull: item }, exercises: { pullups: { id: "pullups", name: "Pull-ups", movement: "pull", isPullup: true, state: after } }, workouts, logs });
  await page.goto("/");
  await page.getByRole("button", { name: /Resume workout/i }).click();
  await page.getByRole("button", { name: "Finish", exact: true }).first().click();
  await expect.poll(async () => (await stored(page, "workouts"))[id].status).toBe("finished");
  expect((await stored(page, "exercises")).pullups.state.repsPerSet).toBe(9);
  expect(Object.keys(await stored(page, "logs"))).toHaveLength(1);
});
