import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 18), Body fix 1: Body reads the one body fat goal.
const logs = Object.fromEntries(
  Array.from({ length: 21 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 10, 27 + i)).toISOString().slice(0, 10);
    return [d, { id: d, date: d, kind: "weigh-in", createdAt: `${d}T08:00:00Z`, source: "app", weightLb: 186 - i * 0.15, bodyFatPct: 16 - i * 0.04 }];
  }),
);
const goals = { bf: { id: "bf", title: "12% body fat", measure: "bodyfat", target: 12, date: "2027-05-15", status: "active", createdAt: "2026-12-01T12:00:00Z" } };
const noTarget = { app: { ...settings.app, targets: { ...settings.app.targets, bodyFatPct: undefined } } };

test("with only a 12% goal by May 15, Body shows the 12% line, its pace, the tile goal, and no old Settings path", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings: noTarget, logs, goals }, "2026-12-18T09:00:00-06:00");
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.locator(".menu-btn").click();
  await page.locator(".menu-item", { hasText: "Body" }).click();
  const body = page.getByRole("dialog", { name: "Body" });

  await expect(body.locator(".scale-tile", { hasText: "Body fat" }).locator(".scale-tile-goal")).toHaveText("goal 12%");
  const card = body.locator("article.card", { has: page.locator(".eyebrow", { hasText: /^Body fat$/ }) });
  await expect(card.locator(".projection")).toContainText(/^Target 12 % · on pace for [A-Z][a-z]{2} \d+/);
  await expect(body.getByText("Settings → Targets")).toHaveCount(0);
});
