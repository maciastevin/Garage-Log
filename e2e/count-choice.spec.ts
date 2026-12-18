import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 18), Progress fix 1: ask before a result goes uncounted.
const logs = {
  p1: { id: "p1", date: "2026-11-06", kind: "benchmark", benchmarkId: "t-pullups-max", title: "Strict pull-ups", value: 12, createdAt: "2026-11-06T13:00:00Z", source: "app", test: { conditions: ["rested", "warmup"] } },
};

async function openPullups(page: import("@playwright/test").Page) {
  await seed(page, { settings, logs }, "2026-12-18T09:00:00-06:00");
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.locator(".tabbar").getByRole("button", { name: "Progress" }).click();
  const list = page.getByRole("list", { name: "Ten qualities" });
  await list.getByRole("button", { name: /pull-ups/ }).click();
  await page.getByRole("button", { name: "Open test day" }).click();
  await page.getByRole("group", { name: "Test day" }).getByRole("button", { name: "Day 2" }).click();
  await page.getByRole("button", { name: /Strict pull-ups/ }).click();
  return list;
}

test("a counted pull-up result saves in 3 taps from the test screen", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  const list = await openPullups(page);
  await page.getByRole("button", { name: "More" }).click(); // 1: 12 → 13
  await page.getByRole("button", { name: "Save result" }).click(); // 2
  await page.getByRole("group", { name: "Count this result?" }).getByRole("button", { name: "Yes, rested and warmed up" }).click(); // 3
  await expect(page.getByRole("button", { name: /Strict pull-ups/ })).toContainText("Saved today");
  await page.getByRole("button", { name: "Close" }).click();
  await expect(list.getByText("13 pull-ups")).toBeVisible();
});

test("saving with nothing ticked asks first, and only 'Log it, don't count' stores it uncounted", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  const list = await openPullups(page);
  await page.getByRole("textbox", { name: "Strict pull-ups" }).fill("15");
  await page.getByRole("button", { name: "Save result" }).click();
  const ask = page.getByRole("group", { name: "Count this result?" });
  await expect(ask).toBeVisible();
  await expect(page.locator("#te-h")).toHaveText("Strict pull-ups"); // still on the test, nothing saved yet
  await ask.getByRole("button", { name: "Log it, don't count" }).click();
  await expect(page.getByRole("button", { name: /Strict pull-ups/ })).toContainText("Saved today");
  await page.getByRole("button", { name: "Close" }).click();
  await expect(list.getByText("12 pull-ups")).toBeVisible();
});
