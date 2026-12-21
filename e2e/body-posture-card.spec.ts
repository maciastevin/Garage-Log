import { expect, test } from "@playwright/test";
import { seed, settings } from "./seed";

// Page review (Dec 17), Body fix 1, on the 14-day clock Tevin chose (Dec 21).
const ITEMS = ["overhead", "behind", "wrists", "push", "pull", "hamstrings", "hipflexors", "hipswide", "deepsquat", "squat", "hinge", "lunge", "ankle"];
const scores = Object.fromEntries(ITEMS.map((id) => [id, id === "deepsquat" ? 1 : 3]));
const w = (d: string) => ({ id: `w${d}`, date: d, kind: "weigh-in", createdAt: `${d}T06:00:00Z`, source: "app", weightLb: 190, bodyFatPct: 16 });
const logs = {
  s: { id: "s", date: "2026-12-01", kind: "screen", createdAt: "2026-12-01T08:00:00Z", source: "app", screen: { scores, pain: {} } },
  f: { id: "f", date: "2026-12-04", kind: "posture", createdAt: "2026-12-04T08:00:00Z", source: "app", posture: { view: "front", source: "device", findings: [
    { key: "hipTilt", label: "Hips level", severity: "mild", value: "5.4°", detail: "" },
    { key: "lateralShift", label: "Weight shift", severity: "mild", value: "7%", detail: "" }] } },
  t: { id: "t", date: "2026-12-12", kind: "posture", createdAt: "2026-12-12T08:00:00Z", source: "app", posture: { view: "feet", source: "you", findings: [{ key: "archLow", label: "Arches", severity: "ok", value: "hold", detail: "" }] } },
  ...Object.fromEntries(["2026-12-08", "2026-12-10", "2026-12-12", "2026-12-13"].map((d) => [`w${d}`, w(d)])),
};

test("Body's posture card: Dec 4 hip rows with their rung, Next check Dec 18, above photos, one amber button", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { settings, logs }, "2026-12-14T09:00:00-06:00");
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.locator(".menu-btn").click();
  await page.locator(".menu-item", { hasText: "Body" }).click();
  const body = page.getByRole("dialog", { name: "Body" });
  const card = body.locator(".posture-card");
  const rows = card.locator(".posture-rows li");
  await expect(rows.filter({ hasText: "Hips level 5.4° mild" })).toContainText("Hips and legs · Correct");
  await expect(rows.filter({ hasText: "Weight shift 7% mild" })).toContainText("Hips and legs · Correct");
  await expect(rows.filter({ hasText: "feet" })).toContainText("Nothing stood out");
  await expect(card).toContainText("Next check Dec 18");
  const cardY = (await card.boundingBox())!.y;
  const photosY = (await body.locator("article.card", { hasText: "Progress photos" }).boundingBox())!.y;
  expect(cardY).toBeLessThan(photosY);
  await expect(body.locator(".primary")).toHaveCount(1);
  await expect(body.locator(".primary")).toHaveText("Check my posture");
});
