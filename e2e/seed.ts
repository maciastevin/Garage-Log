import type { Page } from "@playwright/test";
import { RELEASES } from "../src/data/changelog";

/** Seed the app's local storage (the same shape the app writes when it runs outside Claude). */
export async function seed(page: Page, data: Record<string, Record<string, object>>, now = "2026-12-07T09:00:00-06:00") {
  await page.clock.install({ time: new Date(now) });
  await page.addInitScript(([d, seen]) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.clear();
    localStorage.setItem("garage-log:seen-release", seen);
    for (const [k, v] of Object.entries(d)) localStorage.setItem(`garage-log:v2:${k}`, JSON.stringify(v));
  }, [data, RELEASES[0].id] as const);
}

export const settings = { app: { id: "app", weightUnit: "lb", distanceUnit: "mi", cycleStart: "2027-05-16", restSound: false, targets: { kcal: 2200, proteinG: 190 } } };

export const legDay = {
  legs: {
    id: "legs", kind: "session", title: "Legs (gym)", area: "Strength", start: "2026-12-07", end: "2026-12-07", status: "todo", owner: "me", detail: "", results: "",
    exercises: ["hack"],
    steps: [{ id: "w1", name: "Leg swings", section: "warmup", target: "10/side" }, { id: "f1", name: "Calf raises", section: "finish", target: "3 × 15" }],
  },
};

export const hack = { hack: { id: "hack", name: "Hack squat", movement: "legs", state: { method: "two-set", weightKg: 104.33, incrementKg: 2.27 } } };
