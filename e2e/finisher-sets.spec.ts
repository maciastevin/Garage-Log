import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

const day = {
  legs: {
    id: "legs", kind: "session", title: "Legs (gym)", area: "Strength", start: "2026-12-07", end: "2026-12-07", status: "todo", owner: "me", detail: "", results: "",
    steps: [{ id: "f1", name: "Calf raises", section: "finish", target: "3 × 15+ · 2 min rest" }, { id: "f2", name: "Easy jog", section: "finish", target: "3–5 min", seconds: 240 }],
  },
};

test("Finisher sets: big controls for weight and reps, rest, then results on the session", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await seed(page, { settings, items: day });
  await page.goto("/");
  await page.getByRole("button", { name: "Start workout" }).click();
  // a strength day without lifts gets its default first lift (a squat max test): log it to reach the finisher
  const lift = page.locator(".lift-card:not(.step-sets)").first();
  await lift.getByLabel("reps", { exact: true }).fill("20");
  await lift.getByLabel("reps", { exact: true }).blur();
  await lift.getByRole("button", { name: "Done set" }).click();
  const card = page.locator(".step-sets", { hasText: "Calf raises" });
  await expect(card.locator(".active-set")).toContainText("Set 1 of 3 · target 15");
  // weight is optional: add 45 lb with the big + (5 lb steps) and log the set
  for (let n = 0; n < 9; n++) await card.getByRole("button", { name: "More lb" }).click();
  await card.getByRole("button", { name: "More reps" }).click();
  await card.getByRole("button", { name: "Done set" }).click();
  await expect(page.locator(".rest-bar")).toContainText("Next: Calf raises");
  await expect(page.locator(".rest-bar-clock")).toHaveText(/^(2:00|1:59)$/);
  // set 2 starts at the weight just used
  await expect(card.locator(".active-set").getByLabel("lb", { exact: true })).toHaveValue("45");
  await card.getByRole("button", { name: "Done set" }).click();
  await card.getByRole("button", { name: "Done set" }).click();
  await expect(card.locator(".set-squares .sq.done")).toHaveCount(3);
  // the jog stays a check box
  await page.getByRole("button", { name: "Done: Easy jog" }).click();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await expect(page.getByText("Workout done")).toBeVisible();
  const results = await page.evaluate(() => JSON.parse(localStorage.getItem("garage-log:v2:items")!).legs.results);
  expect(results.split("\n").pop()).toBe("Calf raises 16, 15, 15 @ 45 lb");
});
