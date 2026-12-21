import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 19), Plan fix 1: the starter's weeks match the ladder, and the empty Plan makes it.
test("empty Plan makes the starter; its block card reads Break, Break, Evaluate, baselines, Correct/Build, Test week · lighter", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings }, "2026-12-19T09:00:00-06:00");
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.locator(".tabbar").getByRole("button", { name: "Plan" }).click();
  await expect(page.getByText("Make my plan builds a starter", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Make my plan" }).click();
  const rows = page.locator(".block-weeks li .block-job");
  await expect(rows).toHaveText([
    "Break · easy movement", "Break · easy movement", "Evaluate · screen", "Evaluate · baselines", "Correct / Build · the screen decides", "Test week · lighter",
  ]);
});
