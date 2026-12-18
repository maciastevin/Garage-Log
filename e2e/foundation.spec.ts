import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Dec 2026 philosophy rebuild, stage 1: evaluate first. Mockups A1 (Start true), A2 (screen check), A3 (results), B1 ladder.
test("Start true → foundation screen → results → ladder on Today", async ({ page }) => {
  await seed(page, { settings, logs: {} });
  await page.goto("/");
  const ladder = page.locator(".fd-ladder");
  // Start true is step 1 of Get started (page review, Dec 18); the ladder card leaves it to the checklist.
  await expect(page.locator(".get-started").getByRole("button", { name: "Start true" })).toBeVisible();
  await page.getByRole("button", { name: "Start true" }).click();
  await expect(page.getByRole("heading", { name: "Start true" })).toBeVisible();
  await page.screenshot({ path: "/tmp/fd-a1.png" });
  await page.getByRole("button", { name: "Start the foundation screen" }).click();

  // Pain map: knees at 1, nothing above 2.
  await expect(page.getByRole("heading", { name: "Where does it hurt?" })).toBeVisible();
  await page.getByRole("group", { name: "Knees pain" }).getByRole("button", { name: "1 out of 10" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();

  // 13 checks: all clean except the deep squat hold (minor flaw).
  for (let i = 1; i <= 13; i++) {
    await expect(page.getByText(`Foundation screen · ${i} of 13`)).toBeVisible();
    const deep = await page.getByRole("heading", { name: "Deep squat hold" }).isVisible();
    if (deep) await page.screenshot({ path: "/tmp/fd-a2.png" });
    await page.getByRole("button", { name: deep ? /Minor flaw/ : /Clean/ }).click();
    await page.getByRole("button", { name: i === 13 ? "See results" : "Next check" }).click();
  }

  await expect(page.getByRole("heading", { name: "Where you start" })).toBeVisible();
  await expect(page.locator(".fd-big")).toHaveText("37");
  const hips = page.locator(".fd-area", { hasText: "Hips and legs" });
  await expect(hips.locator(".fd-stage")).toHaveText("2 · Correct");
  await expect(page.locator(".fd-area", { hasText: "Upper body" }).locator(".fd-stage")).toHaveText("3 · Build");
  await page.screenshot({ path: "/tmp/fd-a3.png", fullPage: true });
  await page.getByRole("button", { name: "Save screen" }).click();

  // Today's ladder.
  await expect(ladder.getByText("Hips and legs")).toBeVisible();
  await expect(ladder.locator(".fd-rung").nth(1)).toHaveText("2 · Correct");
  await expect(ladder.locator(".fd-retest")).toHaveText("Retest Mon Dec 21");
  await expect(ladder.getByText(/Squats and lunges stay bodyweight/)).toBeVisible();
  await ladder.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "/tmp/fd-b1.png" });

  // It shows in Log under Tests.
  await page.getByRole("button", { name: "Log", exact: true }).click();
  await page.getByRole("button", { name: "Tests" }).click();
  await expect(page.getByText(/Foundation screen 37\/39/)).toBeVisible();
});
