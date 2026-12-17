import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 17), Log fix 1: Log runs each test row through the same testing rules as Progress.
const logs = {
  p1: { id: "p1", date: "2026-11-06", kind: "benchmark", createdAt: "2026-11-06T08:00:00Z", source: "app", benchmarkId: "t-pullups-max", title: "Strict pull-ups", value: 10, test: { conditions: ["rested", "warmup"] } },
  p2: { id: "p2", date: "2026-12-04", kind: "benchmark", createdAt: "2026-12-04T08:00:00Z", source: "app", benchmarkId: "t-pullups-max", title: "Strict pull-ups", value: 12, test: { conditions: [] } },
};

test("Log and Progress agree: Dec 4's 12 isn't counted, Nov 6's 10 is the first test and still the headline", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, logs }, "2026-12-17T09:00:00-06:00");
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });

  await page.locator(".tabbar").getByRole("button", { name: "Log" }).click();
  const dec4 = page.locator(".entry-card", { has: page.locator(".entry-title", { hasText: "Strict pull-ups" }) }).filter({ hasText: "12 pull-ups" });
  await expect(dec4).toContainText("12 pull-ups · not counted: rested and same warm-up weren't ticked");
  const nov6 = page.locator(".entry-card").filter({ hasText: "10 pull-ups" });
  await expect(nov6).toContainText("10 pull-ups · first test");

  await page.locator(".tabbar").getByRole("button", { name: "Progress" }).click();
  const row = page.getByRole("list", { name: "Ten qualities" }).locator(".td-row", { has: page.locator(".tag", { hasText: "strength" }) });
  await expect(row.locator(".td-val")).toHaveText("10 pull-ups");
  await expect(row.locator(".td-note")).toHaveText("Not counted: rested and same warm-up weren't ticked.");
});
