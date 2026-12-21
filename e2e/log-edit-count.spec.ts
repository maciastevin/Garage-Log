import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 19), Log fix 1: Edit follows the count rule, test rows say what was ticked, readiness reads out.
const logs = {
  p1: { id: "p1", date: "2026-11-06", kind: "benchmark", createdAt: "2026-11-06T08:00:00Z", source: "app", benchmarkId: "t-pullups-max", title: "Strict pull-ups", value: 10, test: { conditions: ["rested", "warmup"] } },
  r1: { id: "r1", date: "2026-12-19", kind: "readiness", createdAt: "2026-12-19T07:00:00Z", source: "app", title: "Readiness: good", readiness: { feel: "good", pain: "niggle", painWhere: "left elbow", sore: "some" } },
};

test("unticking a test asks to count it; rows show conditions; readiness reads and edits", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, logs }, "2026-12-19T09:00:00-06:00");
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.locator(".tabbar").getByRole("button", { name: "Log" }).click();

  const nov6 = page.locator(".entry-card").filter({ hasText: "10 pull-ups" });
  await expect(nov6).toContainText("10 pull-ups · first test · rested · same warm-up");
  await nov6.getByRole("button", { name: "Edit" }).click();
  await nov6.getByRole("group", { name: "Conditions" }).getByLabel("Rested 48 h for this area (72 h for legs)").uncheck();
  await nov6.getByRole("button", { name: "Save" }).click();
  const ask = nov6.getByRole("group", { name: "Count this result?" });
  await expect(ask).toBeVisible();
  await ask.getByRole("button", { name: "Yes, rested and warmed up" }).click();
  await expect(nov6).toContainText("10 pull-ups · first test · rested · same warm-up");

  const ready = page.locator(".day-summary-row", { hasText: "Readiness" });
  await expect(ready).toContainText("Good · niggle at left elbow · some soreness");
  await ready.click();
  const card = page.locator(".entry-card").filter({ hasText: "Good · niggle" });
  await card.getByRole("button", { name: "Edit" }).click();
  await card.getByLabel("Soreness").selectOption("no");
  await card.getByLabel("Sleep hours").fill("7");
  await card.getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".entry-card").filter({ hasText: "Good · niggle at left elbow · 7 h sleep" })).toHaveCount(1);
});
