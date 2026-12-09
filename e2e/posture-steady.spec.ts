import { expect, test, type Page } from "@playwright/test";
import { seed, settings } from "./seed";

/** Front-view joints in photo pixels (the fixture is 1000 × 667); dx moves the shoulders sideways. */
function front(dx: number) {
  const p = (x: number, y: number) => ({ x, y, v: 1 });
  return {
    source: "device", world: null, image: null,
    body: {
      nose: p(500, 60), lEar: p(518, 57), rEar: p(482, 57),
      lShoulder: p(560 + dx, 120), rShoulder: p(440 + dx, 120), lHip: p(536, 300), rHip: p(464, 300),
      lKnee: p(536, 450), rKnee: p(464, 450), lAnkle: p(536, 600), rAnkle: p(464, 600),
    },
  };
}

async function shoot(page: Page, dx: number) {
  await page.evaluate((j) => { (globalThis as unknown as { __glPoseStub: unknown[] }).__glPoseStub = [j]; }, front(dx));
  await page.locator('input[type="file"]:not([capture])').setInputFiles("e2e/fixtures/photo.jpg");
}

test("Posture check: three photos keep the middle reading; last check and aligned layers", async ({ page }) => {
  page.setDefaultTimeout(8000);
  await seed(page, { settings });
  await page.goto("/");
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.locator(".menu-btn").click();
  await page.locator(".menu-item", { hasText: "Posture check" }).click();
  const dlg = page.getByRole("dialog", { name: "Posture check" });
  await dlg.getByRole("button", { name: "Front" }).click();
  await dlg.getByRole("button", { name: "Open camera" }).click();
  await shoot(page, 1.2);
  await expect(page.locator(".posture-steady")).toContainText("Steady reading · photo 1 of 3");
  await page.getByRole("button", { name: "Take photo 2" }).click();
  await shoot(page, 10.8);
  await page.getByRole("button", { name: "Take photo 3" }).click();
  await shoot(page, 20.4);
  // 1%, 9%, 17%: the middle one is kept and the disagreement is said plainly
  const row = page.locator(".posture-finding", { hasText: "Weight shift" });
  await expect(row.locator(".mono")).toContainText("9%");
  await expect(page.locator(".posture-steady-ok")).toHaveCount(0);
  await expect(page.locator(".posture-steady.varied")).toContainText("Weight shift read 1%, 9% and 17%");
  await expect(page.getByText("Showing photo 2 of 3")).toBeVisible();
  // aligned figure draws on the photo; no last check yet
  await expect(page.getByRole("button", { name: /^Last check/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Show aligned" }).click();
  await expect(page.locator(".pl-aligned")).toHaveCount(9);
  await page.waitForTimeout(1300);
  await page.locator(".posture-figure").screenshot({ path: "test-results/posture-aligned.png" });
  await page.locator(".posture-steady").screenshot({ path: "test-results/posture-steady-card.png" });
  await page.getByRole("button", { name: "Save this check" }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  const saved = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("garage-log:v2:logs")!)) as { posture?: { shots?: number; findings: { label: string; value: string; spread?: number }[] } }[]);
  const pc = saved.find((l) => l.posture)!.posture!;
  expect(pc.shots).toBe(3);
  expect(pc.findings.find((f) => f.label === "Weight shift")).toMatchObject({ value: "9%", spread: 16 });
  await page.screenshot({ path: "test-results/posture-steady.png", fullPage: false });
});
