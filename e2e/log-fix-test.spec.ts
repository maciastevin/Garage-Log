import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 18), Log fix 1: let a test be fixed where it's listed.
const logs = {
  p1: { id: "p1", date: "2026-11-06", kind: "benchmark", createdAt: "2026-11-06T08:00:00Z", source: "app", benchmarkId: "t-pullups-max", title: "Strict pull-ups", value: 10, test: { conditions: ["rested", "warmup"] } },
  p2: { id: "p2", date: "2026-12-04", kind: "benchmark", createdAt: "2026-12-04T08:00:00Z", source: "app", benchmarkId: "t-pullups-max", title: "Strict pull-ups", value: 12, test: { conditions: [] } },
  r1: { id: "r1", date: "2026-12-18", kind: "readiness", createdAt: "2026-12-18T07:00:00Z", source: "app", title: "Readiness: good", readiness: { sleep: "ok", sore: "none", pain: "none" } },
};

test("ticking rested and same warm-up on Dec 4 counts it in Log and Progress; readiness can be deleted from Log", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, logs }, "2026-12-18T09:00:00-06:00");
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.locator(".tabbar").getByRole("button", { name: "Log" }).click();

  const dec4 = page.locator(".entry-card").filter({ hasText: "12 pull-ups" });
  await expect(dec4).toContainText("not counted");
  await dec4.getByRole("button", { name: "Edit" }).click();
  const conds = dec4.getByRole("group", { name: "Conditions" });
  await conds.getByLabel("Rested 48 h for this area (72 h for legs)").check();
  await conds.getByLabel("Same warm-up as last test").check();
  await dec4.getByRole("button", { name: "Save" }).click();
  await expect(dec4).toContainText("12 pull-ups · +2 since Nov 6");
  await expect(dec4).not.toContainText("not counted");

  await page.locator(".tabbar").getByRole("button", { name: "Progress" }).click();
  const row = page.getByRole("list", { name: "Ten qualities" }).locator(".td-row", { has: page.locator(".tag", { hasText: "strength" }) });
  await expect(row.locator(".td-val")).toHaveText("12 pull-ups");

  await page.locator(".tabbar").getByRole("button", { name: "Log" }).click();
  await page.getByRole("button", { name: "Readiness", exact: true }).click();
  const r = page.locator(".entry-card").filter({ hasText: "Readiness" });
  await expect(r).toHaveCount(1);
  await r.getByRole("button", { name: "Delete" }).click();
  await r.getByRole("button", { name: "Delete for good" }).click();
  await expect(page.locator(".entry-card").filter({ hasText: "Readiness" })).toHaveCount(0);
});
