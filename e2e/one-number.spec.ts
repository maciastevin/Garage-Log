import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

test.beforeEach(({ page }) => page.setDefaultTimeout(5000));

test("Log shows test results and an old weigh-in isn't called a 7-day average", async ({ page }) => {
  const logs = {
    b1: { id: "b1", date: "2026-12-05", kind: "benchmark", createdAt: "2026-12-05T13:00:00Z", source: "app", benchmarkId: "dead-hang", value: 62, title: "Dead hang" },
    w1: { id: "w1", date: "2026-10-10", kind: "weigh-in", createdAt: "2026-10-10T13:00:00Z", source: "app", weightLb: 183 },
  };
  await seed(page, { settings, items: {}, logs });
  await page.goto("/");
  await page.getByRole("button", { name: "Log", exact: true }).click();
  await page.getByRole("button", { name: "Tests" }).click();
  await expect(page.getByText("1:02")).toBeVisible();
  await page.getByRole("button", { name: "Fuel", exact: true }).click();
  await expect(page.getByText("weight · last Oct 10")).toBeVisible();
});
