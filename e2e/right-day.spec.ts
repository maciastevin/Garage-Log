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

test("Strength leads a day with a run: Pull is the hero with Start workout on the first screen", async ({ page }) => {
  // Page review (Dec 17), Today fix 1.
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  const day = { start: "2026-12-07", end: "2026-12-07", status: "todo", owner: "me", detail: "", results: "" };
  await seed(page, {
    settings,
    items: {
      run: { id: "run", kind: "session", area: "Run", title: "Easy run 30 min", ...day },
      pull: { id: "pull", kind: "session", area: "Strength", title: "Pull", exercises: ["hack"], ...day },
    },
    exercises: hack,
  });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  const firstHeading = page.locator("main h2, main h3").filter({ hasText: /^(Pull|Easy run 30 min)$/ }).first();
  await expect(firstHeading).toHaveText("Pull");
  const start = page.getByRole("button", { name: "Start workout" }).first();
  await expect(start).toHaveClass(/primary/);
  const box = await start.boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(844);
});
