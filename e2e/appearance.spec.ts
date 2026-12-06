import { expect, test } from "@playwright/test";
import { hack, legDay, seed, settings } from "./seed";

test("Appearance: pick a look, it applies at once and survives a reload", async ({ page }) => {
  await seed(page, { settings, items: legDay, exercises: hack });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "garage");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.locator(".settings-group-title", { hasText: "Appearance" }).click();
  await page.getByRole("button", { name: "Daylight" }).click();
  await expect(page.getByRole("button", { name: "Daylight" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "daylight");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#F3F4F1");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "daylight");
});
