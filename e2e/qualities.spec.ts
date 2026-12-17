import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Dec 2026 philosophy rebuild, stage 2: measure. Mockups D1 (Progress), D2 (quality detail), C2 (test day).
test("Progress shows the ten qualities as test results; a test day result saves with its conditions", async ({ page }) => {
  const s = { app: { ...settings.app, heightIn: 71, targets: { ...settings.app.targets, bodyFatPct: 10 } } };
  const logs = {
    w1: { id: "w1", date: "2026-12-05", kind: "weigh-in", weightLb: 185, bodyFatPct: 15, createdAt: "2026-12-05T13:00:00Z", source: "app" },
    p1: { id: "p1", date: "2026-11-02", kind: "benchmark", benchmarkId: "t-pushups", value: 22, createdAt: "2026-11-02T13:00:00Z", source: "app", test: { conditions: ["rested", "warmup"] } },
  };
  await seed(page, { settings: s, logs });
  await page.goto("/");
  await page.getByRole("button", { name: "Progress" }).click();

  const list = page.getByRole("list", { name: "Ten qualities" });
  await expect(list.getByRole("listitem")).toHaveCount(10);
  for (const name of ["muscle size", "agility", "anaerobic"]) await expect(list.locator(".tag", { hasText: name })).toBeVisible();
  await expect(list.getByText("FFMI 21.9")).toBeVisible();
  await expect(list.getByText("22 push-ups")).toBeVisible();
  await expect(page.getByLabel("Pain free, foundation and body fat")).toContainText("goal 10%");
  await page.screenshot({ path: "/tmp/td-d1.png", fullPage: true });

  // Quality detail.
  await list.getByRole("button", { name: /push-ups/ }).click();
  await expect(page.getByRole("heading", { name: "Push-ups nonstop" })).toBeVisible();
  await page.getByRole("button", { name: "Open test day" }).click();

  // Test day 2 → push-ups.
  await page.getByRole("group", { name: "Test day" }).getByRole("button", { name: "Day 2" }).click();
  await page.getByRole("button", { name: /Push-ups nonstop/ }).click();
  await expect(page.getByText(/last test: 22 push-ups/)).toBeVisible();
  // Counts toward the headline only when rested and warmed up the same (testing rules, Dec 17).
  await page.getByLabel("Rested 48 h for this area (72 h for legs)").check();
  await page.getByLabel("Same warm-up as last test").check();
  await page.getByRole("textbox", { name: "Push-ups nonstop" }).fill("27");
  await page.getByRole("button", { name: "More" }).click();
  await expect(page.getByText("At or past target")).toBeVisible();
  await page.screenshot({ path: "/tmp/td-c2.png" });
  await page.getByRole("button", { name: "Save result" }).click();
  await expect(page.getByRole("button", { name: /Push-ups nonstop/ })).toContainText("Saved today");
  await page.getByRole("button", { name: "Close" }).click();

  await expect(list.getByText("28 push-ups")).toBeVisible();
  await expect(list.getByText("+6")).toBeVisible();
});
