import { describe, expect, it } from "vitest";
import type { LogEntry } from "../data/model";
import { checkDays, compareMoments, compareSummary, compareText, lerpPoints, magnitude, momentAt, momentWorlds, sideOf, unmeasured } from "./compare";

type F = { key: string; label: string; severity: "ok" | "mild" | "notable"; value: string; detail?: string };
let n = 0;
const check = (date: string, view: "front" | "side" | "back" | "feet", findings: F[], world?: number[]): LogEntry =>
  ({ id: `p${++n}`, date, createdAt: `${date}T12:00:${String(n).padStart(2, "0")}Z`, kind: "posture", title: "Posture check",
     posture: { view, source: "device", findings: findings.map((f) => ({ detail: "", ...f })), world } }) as unknown as LogEntry;

const logs = [
  check("2026-11-01", "front", [{ key: "hipTilt", label: "Hip height", severity: "notable", value: "3.4°" }, { key: "shoulderTilt", label: "Shoulder height", severity: "ok", value: "0.8°" }, { key: "footOut", label: "Right foot", severity: "mild", value: "22° out" }], [1]),
  check("2026-11-03", "side", [{ key: "forwardHead", label: "Head position", severity: "mild", value: "14°" }], [2]),
  check("2026-11-03", "feet", [{ key: "archLow", label: "Left arch", severity: "notable", value: "flat arch, heel leans in" }]),
  check("2026-12-01", "front", [{ key: "hipTilt", label: "Hip height", severity: "mild", value: "2.1°" }, { key: "shoulderTilt", label: "Shoulder height", severity: "ok", value: "1.2°" }, { key: "footOut", label: "Right foot", severity: "ok", value: "15° out" }], [3]),
  check("2026-12-02", "side", [{ key: "forwardHead", label: "Head position", severity: "mild", value: "16.5°" }], [4]),
  check("2026-12-02", "feet", [{ key: "archLow", label: "Left arch", severity: "mild", value: "low arch, heel straight" }]),
];

describe("before and after", () => {
  it("a moment takes the latest check of each view up to that day", () => {
    expect(checkDays(logs)).toEqual(["2026-12-02", "2026-12-01", "2026-11-03", "2026-11-01"]);
    const m = momentAt(logs, "2026-12-01");
    expect(m.views.front?.date).toBe("2026-12-01");
    expect(m.views.side?.date).toBe("2026-11-03");
    expect(momentWorlds(m)).toEqual({ front: [3], side: [2] });
  });
  it("reads values: numbers, and feet ratings by how far from normal", () => {
    expect(magnitude("3.4°")).toBe(3.4);
    expect(magnitude("22° out")).toBe(22);
    expect(magnitude("flat arch, heel leans in")).toBe(4);
    expect(magnitude("normal arch, heel straight")).toBe(0);
  });
  it("severity moves decide first; then size past the photo's noise floor", () => {
    const rows = compareMoments(momentAt(logs, "2026-11-03"), momentAt(logs, "2026-12-02"));
    const by = (l: string) => rows.find((r) => r.label === l)!;
    expect(by("Hip height")).toMatchObject({ change: "better", delta: -1.3, unit: "°" });
    expect(by("Right foot").change).toBe("better"); // mild → ok
    expect(by("Shoulder height").change).toBe("same"); // 0.4° is noise
    expect(by("Head position")).toMatchObject({ change: "worse", delta: 2.5 });
    expect(by("Left arch").change).toBe("better");
    expect(compareSummary(rows)).toBe("3 better, 1 worse, 1 about the same");
    expect(rows[0].change).toBe("better");
  });
  it("a view not retaken since is left out; a new problem shows as new", () => {
    const later = [...logs, check("2026-12-03", "front", [{ key: "hipTilt", label: "Hip height", severity: "ok", value: "0.9°" }, { key: "kneeIn", label: "Left knee", severity: "mild", value: "5°" }])];
    const rows = compareMoments(momentAt(later, "2026-12-02"), momentAt(later, "2026-12-03"));
    expect(rows.every((r) => r.view === "front")).toBe(true);
    expect(rows.find((r) => r.label === "Left knee")!.change).toBe("new");
    expect(rows.find((r) => r.label === "Hip height")!.change).toBe("better");
  });
  it("shares a plain summary, skipping rows that stayed fine", () => {
    const rows = compareMoments(momentAt(logs, "2026-11-03"), momentAt(logs, "2026-12-02"));
    const t = compareText(momentAt(logs, "2026-11-03"), momentAt(logs, "2026-12-02"), rows, (d) => d);
    expect(t).toMatch(/^Posture: 2026-11-03 → 2026-12-02/);
    expect(t).toContain("- Hip height (front): 3.4° → 2.1°, better");
    expect(t).not.toContain("Shoulder height");
  });
  it("blends two figures", () => {
    expect(lerpPoints([[0, 0, 0]], [[2, 4, -2]], 0.5)).toEqual([[1, 2, -1]]);
  });
  it("a view on only one date is listed as not measured, outside the counts", () => {
    const before = momentAt(logs, "2026-11-01"), after = momentAt(logs, "2026-12-02");
    const rows = compareMoments(before, after);
    expect(rows.filter((r) => r.view === "side").every((r) => r.change === "unmeasured")).toBe(true);
    expect(compareSummary(rows)).not.toMatch(/same.*(side|feet)/);
    expect(unmeasured(before, after)).toEqual([{ date: "2026-11-01", views: ["side", "feet"] }]);
    expect(compareText(before, after, rows, (d) => d)).toContain("Not measured on 2026-11-01: side, feet");
  });
  it("a same-size finding on the other side of the line counts as a change", () => {
    expect(sideOf("12° out")).toBe("out");
    const flip = [
      check("2026-10-01", "front", [{ key: "footOut", label: "Left foot", severity: "mild", value: "18° out" }]),
      check("2026-10-08", "front", [{ key: "footOut", label: "Left foot", severity: "mild", value: "18° in" }]),
    ];
    const rows = compareMoments(momentAt(flip, "2026-10-01"), momentAt(flip, "2026-10-08"));
    expect(rows[0].change).toBe("flipped");
    expect(compareSummary(rows)).toBe("1 switched side");
  });
});

describe("neck angle compare (moved from neck.test.ts, Dec 11 2026)", () => {
  it("before and after: a bigger neck angle is better", () => {
    const check = (date: string, value: string) => ({ id: date, date, createdAt: `${date}T10:00:00Z`, kind: "posture", title: "", posture: { view: "side", source: "device", findings: [{ key: "cva", label: "Head position (neck angle)", severity: "mild", value, detail: "" }] } }) as never;
    const rows = compareMoments({ date: "2026-12-01", views: { side: { date: "2026-12-01", posture: (check("2026-12-01", "46°") as { posture: never }).posture } } }, { date: "2026-12-20", views: { side: { date: "2026-12-20", posture: (check("2026-12-20", "48.5°") as { posture: never }).posture } } });
    expect(rows[0].change).toBe("better");
  });
});
