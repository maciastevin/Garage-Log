import { expect, test, type Page } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 19), Fuel fix 1: one amber next step above the tab bar, for the slot it is now.
const meal = (id: string, date: string, time: string, title: string) => ({ id, date, time, kind: "meal", createdAt: `${date}T${time}:00Z`, source: "app", title, kcal: 500, proteinG: 30 });
const logs = {
  w: { id: "w", date: "2026-12-18", kind: "weigh-in", createdAt: "2026-12-18T06:00:00Z", source: "app", weightLb: 190 },
  b: meal("b", "2026-12-18", "07:30", "Oats"),
  l: meal("l", "2026-12-18", "12:30", "Chicken bowl"),
  d: meal("d", "2026-12-18", "18:30", "Salmon"),
};

async function openFuel(page: Page, at: string, data = logs, s = settings) {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings: s, logs: data }, `2026-12-19T${at}:00-06:00`);
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.locator(".tabbar").getByRole("button", { name: "Fuel" }).click();
  await expect(page.locator(".fuel-next")).toBeVisible();
}

const primariesAboveTabBar = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll(".primary")].filter((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= 784; }).map((e) => e.textContent));

for (const [at, label] of [["07:40", "Breakfast: same as yesterday"], ["12:15", "Lunch: same as yesterday"], ["18:30", "Dinner: same as yesterday"]] as const) {
  test(`at ${at} one amber step: ${label}`, async ({ page }) => {
    page.setDefaultTimeout(5000);
    await openFuel(page, at);
    expect(await primariesAboveTabBar(page)).toEqual([label]);
  });
}

test("no weigh-in asks for one first", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await openFuel(page, "12:15", { b: logs.b } as unknown as typeof logs);
  expect(await primariesAboveTabBar(page)).toEqual(["Log a weigh-in"]);
});

test("no targets asks to work them out", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await openFuel(page, "12:15", logs, { app: { ...settings.app, targets: {} } } as unknown as typeof settings);
  expect(await primariesAboveTabBar(page)).toEqual(["Work out my targets"]);
});
