import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 17), Learn fix 1: reading leads to one next step.
const ITEMS = ["overhead", "behind", "wrists", "push", "pull", "hamstrings", "hipflexors", "hipswide", "deepsquat", "squat", "hinge", "lunge", "ankle"];
const scores = Object.fromEntries(ITEMS.map((id) => [id, id === "overhead" || id === "deepsquat" ? 1 : 3]));
const screenLog = { s1: { id: "s1", date: "2026-12-08", kind: "screen", createdAt: "2026-12-08T08:00:00Z", source: "app", screen: { scores } } };

async function openLearn(page: import("@playwright/test").Page) {
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.locator(".menu-btn").click();
  await page.locator(".menu-item", { hasText: "Learn" }).click();
  return page.getByRole("dialog", { name: "Learn" });
}

test("a new user's Learn has exactly one amber button, and it opens the foundation check", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings });
  await page.goto("/");
  const learn = await openLearn(page);
  await expect(learn.locator(".primary")).toHaveCount(1);
  await learn.locator(".primary").click();
  await expect(page.locator("#sf-h")).toBeVisible();
});

test("an area at Correct shows its own finding and the retest date on its card", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, logs: screenLog }, "2026-12-17T09:00:00-06:00");
  await page.goto("/");
  const learn = await openLearn(page);
  const hips = learn.locator(".learn-area", { hasText: "Hips and legs" });
  await expect(hips).toContainText("Deep squat scored 1");
  await expect(hips).toContainText("Retest due Dec 22");
  await expect(learn.locator(".primary")).toHaveCount(0); // nothing due yet: no amber button

  // once the date comes, the retest is the one amber button
  await page.clock.setSystemTime(new Date("2026-12-22T09:00:00-06:00"));
  await page.reload();
  const again = await openLearn(page);
  await expect(again.locator(".primary")).toHaveCount(1);
  await expect(again.locator(".primary")).toHaveText("Retest now");
});
