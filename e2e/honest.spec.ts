import { expect, test } from "@playwright/test";
import { hack, legDay, seed, settings } from "./seed";

test.beforeEach(({ page }) => page.setDefaultTimeout(5000));

test("Finishing with no lifts says so", async ({ page }) => {
  await seed(page, { settings, items: legDay, exercises: hack });
  await page.goto("/");
  await page.getByRole("button", { name: "Start workout" }).click();
  await page.getByRole("button", { name: "Mark all done" }).first().click();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("button", { name: "Finish anyway" }).click();
  await expect(page.getByText("No lifts logged. Session marked done.")).toBeVisible();
});

test("The rest timer survives closing and resuming the workout", async ({ page }) => {
  await seed(page, { settings, items: legDay, exercises: hack });
  await page.goto("/");
  await page.getByRole("button", { name: "Start workout" }).click();
  await page.getByRole("button", { name: "Mark all done" }).first().click();
  await page.getByRole("button", { name: "Done set" }).first().click();
  await expect(page.getByRole("button", { name: "30 seconds more" })).toBeVisible();
  await page.getByRole("button", { name: "Close (keeps your progress)" }).click();
  await page.getByRole("button", { name: /Resume workout/ }).click();
  await expect(page.getByRole("button", { name: "30 seconds more" })).toBeVisible();
});
