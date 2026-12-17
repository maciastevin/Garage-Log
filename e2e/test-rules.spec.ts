import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 17), Progress fix 1: a result counts only when rested and warmed up the same.
const logs = {
  b1: { id: "b1", date: "2026-11-09", kind: "benchmark", createdAt: "2026-11-09T08:00:00Z", source: "app", benchmarkId: "t-lsit", value: 14, test: { conditions: ["rested", "warmup", "clean"] } },
  b2: { id: "b2", date: "2026-12-08", kind: "benchmark", createdAt: "2026-12-08T08:00:00Z", source: "app", benchmarkId: "t-lsit", value: 9, test: { conditions: [] } },
};

test("an L-sit logged without the conditions keeps 14 s as the headline, with a retest note", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, logs }, "2026-12-17T09:00:00-06:00");
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.locator(".tabbar").getByRole("button", { name: "Progress" }).click();
  const row = page.getByRole("list", { name: "Ten qualities" }).locator(".td-row", { has: page.locator(".tag", { hasText: "gymnastics" }) });
  await expect(row.locator(".td-val")).toHaveText("14 s");
  await expect(row.locator(".td-note")).toHaveText("Not counted: rested and same warm-up weren't ticked. Retest on a better day.");
  await row.click();
  const detail = page.getByRole("dialog", { name: "L-sit hold" });
  await expect(detail.locator(".td-history")).toContainText("9 · not counted");
});
