import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

test.beforeEach(({ page }) => page.setDefaultTimeout(5000));

const kgSettings = { app: { ...settings.app, weightUnit: "kg", distanceUnit: "km" } };
const logs = {
  w1: { id: "w1", date: "2026-12-06", kind: "weigh-in", createdAt: "2026-12-06T13:00:00Z", source: "app", weightLb: 182.37 },
  r1: { id: "r1", date: "2026-12-05", kind: "run", createdAt: "2026-12-05T13:00:00Z", source: "app", title: "Run", distanceMi: 3.106856, durationMin: 30 },
};

test("Log edit shows a kg user kg and km, and an untouched save keeps the stored numbers", async ({ page }) => {
  await seed(page, { settings: kgSettings, items: {}, logs });
  await page.goto("/");
  await page.getByRole("button", { name: "Log", exact: true }).click();
  await page.getByRole("button", { name: "Edit" }).first().click();
  await expect(page.getByLabel("Distance (km)")).toHaveValue("5");
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: /Weigh-in/ }).first().click();
  await page.getByRole("button", { name: "Edit" }).first().click();
  await expect(page.getByLabel("Weight (kg)")).toHaveValue("82.7");
  await page.getByLabel("Weight (kg)").fill("820");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/That weight looks off/)).toBeVisible();
  await page.getByLabel("Weight (kg)").fill("82");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/82 kg/).first()).toBeVisible();
});

test("Quick add refuses 99,999 kcal and doesn't save to my foods by default", async ({ page }) => {
  await seed(page, { settings, items: {}, logs: {} });
  await page.goto("/");
  await page.getByRole("button", { name: "Fuel", exact: true }).click();
  await page.getByRole("button", { name: "Quick add" }).click();
  await page.getByLabel("What you ate").fill("Typo");
  await page.locator("form.card").getByLabel("Calories").fill("99999");
  await page.getByRole("button", { name: "Save meal" }).click();
  await expect(page.getByText(/over 5,000 kcal/)).toBeVisible();
  await expect(page.getByLabel(/Save to my foods/)).not.toBeChecked();
  await page.locator("form.card").getByLabel("Calories").fill("3200");
  await page.getByRole("button", { name: "Save meal" }).click();
  await expect(page.getByText(/big meal/)).toBeVisible();
  await page.getByRole("button", { name: "Save anyway" }).click();
  await expect(page.getByText("Typo").first()).toBeVisible();
});
