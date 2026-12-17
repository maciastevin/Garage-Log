import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review, Dec 17, Settings fix 1: one body fat goal, in your units, that moves.
const kg = { app: { ...settings.app, weightUnit: "kg", targets: { ...settings.app.targets, bodyFatPct: 15 } } };
const goals = {
  bf: { id: "bf", title: "12% body fat", measure: "bodyfat", target: 12, date: "2027-05-15", status: "active", createdAt: "2026-12-01T12:00:00Z" },
  w: { id: "w", title: "Weigh 80 kg", measure: "weight", target: 176.4, status: "active", createdAt: "2026-12-01T12:00:00Z" },
};
const logs = {
  a: { id: "a", date: "2026-12-02", kind: "weigh-in", weightLb: 190, bodyFatPct: 16 },
  b: { id: "b", date: "2026-12-16", kind: "weigh-in", weightLb: 184.5, bodyFatPct: 15 },
};

test("Settings: the dated 12% goal shows on Aesthetic, in Food and body and on Fuel; weight reads in kg and moves", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings: kg, goals, logs }, "2026-12-17T09:00:00");
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Settings" }).click();

  const goalsGroup = page.locator(".settings-group").nth(1);
  await goalsGroup.locator(".settings-group-title").click();
  await expect(goalsGroup.locator(".fd-goals li", { hasText: "Aesthetic" })).toContainText("12% body fat");
  const w = goalsGroup.locator(".goal-row", { hasText: "Weigh 80 kg" });
  await expect(w.locator(".goal-line")).toHaveText("83.7 kg now · goal 80 kg");
  expect(Number(await w.getByRole("progressbar").getAttribute("aria-valuenow"))).toBeGreaterThan(0);
  expect(Number(await goalsGroup.locator(".goal-row", { hasText: "12% body fat" }).getByRole("progressbar").getAttribute("aria-valuenow"))).toBeGreaterThan(0);

  const food = page.locator(".settings-group", { hasText: "Food and body" });
  await food.locator(".settings-group-title").click();
  await expect(food.locator(".bf-from-goal")).toHaveText("12% by May 15 · set in Goals and races");

  await page.keyboard.press("Escape");
  await page.locator(".tabbar").getByRole("button", { name: "Fuel" }).click();
  await page.getByText("Why these numbers").click();
  await expect(page.getByText(/toward 12% body fat by May 15/)).toBeVisible();
});
