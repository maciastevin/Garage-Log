import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

test("Carb and fat goals: set in Settings, Fuel shows a bar for each", async ({ page }) => {
  const logs = { m1: { id: "m1", date: "2026-12-07", kind: "meal", title: "Rice bowl", kcal: 700, proteinG: 50, carbsG: 80, fatG: 20, time: "12:10", createdAt: "2026-12-07T18:10:00Z" } };
  await seed(page, { settings: { app: { ...settings.app, targets: { kcal: 1800, proteinG: 120 } } }, logs });
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.locator(".settings-group-title", { hasText: "Food and body" }).click();
  await page.getByLabel("Carbs (g) / day").fill("170");
  await page.getByLabel("Fat (g) / day").fill("60");
  await page.getByLabel("Fat (g) / day").blur();
  await expect(page.getByText(/^Protein, carbs and fat add up/)).toHaveCount(0); // 1,700 kcal fits under 1,800
  await page.getByLabel("Fat (g) / day").fill("120");
  await page.getByLabel("Fat (g) / day").blur();
  await expect(page.getByText("Protein, carbs and fat add up to 2,240 kcal, more than your 1,800 kcal goal.")).toBeVisible();
  await page.getByLabel("Fat (g) / day").fill("60");
  await page.getByLabel("Fat (g) / day").blur();
  await page.keyboard.press("Escape");
  await page.locator(".tabbar").getByRole("button", { name: "Fuel" }).click();
  await expect(page.getByRole("progressbar", { name: "Carbs" })).toHaveAttribute("aria-valuemax", "170");
  await expect(page.getByRole("progressbar", { name: "Fat" })).toHaveAttribute("aria-valuemax", "60");
  await expect(page.locator(".fuel-macros")).toContainText("80 / 170 g");
});
