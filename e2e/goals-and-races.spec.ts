import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

const pullups = { pullups: { id: "pullups", name: "Pull-ups", movement: "pull", isPullup: true, state: { method: "bodyweight", variation: "Pull-ups", testedMax: 12, repsPerSet: 8, needsRetest: false } } };
const goals = { g1: { id: "g1", title: "15 strict pull-ups", measure: "pullups-max", target: 15, status: "active" } };
const items = {
  spartan: { id: "spartan", kind: "milestone", area: "Race", title: "Spartan Super", start: "2027-05-15", end: "2027-05-15", status: "todo", owner: "me", detail: "", results: "" },
};

test("Settings: Goals and races is second, goals measure, and a race added there sets Season's countdown", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, items, exercises: pullups, goals });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Settings" }).click();

  const second = page.locator(".settings-group").nth(1);
  await expect(second.locator(".settings-group-title")).toHaveText("Goals and races");
  await expect(second.locator(".settings-group-hint")).toHaveText("Next race: Spartan Super · May 15");
  await second.locator(".settings-group-title").click();

  const row = second.locator(".goal-row", { hasText: "15 strict pull-ups" });
  await expect(row.getByRole("progressbar", { name: "15 strict pull-ups progress" })).toHaveAttribute("aria-valuenow", "80");
  await expect(row.locator(".goal-line")).toHaveText("12 now · goal 15");
  await expect(row).toContainText("strength");

  // add a race before the Spartan: it becomes the next one
  await second.getByLabel("Race", { exact: true }).fill("Redbud 10-miler");
  await second.getByLabel("Race day").fill("2027-04-05");
  await second.getByRole("button", { name: "Add race" }).click();
  await expect(second.locator(".race-row", { hasText: "Redbud 10-miler" })).toContainText("Mon Apr 5 · 119 days");
  await expect(second.locator(".settings-group-hint")).toHaveText("Next race: Redbud 10-miler · Apr 5");

  await page.keyboard.press("Escape");
  await page.locator(".tabbar").getByRole("button", { name: "Plan" }).click();
  await page.getByRole("button", { name: "Season" }).click();
  await expect(page.locator(".season-hero h2")).toHaveText("Redbud 10-miler");
  await expect(page.locator(".season-days")).toHaveText("119");
});

test("Settings: a past race date is refused, and a race can be removed", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await seed(page, { settings, items });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Settings" }).click();
  const group = page.locator(".settings-group", { hasText: "Goals and races" });
  await group.locator(".settings-group-title").click();
  await group.getByLabel("Race", { exact: true }).fill("Turkey trot");
  await group.getByLabel("Race day").fill("2026-11-26");
  await group.getByRole("button", { name: "Add race" }).click();
  await expect(group.getByText("That date has passed. Pick the next race day.")).toBeVisible();
  await group.getByRole("button", { name: "Remove Spartan Super" }).click();
  await group.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(group.getByText("No races yet.")).toBeVisible();
  await expect(group.locator(".settings-group-hint")).toHaveText("Your four goals, number goals and races");
});
