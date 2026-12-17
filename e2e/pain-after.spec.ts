import { expect, test } from "@playwright/test";
import { hack, legDay, seed, settings } from "./seed";

// Page review, Dec 17, Workout finish fix 1: "Any pain now?" changes the plan.
const items = {
  ...legDay,
  legs2: { ...legDay.legs, id: "legs2", title: "Legs (garage)", start: "2026-12-09", end: "2026-12-09" },
};

test("Pain 5 at hips at the finish makes the next leg session open lighter, and shows in readiness and Log", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, items, exercises: hack });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });

  await page.getByRole("button", { name: "Start workout" }).click();
  await page.getByRole("button", { name: "Mark all done" }).first().click();
  const act = page.locator(".active-set");
  for (let k = 0; k < 6 && (await act.count()); k++) {
    await act.getByRole("button", { name: /Done set/ }).click();
    await page.locator(".rest-bar button[aria-label='Hide rest timer']").click().catch(() => undefined);
  }
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  const anyway = page.getByRole("button", { name: "Finish anyway" });
  if (await anyway.isVisible().catch(() => false)) await anyway.click();

  const q = page.getByRole("group", { name: "Any pain now?" });
  await q.getByRole("button", { name: "Pain", exact: true }).click();
  await page.getByRole("group", { name: "Where?" }).getByRole("button", { name: "Hips" }).click();
  await page.getByRole("group", { name: "How bad, 0 to 10?" }).getByRole("button", { name: "5 out of 10" }).click();
  await expect(page.getByText("Pain 5/10 at hips: the next session that loads it opens lighter, and tomorrow's readiness shows it.")).toBeVisible();

  // Two days later, the next leg session.
  await page.clock.setSystemTime(new Date("2026-12-09T09:00:00-06:00"));
  await page.reload();
  await page.locator(".loading").waitFor({ state: "detached" });
  await expect(page.locator(".readiness-closed .after-pain")).toHaveText("Pain 5/10 at hips after Legs (gym) on Dec 7: the next session that loads it opens lighter.");
  await page.getByRole("button", { name: "Start workout" }).click();
  await expect(page.locator(".overlay.workout").getByText("Pain 5/10 at hips after Legs (gym) on Dec 7: lighter today, 3 s down, full range. Stop if it goes above 3/10.")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.locator(".tabbar").getByRole("button", { name: "Log" }).click();
  await expect(page.locator(".after-pain").first()).toHaveText("Pain after: hips 5/10 · the next session that loads it opens lighter");
});
