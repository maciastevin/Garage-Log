import { expect, test } from "@playwright/test";
import { hack, seed, settings } from "./seed";

// Page review (Dec 18), Plan fix 1: a test day waits for a saved foundation check.
const day = { kind: "session", status: "todo", owner: "me", results: "", start: "2026-12-07", end: "2026-12-07" };
const items = { t: { ...day, id: "t", title: "Legs · test day", area: "Strength", exercises: ["hack"], detail: "One all-out set per lift." } };

test("starting a test day with no saved screen opens the pain map", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, items, exercises: hack });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await expect(page.getByText("No foundation check saved yet: Start opens it first, then the test.")).toBeVisible();
  await page.getByRole("button", { name: "Start workout" }).click();
  await expect(page.locator("#sf-h")).toHaveText("Where does it hurt?");
});
