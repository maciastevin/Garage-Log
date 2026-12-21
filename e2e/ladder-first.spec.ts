import { expect, test } from "@playwright/test";
import { hack, legDay, seed, settings } from "./seed";

// Page review (Dec 19), Today fix 1: ladder first when a retest is due.
const ITEMS = ["overhead", "behind", "wrists", "push", "pull", "hamstrings", "hipflexors", "hipswide", "deepsquat", "squat", "hinge", "lunge", "ankle"];
const scores = Object.fromEntries(ITEMS.map((id) => [id, id === "deepsquat" || id === "ankle" ? 1 : 3]));
const logs = { s1: { id: "s1", date: "2026-12-05", kind: "screen", createdAt: "2026-12-05T08:00:00Z", source: "app", screen: { scores, pain: {} } } };
const items = { legs: { ...legDay.legs, start: "2026-12-21", end: "2026-12-21" } };

test("on Dec 21 Retest now is within 844 px, the only amber button, and the overdue date is in caution", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, logs, items, exercises: hack }, "2026-12-21T09:00:00-06:00");
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  const retest = page.getByRole("button", { name: /^Retest now/ });
  await expect(retest).toHaveCount(1);
  const box = (await retest.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(844);
  await expect(page.locator("button.primary:visible")).toHaveCount(1);
  await expect(retest).toHaveClass(/primary/);
  const due = page.locator(".fd-retest.due").first();
  await expect(due).toHaveText("Retest due Sat Dec 19");
  const color = await due.evaluate((el) => getComputedStyle(el).color);
  const caution = await page.evaluate(() => {
    const d = document.createElement("span");
    d.style.color = "var(--caution)";
    document.body.appendChild(d);
    const c = getComputedStyle(d).color;
    d.remove();
    return c;
  });
  expect(color).toBe(caution);
});
