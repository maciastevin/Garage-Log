import { expect, test } from "@playwright/test";
import { hack, legDay, seed, settings } from "./seed";

test.beforeEach(({ page }) => page.setDefaultTimeout(5000));

test("Skipping a routine on one day skips only that day", async ({ page }) => {
  const items = {
    m: { id: "m", kind: "session", area: "Morning", title: "Morning 15", start: "2026-11-30", end: "2026-12-27", status: "todo", owner: "me", detail: "", results: "", minutes: 15 },
  };
  await seed(page, { settings, items });
  await page.goto("/");
  await page.getByRole("button", { name: "Plan", exact: true }).click();
  // A routine is one row with a day strip, not seven copies.
  await expect(page.locator(".routine")).toHaveCount(1);
  await page.getByRole("button", { name: /^Mon Dec 7: to do/ }).click();
  await expect(page.getByText(/This routine runs Nov 30 – Dec 27/)).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Move", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Skip Dec 7 only" }).click();
  await expect(page.getByRole("button", { name: /^Mon Dec 7: skipped/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /: skipped/ })).toHaveCount(1);
});

test("Garage/Gym can't be switched while a workout is open", async ({ page }) => {
  const items = { legs: { ...legDay.legs, exercises: ["hack"] } };
  const exercises = {
    hack: { ...hack.hack, variants: { garage: "gss" } },
    gss: { id: "gss", name: "Split squat (garage)", movement: "legs", state: { method: "bodyweight", needsRetest: false, testedMax: null, repsPerSet: null, variation: "split squats" } },
  };
  await seed(page, { settings, items, exercises });
  await page.goto("/");
  await page.getByRole("button", { name: "Start workout" }).click();
  await page.getByRole("button", { name: "Close (keeps your progress)" }).click();
  await expect(page.getByRole("button", { name: "Garage" })).toBeDisabled();
  await expect(page.getByText("Finish or discard the workout to switch.")).toBeVisible();
});
