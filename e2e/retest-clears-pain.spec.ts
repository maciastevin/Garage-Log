import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 17), Start and foundation check fix 1: a retest clears pain and old scores.
const scores = { overhead: 3, behind: 3, wrists: 3, push: 3, pull: 3, hamstrings: 3, hipflexors: 3, hipswide: 3, deepsquat: 3, squat: 3, hinge: 3, lunge: 3, ankle: 3 };
const logs = { s1: { id: "s1", date: "2026-12-01", createdAt: "2026-12-01T10:00:00Z", source: "app", kind: "screen", title: "Foundation screen", screen: { scores, pain: { knees: 4 } } } };

test("a pain-only retest starts from knees 4, clears with No pain anywhere, and puts hips at Build", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, logs }, "2026-12-17T09:00:00-06:00");
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });

  const card = page.locator(".fd-ladder");
  await expect(card.locator("li", { hasText: "Hips" }).locator(".fd-rung")).toContainText("2 ·");
  const retest = card.getByRole("button", { name: /^Retest now/ });
  await expect(retest).toHaveText("Retest now · pain map");
  await retest.click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("group", { name: "Knees pain" }).getByRole("button", { name: "4 out of 10" })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "No pain anywhere" }).click();
  await expect(dialog.getByRole("group", { name: "Knees pain" }).getByRole("button", { name: "0 out of 10" })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Next" }).click();
  await dialog.getByRole("button", { name: "Save retest" }).click();

  await expect(card.locator("li", { hasText: "Hips" }).locator(".fd-rung")).toHaveText("3 · Build");
  await expect(card.getByText(/0 checks/)).toHaveCount(0);
});
