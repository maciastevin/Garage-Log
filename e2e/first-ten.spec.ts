import { expect, test } from "@playwright/test";
import { hack, legDay, seed, settings } from "./seed";

test.beforeEach(({ page }) => page.setDefaultTimeout(5000));

const plan = (start: string) => ({
  pull: { id: "pull", kind: "session", title: "Pull · test day", area: "Strength", start, end: start, status: "todo", owner: "me", detail: "", results: "", exercises: ["pullups"] },
  race: { id: "race", kind: "milestone", title: "Austin Spartan Super", area: "Race", start: "2027-05-15", end: "2027-05-15", status: "todo", owner: "me", detail: "", results: "" },
});

test("Plan opens on the week the plan starts, and says when", async ({ page }) => {
  // Thursday install: the plan starts next Monday.
  await seed(page, { settings, items: plan("2026-12-14") }, "2026-12-10T09:00:00-06:00");
  await page.goto("/");
  await page.locator(".tabbar").getByRole("button", { name: "Plan", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Week of Dec 14" })).toBeVisible();
  await expect(page.getByText("Pull · test day")).toBeVisible();
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(page.getByText("Your plan starts Mon Dec 14.")).toBeVisible();
  await page.getByRole("button", { name: "Go to that week" }).click();
  await expect(page.getByRole("heading", { name: "Week of Dec 14" })).toBeVisible();
});

test("Season names the next race", async ({ page }) => {
  await seed(page, { settings, items: plan("2026-12-07") });
  await page.goto("/");
  await page.locator(".tabbar").getByRole("button", { name: "Plan", exact: true }).click();
  await page.getByRole("button", { name: "Season" }).click();
  await expect(page.getByRole("heading", { name: "Austin Spartan Super" }).first()).toBeVisible();
  await expect(page.locator(".season-days")).toHaveText("159");
});

test("Terms are explained where they first appear", async ({ page }) => {
  await seed(page, { settings, items: plan("2026-12-07") });
  await page.goto("/");
  await page.getByRole("button", { name: "What's a test day?" }).click();
  await expect(page.getByText(/Week 1 sets your starting numbers/)).toBeVisible();
  await page.getByRole("button", { name: "What's readiness?" }).click();
  await expect(page.getByText(/It never adds work/)).toBeVisible();
});

test("The workout explains its method once", async ({ page }) => {
  await seed(page, { settings, items: legDay, exercises: hack });
  await page.goto("/");
  await page.getByRole("button", { name: "Start workout" }).click();
  await page.getByRole("button", { name: "What's the 2-Set Method?" }).click();
  await expect(page.getByText(/one heavy set to failure/)).toBeVisible();
});

test("One way into Settings; the menu opens the posture check", async ({ page }) => {
  await seed(page, { settings });
  await page.goto("/");
  await page.locator(".menu-btn").click();
  await expect(page.locator(".menu-item")).toHaveText([/Learn/, /Body/, /Posture check/]);
  await page.locator(".menu-item", { hasText: "Posture check" }).click();
  await expect(page.getByRole("dialog", { name: "Posture check" })).toBeVisible();
  // Closing it goes back to the screen you were on, not into Body.
  await page.getByRole("dialog", { name: "Posture check" }).getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
});

test("Get started says what the app is for", async ({ page }) => {
  await seed(page, { settings: { app: { id: "app", weightUnit: "lb", distanceUnit: "mi", cycleStart: "2027-05-16", restSound: false } } });
  await page.goto("/");
  await expect(page.getByText(/Garage Log plans your strength and running week/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Work out my targets" })).toBeVisible();
});
