import { describe, expect, it } from "vitest";
import type { LogEntry } from "../data/model";
import { postureWarmup, withPostureWarmup, WARMUP_DRILLS } from "./postureWarmup";
import type { Workout } from "./workout";

const log = (date: string, view: string, findings: { key: string; label: string; severity: "ok" | "mild" | "notable"; value?: string }[]) =>
  ({ id: `${date}-${view}`, date, createdAt: `${date}T10:00:00Z`, kind: "posture", title: "", posture: { view, source: "device", findings: findings.map((f) => ({ value: "1°", detail: "", ...f })) } }) as unknown as LogEntry;

describe("posture warm-up", () => {
  it("nothing flagged → no warm-up", () => {
    expect(postureWarmup([log("2026-12-01", "front", [{ key: "shoulderTilt", label: "Shoulder height", severity: "ok" }])], "2026-12-09")).toBeNull();
  });
  it("work-on-this lines first, one drill each, no repeats, at most three", () => {
    const logs = [
      log("2026-12-04", "front", [
        { key: "shoulderTilt", label: "Shoulder height", severity: "mild" },
        { key: "lateralShift", label: "Weight shift", severity: "notable" },
        { key: "kneeIn", label: "Right knee", severity: "notable" },
      ]),
      log("2026-12-04", "side", [{ key: "forwardHead", label: "Head position", severity: "mild" }, { key: "hipsForward", label: "Hip position", severity: "mild" }]),
    ];
    const w = postureWarmup(logs, "2026-12-09")!;
    expect(w.drills).toHaveLength(WARMUP_DRILLS);
    expect(w.drills[0].forLabel).toBe("Weight shift");
    expect(w.drills[0].name).toBe("Split squats");
    // Knee-in's first drill is banded bridges (split squats already taken by weight shift).
    expect(w.drills[1].name).toBe("Banded glute bridges");
    expect(new Set(w.drills.map((d) => d.id)).size).toBe(3);
    expect(w.from).toBe("2026-12-04");
    expect(w.recheck).toBe(false);
  });
  it("only the latest check of each view counts, and old checks ask for a re-check", () => {
    const logs = [
      log("2026-09-01", "front", [{ key: "headTilt", label: "Head tilt", severity: "notable" }]),
      log("2026-10-01", "front", [{ key: "hipTilt", label: "Hip height", severity: "mild" }]),
    ];
    const w = postureWarmup(logs, "2026-12-09")!;
    expect(w.drills.map((d) => d.forLabel)).toEqual(["Hip height"]);
    expect(w.recheck).toBe(true);
  });
  it("adds the drills first in the warm-up, once", () => {
    const wk: Workout = { id: "w", itemId: "i", date: "2026-12-09", title: "Pull", area: "pull", status: "active", startedAt: "", blocks: [{ type: "step", id: "s1", name: "Jog", section: "warmup", done: false }] };
    const warm = postureWarmup([log("2026-12-04", "side", [{ key: "forwardHead", label: "Head position", severity: "mild" }])], "2026-12-09");
    const a = withPostureWarmup(wk, warm);
    expect(a.blocks[0]).toMatchObject({ type: "step", name: "Posture: Chin tucks", target: "2 × 10, 3 s hold", section: "warmup" });
    expect(a.blocks).toHaveLength(2);
    expect(withPostureWarmup(a, warm).blocks).toHaveLength(2);
    expect(withPostureWarmup(wk, null)).toBe(wk);
  });
});
