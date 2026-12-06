import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

test("Amount: eat half a logged meal and Fuel halves it", async ({ page }) => {
  const logs = { m1: { id: "m1", date: "2026-12-07", kind: "meal", title: "Lasagna", kcal: 840, proteinG: 42, carbsG: 70, fatG: 41, time: "18:30", createdAt: "2026-12-08T00:30:00Z" } };
  await seed(page, { settings: { app: { ...settings.app, targets: { kcal: 1800, proteinG: 120 } } }, logs });
  await page.goto("/");
  await page.locator(".tabbar").getByRole("button", { name: "Fuel" }).click();
  await page.getByRole("button", { name: "Change how much of Lasagna you ate" }).click();
  await page.getByRole("button", { name: "½ serving", exact: true }).click();
  await expect(page.locator(".meal", { hasText: "Lasagna" })).toContainText("420 kcal · 21 g protein · ½ serving");
  await expect(page.locator(".fuel-num")).toHaveText("1,380");
  // Changing it again scales from the full serving, not the half.
  await page.getByRole("button", { name: "Change how much of Lasagna you ate" }).click();
  await page.getByRole("button", { name: "1½ servings" }).click();
  await expect(page.locator(".meal", { hasText: "Lasagna" })).toContainText("1,260 kcal · 63 g protein · 1½ servings");
});
