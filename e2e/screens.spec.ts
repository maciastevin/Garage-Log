import { expect, test } from "@playwright/test";
import { hack, legDay, seed, settings } from "./seed";

test("Today shows the session and the readiness check", async ({ page }) => {
  await seed(page, { settings, items: legDay, exercises: hack });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Legs (gym)" })).toBeVisible();
  await page.getByRole("button", { name: "Rate readiness" }).click();
  await expect(page.getByText("How are you today?")).toBeVisible();
  await page.getByRole("button", { name: "8+ h" }).click();
  await page.getByRole("button", { name: "Good" }).click();
  await page.getByRole("button", { name: "Save readiness" }).click();
  await expect(page.getByText(/Good to go/)).toBeVisible();
});

test("Start workout: Done all, plates per side, finish saves the lift", async ({ page }) => {
  await seed(page, { settings, items: legDay, exercises: hack });
  await page.goto("/");
  await page.getByRole("button", { name: "Start workout" }).click();
  await page.getByRole("button", { name: "Mark all done" }).first().click();
  await expect(page.locator(".plate-line")).toContainText("Per side");
  const act = page.locator(".active-set");
  for (let k = 0; k < 6 && (await act.count()); k++) {
    await act.getByRole("button", { name: /Done set/ }).click();
    await page.locator(".rest-bar button[aria-label='Hide rest timer']").click().catch(() => undefined);
  }
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  const anyway = page.getByRole("button", { name: "Finish anyway" });
  if (await anyway.isVisible().catch(() => false)) await anyway.click();
  // The summary stays up after the session turns done (it used to vanish with the session card).
  await expect(page.getByText("Workout done", { exact: false })).toBeVisible();
  await expect(page.getByRole("group", { name: /How hard was the whole session/ })).toBeVisible();
});

test("Fuel offers the same meal as yesterday", async ({ page }) => {
  const logs = { m1: { id: "m1", date: "2026-12-06", kind: "meal", title: "Oats and whey", kcal: 520, proteinG: 45, time: "07:30", createdAt: "2026-12-06T13:30:00Z", source: "app" } };
  await seed(page, { settings, logs });
  await page.goto("/");
  await page.getByRole("button", { name: "Fuel" }).click();
  await page.getByRole("button", { name: /Same as yesterday/ }).click();
  await expect(page.locator(".meals")).toContainText("Oats and whey");
});

test("Log, Progress and Learn open", async ({ page }) => {
  await seed(page, { settings });
  await page.goto("/");
  await page.getByRole("button", { name: "Log" }).click();
  await expect(page.locator("main")).toBeVisible();
  await page.getByRole("button", { name: "Progress" }).click();
  await expect(page.getByRole("heading", { name: "Progress" })).toBeVisible();
  await page.locator(".menu-btn").click();
  await page.locator(".menu-item").first().click();
  await expect(page.getByRole("heading", { name: "Learn" })).toBeVisible();
  await expect(page.getByText("Suggest a topic")).toBeVisible();
});

test("Settings shows the version and a clean data check", async ({ page }) => {
  await seed(page, { settings });
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByText(/^Version /)).toBeVisible();
  // Settings is grouped and closed by default; the data check lives under Connections and backup.
  await expect(page.getByText(/All clear/)).toBeHidden();
  await page.locator(".settings-group-title", { hasText: "Connections and backup" }).click();
  await expect(page.getByText(/All clear/)).toBeVisible();
});

test("First-time user: Get started creates a 4-week plan", async ({ page }) => {
  await seed(page, { settings: { app: { id: "app", weightUnit: "lb", distanceUnit: "mi", cycleStart: "2027-05-16", restSound: false } } });
  await page.goto("/");
  await expect(page.getByText("Set up Garage Log")).toBeVisible();
  await page.getByRole("button", { name: "3 days strength" }).click();
  await page.getByRole("button", { name: "Create my plan" }).click();
  // Evaluate first (page review, Dec 17): week 1 opens on the foundation screen, not a test day.
  await expect(page.getByRole("heading", { name: "Foundation screen" })).toBeVisible();
  await page.getByRole("button", { name: "Plan", exact: true }).last().click();
  await expect(page.getByText("Foundation screen").first()).toBeVisible();
  await expect(page.getByText("Legs · test day")).toHaveCount(0);
});

test("Garmin steps and calories show on Today and Fuel", async ({ page }) => {
  const day = (date: string, x: object) => ({ id: date, date, ...x });
  await seed(page, {
    settings,
    items: legDay,
    exercises: hack,
    recovery: {
      "2026-12-07": day("2026-12-07", { sleepH: 7, steps: 8412, stepGoal: 7500, activeKcal: 642, totalKcal: 2810 }),
      "2026-12-06": day("2026-12-06", { steps: 10000, activeKcal: 700, totalKcal: 2900 }),
    },
  });
  await page.goto("/");
  const ring = page.getByLabel("Steps: 8,412 of 7,500"); // Today's steps ring; active kcal shows on Fuel below
  await expect(ring).toBeVisible();
  await expect(ring).toContainText("8,412");
  await page.getByRole("button", { name: /^Fuel/ }).first().click();
  await expect(page.getByText("Garmin: burned 2,810 kcal so far (642 active)")).toBeVisible();
});

test("New user: Progress shows only cards with something in them for the first week", async ({ page }) => {
  await seed(page, { settings, logs: { w1: { id: "w1", date: "2026-12-07", kind: "weigh-in", title: "Weigh-in", weightLb: 205 } } });
  await page.goto("/");
  await page.getByRole("button", { name: "Progress", exact: true }).last().click();
  await expect(page.getByText(/6 days to go/)).toBeVisible();
  await expect(page.getByText("Body fat · 7-day avg")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Running" })).toHaveCount(0);
  await expect(page.getByText("Training load", { exact: true })).toHaveCount(0);
});
