import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

test.beforeEach(({ page }) => page.setDefaultTimeout(5000));

test("Escape closes a dialog and focus goes back to the button that opened it", async ({ page }) => {
  await seed(page, { settings, items: {} });
  await page.goto("/");
  const opener = page.getByRole("button", { name: "Settings", exact: true });
  await opener.click();
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Settings" })).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("The phone's Back closes the open sheet, not the app", async ({ page }) => {
  await seed(page, { settings, items: {} });
  await page.goto("/");
  await page.locator(".menu-btn").click();
  await page.locator(".menu-item", { hasText: "Learn" }).click();
  await expect(page.getByRole("dialog", { name: "Learn" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog", { name: "Learn" })).toHaveCount(0);
  await expect(page.locator(".menu-btn")).toBeVisible();
});

test("Tab stays inside an open dialog", async ({ page }) => {
  await seed(page, { settings, items: {} });
  await page.goto("/");
  await page.getByRole("button", { name: "Note for Claude" }).click();
  const dialog = page.getByRole("dialog", { name: "Note for Claude" });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  }
});
