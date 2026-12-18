import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 18), Start fix 1: evaluate first is the real way in.
test("a new user sees one Start true within 844 px, as step 1 of Get started, and no copy promises a cap", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  const start = page.getByRole("button", { name: "Start true" });
  await expect(start).toHaveCount(1);
  const box = (await start.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(844);
  await expect(page.locator(".gs-step").first()).toContainText("Check your foundation");
  await expect(page.getByText("Week 1 is your foundation check", { exact: false })).toBeVisible();

  await start.click();
  await expect(page.getByText(/keep easy sessions|nothing heavy, until/)).toHaveCount(0);
  await expect(page.getByText("Until the screen is saved, workouts run as planned", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Start the foundation screen" }).click();
  await expect(page.locator("#sf-h")).toHaveText("Where does it hurt?");
});
