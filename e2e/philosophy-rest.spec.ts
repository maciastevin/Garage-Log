import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Dec 2026 philosophy rebuild, stage 4: Learn series (E1), Settings foundation and goals (E3, H3), Body FFMI (D3).
const scores = { overhead: 3, behind: 3, wrists: 3, push: 3, pull: 3, hamstrings: 3, hipflexors: 3, hipswide: 3, deepsquat: 1, squat: 3, hinge: 3, lunge: 3, ankle: 3 };
const logs = {
  s1: { id: "s1", date: "2026-12-05", createdAt: "2026-12-05T10:00:00Z", source: "app", kind: "screen", screen: { scores } },
  w1: { id: "w1", date: "2026-12-05", createdAt: "2026-12-05T13:00:00Z", source: "app", kind: "weigh-in", weightLb: 185, bodyFatPct: 15 },
};

test("Learn leads with the philosophy and cards for areas at Correct; Settings and Body show the rest", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await seed(page, { settings: { app: { ...settings.app, heightIn: 71 } }, logs });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });

  await page.locator(".menu-btn").click();
  await page.locator(".menu-item", { hasText: "Learn" }).click();
  await expect(page.getByRole("heading", { name: "The philosophy · 0 of 4 read" })).toBeVisible();
  await expect(page.getByText("Start true: why we evaluate first").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /For where you are: hips and legs at Correct/ })).toBeVisible();
  await expect(page.getByText("Why the squat waits").first()).toBeVisible();
  await page.screenshot({ path: "/tmp/st4-learn.png" });
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Settings" }).click();
  await page.locator(".settings-group-title", { hasText: "Foundation and testing" }).click();
  await expect(page.getByText(/Last screen Dec 5 · 37\/39/)).toBeVisible();
  await page.locator(".settings-group-title", { hasText: "Goals and races" }).click();
  await expect(page.getByText("The four goals · fixed order")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).first().click();

  await page.locator(".menu-btn").click();
  await page.locator(".menu-item", { hasText: "Body" }).click();
  await expect(page.getByLabel("Muscle index (FFMI)")).toContainText("21.9");
});
