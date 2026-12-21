import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 18), Settings fix 1: show where you stand, and let Settings retest.
const ITEMS = ["overhead", "behind", "wrists", "push", "pull", "hamstrings", "hipflexors", "hipswide", "deepsquat", "squat", "hinge", "lunge", "ankle"];
const scores = Object.fromEntries(ITEMS.map((id) => [id, id === "deepsquat" ? 1 : 3]));
const logs = { s1: { id: "s1", date: "2026-12-05", kind: "screen", createdAt: "2026-12-05T08:00:00Z", source: "app", screen: { scores, pain: { knees: 3 } } } };

test("on Dec 20 Settings reads Hips and legs · Correct · retest due, and its retest opens the retest", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, logs }, "2026-12-20T09:00:00-06:00");
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Settings" }).click();
  const group = page.locator(".settings-group", { hasText: "Foundation and testing" });
  // Closed, the group already says what's due (page review, Dec 19).
  await expect(group).toContainText("Hips and legs · retest due");
  await group.locator(".settings-group-title").click();
  await expect(group.getByRole("list", { name: "Where you stand" })).toContainText("Hips and legs · Correct · retest due · Deep squat 1 · Knees 3/10");
  await group.getByRole("button", { name: "Retest now · 1 check + pain map" }).click();
  await expect(page.getByText("Retest · pain map")).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Retest · 1 of 1", { exact: false })).toBeVisible();
});
