import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Exercise library (Dec 21): How sheet on lifts, the style line, and library exercises in Add exercise.
const hackSquat = { hackSquat: { id: "hackSquat", name: "Hack squat", movement: "legs", state: { method: "two-set", weightKg: 104.33, incrementKg: 2.27 } } };
const day = {
  legs: {
    id: "legs", kind: "session", title: "Legs (gym)", area: "Strength", start: "2026-12-07", end: "2026-12-07", status: "todo", owner: "me", detail: "", results: "",
    exercises: ["hackSquat"], steps: [],
  },
};

test("How on a lift opens its library sheet; the lift shows how to move", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await seed(page, { settings, items: day, exercises: hackSquat });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Start workout" }).click();
  const wk = page.getByRole("dialog", { name: "Legs (gym) workout" });
  const card = wk.locator(".lift-card", { hasText: "Hack squat" });
  await expect(card.locator(".lift-style")).toContainText("1–2 s down");
  await card.getByRole("button", { name: /^How: / }).click();
  const how = page.getByRole("dialog", { name: /Hack squat/ });
  await expect(how).toContainText("Counts when");
  await expect(how).toContainText("Why it's in your plan");
  await expect(how).toContainText("Pain rule");
  await how.getByRole("button", { name: "Close" }).click();
  await expect(how).toHaveCount(0);
});

test("Add exercise offers library exercises you don't have, with style and qualities", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await seed(page, { settings, items: day, exercises: hackSquat });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "+ Add exercise" }).click();
  const sheet = page.getByRole("dialog", { name: "Add exercise" });
  const lib = sheet.getByRole("list", { name: "From the exercise library" });
  await expect(lib.getByRole("button", { name: /^Hack squat/ })).toHaveCount(0);
  await sheet.getByLabel("Find an exercise").fill("calf");
  await lib.getByRole("button", { name: /Seated calf raise/ }).click();
  await expect(sheet).toHaveCount(0);
  const ex = await page.evaluate(() => JSON.parse(localStorage.getItem("garage-log:v2:exercises")!));
  expect(ex.calfRaise).toMatchObject({ name: "Seated calf raise", movement: "legs", targets: [15, 20], state: { method: "two-set", weightKg: null } });
});
