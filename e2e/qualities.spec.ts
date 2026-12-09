import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Dec 9, 2026: agility, muscle size (hypertrophy) and anaerobic joined the seven qualities.
test("Progress shows all ten qualities, including the three new ones", async ({ page }) => {
  const logs = { w1: { id: "w1", date: "2026-11-20", kind: "weighin", weightLb: 190, createdAt: "2026-11-20T13:00:00Z", source: "app" } };
  await seed(page, { settings, logs });
  await page.goto("/");
  await page.getByRole("button", { name: "Progress" }).click();
  const strip = page.getByRole("list", { name: "Ten qualities" });
  await expect(strip.getByRole("listitem")).toHaveCount(10);
  for (const name of ["muscle size", "agility", "anaerobic"]) await expect(strip.locator(".tag", { hasText: name })).toBeVisible();
  await strip.getByRole("listitem").first().click();
  await expect(page.getByRole("heading", { name: "Ten qualities" })).toBeVisible();
  await expect(page.getByText("5-10-5 shuttle · tested from Block 2")).toBeVisible();
  await page.screenshot({ path: "/tmp/qualities.png", fullPage: true });
});
