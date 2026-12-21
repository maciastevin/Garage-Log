import { expect, test, type Page } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 19), Body fix 1: one weigh-in path for empty and stale, and no stale progress.
const s = { app: { ...settings.app, targets: { ...settings.app.targets, bodyFatPct: 10 } } };
const w = (id: string, date: string, weightLb: number, bodyFatPct: number) => ({ id, date, kind: "weigh-in", createdAt: `${date}T06:00:00Z`, source: "app", weightLb, bodyFatPct });
const stale = { a: w("a", "2026-11-24", 195, 18), b: w("b", "2026-12-01", 193, 17.5), c: w("c", "2026-12-08", 191, 17) };

async function openBody(page: Page, logs: object) {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings: s, logs }, "2026-12-18T09:00:00-06:00");
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.locator(".menu-btn").click();
  await page.locator(".menu-item", { hasText: "Body" }).click();
  return page.getByRole("dialog", { name: "Body" });
}

async function aboveFold(page: Page, name: string) {
  const b = await page.getByRole("button", { name, exact: true }).boundingBox();
  expect(b).not.toBeNull();
  expect(b!.y + b!.height).toBeLessThanOrEqual(844);
}

test("empty Body: one line and Log weigh-in above the fold, no empty cards", async ({ page }) => {
  page.setDefaultTimeout(5000);
  const body = await openBody(page, {});
  await expect(body.getByText("No weigh-ins yet.", { exact: false })).toBeVisible();
  await aboveFold(page, "Log weigh-in");
  await expect(body.locator(".headline-num", { hasText: "–" })).toHaveCount(0);
});

test("stale Body: the sentence once, Log weigh-in above the fold, no on-pace projection", async ({ page }) => {
  page.setDefaultTimeout(5000);
  const body = await openBody(page, stale);
  await expect(body.getByText("Last weigh-in Dec 8 · 10 days ago")).toHaveCount(1);
  await aboveFold(page, "Log weigh-in");
  const fat = body.locator("article.card", { has: page.locator(".eyebrow", { hasText: /^Body fat$/ }) });
  await expect(fat).toHaveCount(1);
  await expect(fat).not.toContainText("on pace for");
  await expect(body).not.toContainText("No weigh-in since");
});
