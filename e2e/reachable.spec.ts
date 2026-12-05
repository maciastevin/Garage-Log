import { expect, test, type Page } from "@playwright/test";
import { hack, legDay, seed, settings } from "./seed";

// DESIGN.md §7: every control is at least 44×44 (Log week-grid cells: 44 tall, any width),
// every input has a label, and every selectable chip says whether it is pressed.
async function problems(page: Page) {
  await page.waitForTimeout(250);
  return page.evaluate(() => {
    const out: string[] = [];
    const shown = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
    };
    const named = (el: Element) =>
      !!(el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || (el as HTMLInputElement).labels?.length || el.closest("label"));
    const what = (el: Element) => `${el.tagName.toLowerCase()}.${el.className} "${(el.getAttribute("aria-label") || el.textContent || (el as HTMLInputElement).placeholder || "").trim().slice(0, 30)}"`;
    for (const el of Array.from(document.querySelectorAll("button, a[href], input, select, textarea, summary, label:has(> input[type=checkbox])"))) {
      if (!shown(el)) continue;
      const type = (el as HTMLInputElement).type;
      if (el.tagName === "INPUT" && (type === "checkbox" || type === "radio") && el.closest("label")) continue;
      const r = el.getBoundingClientRect();
      const gridCell = el.classList.contains("grid-cell");
      if (r.height < 43.5 || (!gridCell && r.width < 43.5)) out.push(`size ${Math.round(r.width)}×${Math.round(r.height)} ${what(el)}`);
      if (["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName) && !named(el)) out.push(`no label ${what(el)}`);
      if (el.classList.contains("chip") && el.tagName === "BUTTON" && !el.hasAttribute("aria-pressed") && el.classList.contains("on") && !el.getAttribute("aria-label"))
        out.push(`no aria-pressed ${what(el)}`);
    }
    return out;
  });
}

test.beforeEach(({ page }) => page.setDefaultTimeout(5000));

test("Every screen's controls are big enough and labelled", async ({ page }) => {
  const logs = {
    m1: { id: "m1", date: "2026-12-06", kind: "meal", title: "Oats", kcal: 520, proteinG: 45, time: "07:30", createdAt: "2026-12-06T13:30:00Z", source: "app" },
    r1: { id: "r1", date: "2026-12-05", kind: "run", distanceMi: 3.1, minutes: 30, effort: 4, createdAt: "2026-12-05T13:30:00Z", source: "app" },
  };
  await seed(page, { settings, items: legDay, exercises: hack, logs });
  await page.goto("/");
  const tab = (n: string) => page.locator(".tabbar").getByRole("button", { name: n, exact: true }).click();
  const found: string[] = [];
  const check = async (where: string) => found.push(...(await problems(page)).map((p) => `${where}: ${p}`));

  await check("Today");
  await page.getByRole("button", { name: "Note for Claude" }).click();
  await check("Note for Claude");
  await page.keyboard.press("Escape");
  for (const t of ["Plan", "Fuel", "Log", "Progress"]) { await tab(t); await check(t); }
  await tab("Log");
  await page.getByRole("button", { name: "Edit" }).first().click();
  await check("Log edit");
  await page.locator(".menu-btn").click();
  await page.locator(".menu-item", { hasText: "Settings" }).click();
  for (const g of await page.locator(".settings-group-title").all()) await g.click();
  await check("Settings");
  await page.keyboard.press("Escape");
  await tab("Today");
  await page.getByRole("button", { name: "Start workout" }).click();
  await page.getByRole("button", { name: "Done all" }).first().click();
  await page.getByRole("button", { name: "Done set" }).first().click();
  await check("Workout");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("button", { name: "Finish anyway" }).click();
  await check("Summary");
  expect(found).toEqual([]);
});

test("The set list is labelled groups, and Done says what it is", async ({ page }) => {
  await seed(page, { settings, items: legDay, exercises: hack });
  await page.goto("/");
  await page.getByRole("button", { name: "Start workout" }).click();
  await expect(page.locator("[role=table]")).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Hack squat sets" })).toBeVisible();
  await page.getByRole("button", { name: "Done all" }).first().click();
  await page.getByRole("button", { name: "Done set" }).first().click();
  await expect(page.locator('button[aria-label="Set W done"][aria-pressed="true"]').first()).toBeVisible();
});
