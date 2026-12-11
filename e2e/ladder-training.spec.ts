import { expect, test } from "@playwright/test";
import { legDay, hack, seed, settings } from "./seed";

// Dec 2026 philosophy rebuild, stage 3: the ladder drives training (B1 rings, B2 soreness, B3 pain per set, C1 block).
const scores = { overhead: 3, behind: 3, wrists: 3, push: 3, pull: 3, hamstrings: 3, hipflexors: 3, hipswide: 3, deepsquat: 1, squat: 3, hinge: 3, lunge: 3, ankle: 3 };
const logs = {
  s1: { id: "s1", date: "2026-12-05", createdAt: "2026-12-05T10:00:00Z", source: "app", kind: "screen", screen: { scores } },
  r1: { id: "r1", date: "2026-12-06", createdAt: "2026-12-06T10:00:00Z", source: "app", kind: "readiness", readiness: { feel: "good", pain: "none" } },
};
const phase = { p2: { id: "p2", kind: "phase", title: "Block 1", area: "Plan", start: "2026-11-30", end: "2026-12-27", status: "todo", owner: "me", detail: "", results: "" } };

test("Hips at Correct: drills start the warm-up, leg lifts go bodyweight, pain above 3 stops the lift", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await seed(page, { settings, items: { ...legDay, ...phase }, exercises: hack, logs });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });

  await expect(page.getByLabel(/^Pain free: 1 of 1/)).toBeVisible();
  await page.getByRole("button", { name: "Rate readiness" }).click();
  await expect(page.getByRole("group", { name: "Soreness" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();

  await page.getByRole("button", { name: "Start workout" }).click();
  const warm = page.locator(".workout-body section").first();
  await expect(warm).toContainText("Correct: Resting squat");
  await expect(page.locator(".overlay.workout").getByText(/Hips and legs are at Correct: bodyweight/)).toBeVisible();
  await page.screenshot({ path: "/tmp/st3-workout.png" });

  // Log a set, then pain 6/10.
  await page.getByRole("button", { name: "Set 1 done" }).first().click();
  await page.getByRole("button", { name: "Pain during this set?" }).first().click();
  await page.getByRole("group", { name: "How much pain, 0 to 10" }).getByRole("button", { name: "6" }).click();
  await expect(page.getByText("Pain 6/10 noted: stop this lift and move on.")).toBeVisible();
  await expect(page.getByText(/Pain 6\/10: stop this lift\. Its area moves back to Correct/)).toBeVisible();

  // Plan: the block card.
  await page.getByRole("button", { name: "Close" }).first().click().catch(() => {});
});

test("Plan shows the block by week and why", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await seed(page, { settings, items: { ...legDay, ...phase }, exercises: hack, logs });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Plan", exact: true }).click();
  const card = page.locator(".block-card");
  await expect(card).toContainText("Block 1");
  await expect(card.locator("li[aria-current]")).toContainText("Correct and build");
  await expect(card).toContainText("At Correct: hips and legs");
  await expect(card).toContainText("Not planned yet");
  await page.screenshot({ path: "/tmp/st3-plan.png" });
});
