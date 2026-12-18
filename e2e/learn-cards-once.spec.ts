import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 18), Learn fix 1: each card once, at the right rung.
const ITEMS = ["overhead", "behind", "wrists", "push", "pull", "hamstrings", "hipflexors", "hipswide", "deepsquat", "squat", "hinge", "lunge", "ankle"];
const scores = Object.fromEntries(ITEMS.map((id) => [id, id === "overhead" || id === "deepsquat" ? 1 : 3]));
const logs = { s1: { id: "s1", date: "2026-12-08", kind: "screen", createdAt: "2026-12-08T08:00:00Z", source: "app", screen: { scores } } };
const day = { kind: "session", status: "todo", owner: "me", detail: "", results: "", start: "2026-12-18", end: "2026-12-18" };
const items = {
  mob: { ...day, id: "mob", title: "Mobility", area: "Mobility" },
  run: { ...day, id: "run", title: "Easy run", area: "Run" },
};

test("Why the squat waits shows once, Ankle rocks doesn't show at Build, one tap opens one card", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, logs, items }, "2026-12-18T09:00:00-06:00");
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.locator(".menu-btn").click();
  await page.locator(".menu-item", { hasText: "Learn" }).click();
  const learn = page.getByRole("dialog", { name: "Learn" });

  const titles = learn.locator(".lesson-title, .lesson-row-title");
  await expect(titles.filter({ hasText: "Why the squat waits" })).toHaveCount(1);
  await expect(titles.filter({ hasText: "Ankle rocks" })).toHaveCount(0);

  await learn.locator(".lesson-row").first().click();
  await expect(learn.locator(".lesson.open")).toHaveCount(1);
});
