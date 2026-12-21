import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 18), Workout finish fix 1: hold workout max tests to the testing rules.
const ex = (testedMax: number | null) => ({ push: { id: "push", name: "Push-ups", movement: "push", state: { method: "bodyweight", needsRetest: testedMax == null, testedMax, repsPerSet: testedMax ? 10 : null, variation: "push-ups" } } });
const items = { p: { id: "p", kind: "session", status: "todo", owner: "me", results: "", detail: "", area: "Strength", title: "Push · test day", start: "2026-12-07", end: "2026-12-07", exercises: ["push"] } };
const ITEMS = ["overhead", "behind", "wrists", "push", "pull", "hamstrings", "hipflexors", "hipswide", "deepsquat", "squat", "hinge", "lunge", "ankle"];
const screened = { s1: { id: "s1", date: "2026-12-01", kind: "screen", createdAt: "2026-12-01T08:00:00Z", source: "app", screen: { scores: Object.fromEntries(ITEMS.map((i) => [i, 3])), pain: {} } } };

async function doTheTest(page: import("@playwright/test").Page) {
  const run = page.getByRole("dialog", { name: /workout/ });
  const act = run.locator(".active-set");
  for (let k = 0; k < 12; k++) await act.getByRole("button", { name: /^More/ }).first().click();
  await act.getByRole("button", { name: /Done set/ }).click();
  await page.locator(".rest-bar button[aria-label='Hide rest timer']").click().catch(() => undefined);
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  const anyway = page.getByRole("button", { name: "Finish anyway" });
  if (await anyway.isVisible().catch(() => false)) await anyway.click();
}

test("an unscreened push-up test day opens the foundation check instead", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, items, exercises: ex(null) });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  // A test day itself is gated on Today (#108): Start opens the foundation check.
  await page.getByRole("button", { name: "Start workout" }).click();
  await expect(page.locator("#sf-h")).toHaveText("Where does it hurt?");
});

test("an unscreened plain push day with no max holds the test: practice only", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, items: { p: { ...items.p, title: "Push" } }, exercises: ex(null) });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Start workout" }).click();
  await expect(page.getByText("Do the foundation check first", { exact: false }).first()).toBeVisible();
  await doTheTest(page);
  await expect(page.getByText("Do the foundation check first", { exact: false }).first()).toBeVisible();
  await expect(page.getByText(/Working sets: 4 ×/)).toHaveCount(0);
});

test("a screened max test with Rested unticked saves marked not counted", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, items, exercises: ex(null), logs: screened });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Start workout" }).click();
  const conds = page.getByRole("group", { name: "Before this max test" });
  await conds.getByLabel("Same warm-up as last test").check();
  await doTheTest(page);
  // With no max on record it's practice (page review, Dec 19).
  await expect(page.getByText("Practice max 12, not counted.", { exact: false }).first()).toBeVisible();
});

test("a screened first max with nothing ticked is practice: no New max, marked, and Progress leaves it out", async ({ page }) => {
  // Page review (Dec 19), Workout finish fix 1: make "Not counted" true.
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, items, exercises: ex(null), logs: screened });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Start workout" }).click();
  await doTheTest(page);
  await expect(page.getByText("Practice max 12, not counted. Starting sets 4 × 6 until a rested retest", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("New max", { exact: false })).toHaveCount(0);
  const saved = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("garage-log:v2:logs")!)) as { kind: string; sessionKind?: string; notCounted?: boolean }[]);
  expect(saved.find((l) => l.kind === "strength" && l.sessionKind === "test")?.notCounted).toBe(true);
});
