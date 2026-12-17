import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 17), Fuel fix 1: Fuel reads the body fat goal from Goals and races.
const days = ["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"];
const logs = Object.fromEntries(days.map((d) => [`w-${d}`, { id: `w-${d}`, date: d, kind: "weigh-in", createdAt: `${d}T07:00:00Z`, source: "app", weightLb: 185, bodyFatPct: 16 }]));
const goals = { g1: { id: "g1", title: "12% body fat", measure: "bodyfat", target: 12, date: "2027-05-15", status: "active" } };

test("Why names the dated goal, and the calculator offers the pace that gets there", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings: { app: { ...settings.app, targets: { kcal: 2200, proteinG: 190 } } }, logs, goals }, "2026-12-17T18:30:00-06:00");
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.locator(".tabbar").getByRole("button", { name: "Fuel" }).click();
  await page.getByText("Why these numbers").click();
  await expect(page.getByText(/toward 12% body fat by May 15/)).toBeVisible();

  await page.getByRole("button", { name: "Settings" }).click();
  await page.locator(".settings-group-title", { hasText: "Food and body" }).click();
  await page.getByRole("button", { name: "Work out my targets" }).click();
  const calc = page.getByRole("dialog", { name: "Work out my targets" });
  await expect(calc.getByLabel("Goal body fat (%)")).toHaveValue("12");
  await expect(calc.getByRole("button", { name: /By May 15/ })).toHaveAttribute("aria-pressed", "true");
  await expect(calc).toContainText("At 0.4 lb a week");
});
