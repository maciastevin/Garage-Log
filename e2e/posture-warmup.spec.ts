import { expect, test } from "@playwright/test";
import { legDay, hack, seed, settings } from "./seed";

const check = {
  p1: {
    id: "p1", date: "2026-12-04", createdAt: "2026-12-04T10:00:00Z", kind: "posture", title: "Posture check · side", note: "",
    posture: { view: "side", source: "device", findings: [{ key: "forwardHead", label: "Head position", severity: "mild", value: "14°", detail: "Your head sits forward of your shoulders." }] },
  },
};

test("Posture warm-up: Plan shows it, the switch adds it to the start of the workout", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await seed(page, { settings, items: legDay, exercises: hack, logs: check });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Plan", exact: true }).click();
  const card = page.locator(".posture-warm");
  await expect(card).toContainText("Chin tucks");
  await expect(card).toContainText("For head position.");
  await card.getByLabel("Start every workout with these").check();
  await expect(card).toContainText("They're added first in the warm-up");
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await page.getByRole("button", { name: "Start workout" }).click();
  const warm = page.locator(".workout-body section").first();
  await expect(warm).toContainText("Posture: Chin tucks");
  await expect(warm).toContainText("Leg swings");
});
