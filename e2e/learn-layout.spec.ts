import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 19), Learn fix 1: the layout bugs.
test("Learn chips are full height; an opened card has numbered rules, red mistakes and no inner box", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings }, "2026-12-19T09:00:00-06:00");
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.locator(".menu-btn").click();
  await page.locator(".menu-item", { hasText: "Learn" }).click();
  const learn = page.getByRole("dialog", { name: "Learn" });

  const chips = learn.locator(".chips-row.scroll").first();
  expect((await chips.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  await learn.locator(".lesson-row", { hasText: "The Bodyweight Method" }).first().click();
  const open = learn.locator(".lesson.open");
  await expect(open).toHaveCount(1);
  const rules = open.locator("ol.lesson-list").first();
  expect(await rules.evaluate((e) => getComputedStyle(e).listStyleType)).toBe("decimal");
  expect(await rules.evaluate((e) => getComputedStyle(e).borderTopStyle)).toBe("none");
  const marker = await open.locator(".lesson-list.mistakes li").first().evaluate((e) => getComputedStyle(e, "::marker").color);
  const danger = await page.evaluate(() => { const d = document.createElement("i"); d.style.color = "var(--danger)"; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; });
  expect(marker).toBe(danger);
});
