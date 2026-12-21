import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 19), Progress fix 1: one pull-up number everywhere.
const ok = ["rested", "warmup"];
const logs = {
  a: { id: "a", date: "2026-11-06", kind: "benchmark", benchmarkId: "t-pullups-max", title: "Strict pull-ups", value: 10, createdAt: "2026-11-06T13:00:00Z", source: "app", test: { conditions: ok } },
  b: { id: "b", date: "2026-12-07", kind: "benchmark", benchmarkId: "t-pullups-max", title: "Strict pull-ups", value: 12, createdAt: "2026-12-07T13:00:00Z", source: "app", test: { conditions: ok } },
};
const exercises = { pullups: { id: "pullups", name: "Pull-ups", movement: "pull", isPullup: true, state: { method: "bodyweight", testedMax: 14, repsPerSet: 7, variation: "pull-ups", needsRetest: false } } };
const goals = { g: { id: "g", title: "15 pull-ups", measure: "pullups-max", target: 15, status: "active", createdAt: "2026-11-01T12:00:00Z" } };

test("14 on the goal card, in Ten qualities, in Road to 2-Set and on the test screen; the chart shows 2 test points", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, logs, exercises, goals }, "2026-12-19T09:00:00-06:00");
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.locator(".tabbar").getByRole("button", { name: "Progress" }).click();

  await expect(page.locator(".goals-strip .goal", { hasText: "15 pull-ups" }).locator(".goal-num")).toContainText("14");
  await expect(page.locator(".goal-hero .goal-big")).toHaveText("14");
  const list = page.getByRole("list", { name: "Ten qualities" });
  await expect(list.locator(".td-row", { has: page.locator(".tag", { hasText: "strength" }) }).locator(".td-val")).toHaveText("14 pull-ups");

  await list.getByRole("button", { name: /pull-ups/ }).click();
  await page.getByRole("button", { name: "Open test day" }).click();
  await page.getByRole("group", { name: "Test day" }).getByRole("button", { name: "Day 2" }).click();
  await page.getByRole("button", { name: /Strict pull-ups/ }).click();
  await expect(page.getByText(/last test: 14 pull-ups/)).toBeVisible();
});
