import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 18), Today fix 1: the screen session starts the screen.
const items = {
  s: { id: "s", kind: "session", status: "todo", owner: "me", results: "", area: "Mobility", title: "Foundation screen", start: "2026-12-07", end: "2026-12-07", detail: "Week 1 · foundation check week. About 30 minutes." },
};

test("the screen day's amber button sits above the tab bar, has no Mark done, and the day is done when the screen saves", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, items });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  const card = page.locator("article.session", { has: page.getByRole("heading", { name: "Foundation screen" }) });
  const start = card.getByRole("button", { name: "Start the foundation screen" });
  await expect(start).toHaveClass(/primary/);
  const box = (await start.boundingBox())!;
  const bar = (await page.locator(".tabbar").boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
  await expect(card.getByRole("button", { name: "Mark done" })).toHaveCount(0);

  await start.click();
  await page.getByRole("button", { name: "No pain anywhere" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  for (let i = 1; i <= 13; i++) {
    await page.getByRole("button", { name: /Clean/ }).click();
    await page.getByRole("button", { name: i === 13 ? "See results" : "Next check" }).click();
  }
  await page.getByRole("button", { name: "Save screen" }).click();
  await expect(page.getByText("Day done")).toBeVisible();
  await expect(page.locator(".session-row", { hasText: "Foundation screen" })).toBeVisible();
});

test("one amber button on the screen day, and saving through Get started finishes the day", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, items });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await expect(page.locator("button.primary:visible")).toHaveCount(1);
  await expect(page.getByText("It's on today's plan", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Start it here" }).click();
  await page.getByRole("button", { name: "Start the foundation screen" }).last().click();
  await page.getByRole("button", { name: "No pain anywhere" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  for (let i = 1; i <= 13; i++) {
    await page.getByRole("button", { name: /Clean/ }).click();
    await page.getByRole("button", { name: i === 13 ? "See results" : "Next check" }).click();
  }
  await page.getByRole("button", { name: "Save screen" }).click();
  await expect(page.getByText("Day done")).toBeVisible();
});
