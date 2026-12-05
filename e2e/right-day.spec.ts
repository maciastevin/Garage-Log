import { expect, test } from "@playwright/test";
import { hack, legDay, seed, settings } from "./seed";

test.beforeEach(({ page }) => page.setDefaultTimeout(5000));

test("A future session can't be started or marked done, only moved to today", async ({ page }) => {
  await seed(page, { settings, items: legDay, exercises: hack }, "2026-12-04T09:00:00-06:00");
  await page.goto("/");
  await page.getByRole("button", { name: "Next week" }).click();
  await page.getByRole("tab", { name: /Mon Dec 7/ }).click();
  await expect(page.getByRole("button", { name: "Start workout" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Mark done" })).toHaveCount(0);
  await page.getByRole("button", { name: "Move to today" }).click();
  await expect(page.getByRole("button", { name: "Start workout" })).toBeVisible();
});

test("A past session logs only after a confirm naming the day", async ({ page }) => {
  await seed(page, { settings, items: legDay, exercises: hack }, "2026-12-09T09:00:00-06:00");
  await page.goto("/");
  await page.getByRole("tab", { name: /Mon Dec 7/ }).click();
  await expect(page.getByRole("button", { name: "Start workout" })).toHaveCount(0);
  await page.getByRole("button", { name: "Log it for Mon Dec 7" }).click();
  await expect(page.getByText(/saved on that day and sets your next weights/)).toBeVisible();
  await page.getByRole("alertdialog").getByRole("button", { name: "Log it for Mon Dec 7" }).click();
  await expect(page.getByRole("button", { name: "Finish", exact: true })).toBeVisible();
});

test("An unplanned lift today opens the workout screen", async ({ page }) => {
  await seed(page, { settings, items: legDay, exercises: hack }, "2026-12-08T09:00:00-06:00");
  await page.goto("/");
  await page.getByRole("button", { name: "Strength", exact: true }).click();
  await page.getByRole("button", { name: "Hack squat" }).click();
  await page.getByRole("button", { name: "Start workout" }).click();
  await expect(page.getByText("Extra strength")).toBeVisible();
  await expect(page.getByRole("button", { name: "Finish", exact: true })).toBeVisible();
});

test("Logging a max test without reps doesn't save", async ({ page }) => {
  const pull = { pull: { id: "pull", name: "Pull-up", movement: "pull", state: { method: "bodyweight", needsRetest: false, testedMax: null, repsPerSet: null, variation: "full pull-ups" } } };
  await seed(page, { settings, items: {}, exercises: pull });
  await page.goto("/");
  await page.getByRole("button", { name: "Log", exact: true }).click();
  await page.getByRole("button", { name: "Add an entry" }).click();
  await page.getByRole("button", { name: "Lift", exact: true }).click();
  await page.getByRole("button", { name: "Log max test" }).click();
  await page.getByLabel("Max reps").fill("0");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/Enter the reps you got/)).toBeVisible();
});
