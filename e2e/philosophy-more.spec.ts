import { expect, test } from "@playwright/test";
import { hack, legDay, seed, settings } from "./seed";

// Dec 11 follow-ups: why lines (B1), Fuel why (B4), shuttle sides (D2), Season (H2), About (H6), pass marks (E3).
const scores = { overhead: 3, behind: 3, wrists: 3, push: 3, pull: 3, hamstrings: 3, hipflexors: 3, hipswide: 3, deepsquat: 1, squat: 3, hinge: 3, lunge: 3, ankle: 3 };
const s = { app: { ...settings.app, heightIn: 71, targets: { kcal: 2200, proteinG: 175, fatG: 55, carbsG: 200, calc: { goalBodyFatPct: 10, pace: "steady", job: "desk", trainingDays: 5, setOn: "2026-12-01" } } } };
const logs = {
  s1: { id: "s1", date: "2026-12-05", createdAt: "2026-12-05T10:00:00Z", source: "app", kind: "screen", screen: { scores } },
  w1: { id: "w1", date: "2026-12-05", createdAt: "2026-12-05T13:00:00Z", source: "app", kind: "weigh-in", weightLb: 185, bodyFatPct: 15 },
  sh: { id: "sh", date: "2026-12-04", createdAt: "2026-12-04T13:00:00Z", source: "app", kind: "benchmark", benchmarkId: "t-shuttle-5105", value: 5.3, test: { conditions: ["warmup"], left: 5.3, right: 5.6 } },
};
const items = {
  ...legDay,
  p1: { id: "p1", kind: "phase", title: "Block 1 · Starter block", area: "Plan", start: "2026-11-30", end: "2026-12-27", status: "todo", owner: "me", detail: "", results: "" },
  p4: { id: "p4", kind: "phase", title: "Block 4 · Add intensity", area: "Plan", start: "2027-02-22", end: "2027-03-21", status: "todo", owner: "me", detail: "", results: "" },
  r1: { id: "r1", kind: "milestone", title: "Austin Spartan Super", area: "Race", start: "2027-05-15", end: "2027-05-15", status: "todo", owner: "me", detail: "", results: "", distanceMi: 10 },
};

test("why lines, Fuel why, shuttle sides, Season, About and pass marks", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await seed(page, { settings: s, items, exercises: hack, logs });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });

  await expect(page.locator(".lift-why-line").first()).toHaveText(/Hips and legs are at Correct: bodyweight/);

  await page.getByRole("button", { name: /^Fuel/ }).first().click();
  await page.getByText("Why these numbers").click();
  await expect(page.getByText(/^2,200 kcal: you burn about/)).toBeVisible();

  await page.getByRole("button", { name: "Progress", exact: true }).click();
  await page.getByRole("list", { name: "Ten qualities" }).getByRole("button", { name: /agility/i }).click();
  await expect(page.getByText(/A 0\.3 s side gap: starting with a right turn is slower\. It fits your hips and legs being at Correct/)).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Plan", exact: true }).click();
  await page.getByRole("button", { name: "Season" }).click();
  await expect(page.locator(".season-days")).toHaveText("159");
  await expect(page.getByText(/Block 4 · Add intensity plans heavier work\. Still at Correct: hips and legs/)).toBeVisible();
  await page.screenshot({ path: "/tmp/st5-season.png", fullPage: true });

  await page.getByRole("button", { name: "Settings" }).click();
  await page.locator(".settings-group-title", { hasText: "Foundation and testing" }).click();
  await page.getByText("Pass marks for each check").click();
  const ankle = page.getByLabel("Knee to wall pass mark");
  await ankle.fill("Knee touches the wall with the toes 12 cm away");
  await ankle.blur();
  await expect(page.getByRole("button", { name: "Use the default" })).toBeVisible();
  await page.locator(".about-health").scrollIntoViewIfNeeded();
  await expect(page.locator(".about-health")).toContainText("Screen results for every area");
  await page.screenshot({ path: "/tmp/st5-about.png", fullPage: true });
});
