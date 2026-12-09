import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

test("Lighter sessions: start for today from Today, end it in Settings", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await seed(page, { settings });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Take it easy today" }).click();
  const sheet = page.getByRole("group", { name: "Lighter sessions" });
  await expect(sheet.getByRole("button", { name: "Today", pressed: true })).toBeVisible();
  await sheet.getByRole("button", { name: "Labs or doctor" }).click();
  await sheet.getByRole("button", { name: "Start lighter sessions" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Lighter sessions today · labs or doctor" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Take it easy today" })).toHaveCount(0);

  await page.getByRole("button", { name: "Settings" }).click();
  await page.locator(".settings-group-title", { hasText: "Training" }).click();
  await expect(page.getByText("Lighter sessions today · labs or doctor").last()).toBeVisible();
  await page.getByRole("button", { name: "End now" }).last().click();
  await expect(page.getByRole("button", { name: "Start lighter sessions" })).toBeVisible();
});
