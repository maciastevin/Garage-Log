import { expect, test } from "@playwright/test";
import { hack, legDay, seed, settings } from "./seed";

const ham = { ham: { id: "ham", name: "Hamstring curl", movement: "legs", state: { method: "two-set", weightKg: 30, incrementKg: 2.27 } } };
const items = () => page_items;
let page_items: Record<string, { exercises?: string[]; steps?: { name: string; target?: string; added?: boolean }[]; results?: string }> = {};

test("Before the workout: add a lift and a sets × reps exercise from Today", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await seed(page, { settings, items: legDay, exercises: { ...hack, ...ham } });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });

  await page.getByRole("button", { name: "+ Add exercise" }).click();
  const sheet = page.getByRole("dialog", { name: "Add exercise" });
  await expect(sheet.getByRole("button", { name: /Hack squat/ })).toHaveCount(0); // already in the session
  await sheet.getByRole("button", { name: /Hamstring curl/ }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator(".lift-summary")).toContainText("Hamstring curl");

  await page.getByRole("button", { name: "+ Add exercise" }).click();
  await sheet.getByLabel("Find an exercise").fill("Bicep curls");
  await expect(sheet.getByText("No match in your exercises. Add it below.")).toBeVisible();
  await sheet.getByRole("button", { name: "Add 3 × 10" }).click();
  await expect(page.locator(".added-steps")).toContainText("Bicep curls");
  await expect(page.locator(".added-steps")).toContainText("3 × 10");

  page_items = await page.evaluate(() => JSON.parse(localStorage.getItem("garage-log:v2:items")!));
  expect(items().legs.exercises).toEqual(["hack", "ham"]);
  expect(items().legs.steps!.at(-1)).toMatchObject({ name: "Bicep curls", target: "3 × 10", added: true });

  // Start workout runs both: the lift card and the curls set by set
  await page.getByRole("button", { name: "Start workout" }).click();
  await expect(page.locator(".lift-card:not(.step-sets)", { hasText: "Hamstring curl" })).toBeVisible();
  await expect(page.locator(".step-sets", { hasText: "Bicep curls" }).locator(".set-squares .sq")).toHaveCount(3);
});

test("During the workout: add, remove, log a quick exercise, and it lands in the results", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await seed(page, { settings, items: legDay, exercises: { ...hack, ...ham } });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Start workout" }).click();
  const wk = page.getByRole("dialog", { name: "Legs (gym) workout" });

  // a lift from the list, then taken out again (nothing done yet)
  await wk.getByRole("button", { name: "+ Add exercise" }).click();
  const sheet = page.getByRole("dialog", { name: "Add exercise" });
  await sheet.getByLabel("Find an exercise").fill("ham");
  await sheet.getByRole("button", { name: /Hamstring curl/ }).click();
  await expect(wk.locator(".lift-card", { hasText: "Hamstring curl" })).toBeVisible();
  await wk.getByRole("button", { name: "Remove Hamstring curl" }).click();
  await expect(wk.locator(".lift-card", { hasText: "Hamstring curl" })).toHaveCount(0);

  // a quick add, kept in the plan too
  await wk.getByRole("button", { name: "+ Add exercise" }).click();
  await sheet.getByLabel("Find an exercise").fill("Face pulls");
  await sheet.getByRole("group", { name: "Sets" }).getByRole("button", { name: "4" }).click();
  await sheet.getByLabel("Reps per set").fill("15");
  await sheet.getByLabel("Also add it to Legs (gym) in my plan").check();
  await sheet.getByRole("button", { name: "Add 4 × 15" }).click();
  const card = wk.locator(".step-sets", { hasText: "Face pulls" });
  await expect(card.locator(".set-squares .sq")).toHaveCount(4);
  await expect(card).toContainText("Added · not part of your progression");
  // the hack squat comes first in the order, so tick the face pulls' own set checks
  for (let n = 1; n <= 4; n++) await card.getByRole("button", { name: `Face pulls set ${n} done` }).click();
  await expect(wk.getByRole("button", { name: "Remove Face pulls" })).toHaveCount(0);

  await wk.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("button", { name: "Finish anyway" }).click();
  await expect(page.getByText("Workout done")).toBeVisible();
  page_items = await page.evaluate(() => JSON.parse(localStorage.getItem("garage-log:v2:items")!));
  expect(items().legs.results).toContain("Face pulls 4 × 15");
  expect(items().legs.steps!.at(-1)).toMatchObject({ name: "Face pulls", target: "4 × 15", section: "finish" });
});
