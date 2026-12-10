import { describe, expect, it } from "vitest";
import { analyzePosture, BIG_TOE_OFFSET_DEG, CHIN_UP, HIP_TILT_CAPPED, LEVEL_CAPPED, LEVEL_UNKNOWN, rotatePoint, bodyFromLandmarks, DRILLS, feetFindings, FOOT_LENGTH_RATIO, limitText, priorities, rotateBody, TOE_DEPTH_SHARE, type Body, type Pt } from "./posture";

const p = (x: number, y: number, v = 1): Pt => ({ x, y, v });

/** Front view, person facing the camera: their left side is on image right (+x). ~1000 px tall. */
function front(over: Partial<Body> = {}): Body {
  return {
    nose: p(500, 100), lEar: p(530, 95), rEar: p(470, 95),
    lShoulder: p(600, 200), rShoulder: p(400, 200), lHip: p(560, 500), rHip: p(440, 500),
    lKnee: p(560, 750), rKnee: p(440, 750), lAnkle: p(560, 1000), rAnkle: p(440, 1000),
    ...over,
  };
}

/** Side view facing +x (nose ahead of ear), left side toward the camera, everything stacked. */
function side(over: Partial<Body> = {}): Body {
  return {
    nose: p(540, 100), lEar: p(500, 100), rEar: p(500, 100, 0.2),
    lShoulder: p(500, 220), rShoulder: p(505, 220, 0.2), lHip: p(500, 520), rHip: p(505, 520, 0.2),
    lKnee: p(505, 760), rKnee: p(505, 760, 0.2), lAnkle: p(495, 1000), rAnkle: p(495, 1000, 0.2),
    lHeel: p(470, 1010), lFoot: p(600, 1010),
    ...over,
  };
}

const find = (r: ReturnType<typeof analyzePosture>, key: string) => r.findings.find((f) => f.key === key);

describe("posture: front view", () => {
  it("a level, centred stance has nothing to work on", () => {
    const r = analyzePosture(front(), "front");
    expect(r.warnings).toEqual([]);
    expect(priorities([r])).toEqual([]);
    expect(find(r, "shoulderTilt")?.detail).toBe("Shoulders sit level.");
  });
  it("finds a low left shoulder and grades it", () => {
    const r = analyzePosture(front({ lShoulder: p(600, 215) }), "front"); // 15 px over 200 px ≈ 4.3°
    const f = find(r, "shoulderTilt")!;
    expect(f.severity).toBe("notable");
    expect(f.detail).toBe("Your left shoulder sits lower.");
  });
  it("names the high hip", () => {
    const f = find(analyzePosture(front({ rHip: p(440, 495) }), "front"), "hipTilt")!; // right hip higher by 5 px over 120 px ≈ 2.4°
    expect(f.severity).toBe("mild");
    expect(f.detail).toBe("Your right hip sits higher.");
  });
  it("finds a shift toward one foot", () => {
    const f = find(analyzePosture(front({ lShoulder: p(640, 200), rShoulder: p(440, 200) }), "front"), "lateralShift")!;
    expect(f.value).toBe("20%");
    expect(f.severity).toBe("notable");
    expect(f.detail).toMatch(/^Your upper body sits over your left foot/);
  });
  it("a lunge or wide stance isn't graded, it asks for a retake", () => {
    const r = analyzePosture(front({ lKnee: p(700, 750), lAnkle: p(640, 1000), rAnkle: p(200, 1000), rKnee: p(300, 760) }), "front");
    expect(r.findings).toEqual([]);
    expect(r.warnings[0]).toMatch(/relaxed standing pose/);
  });
  it("tells knees in from knees out", () => {
    expect(find(analyzePosture(front({ lKnee: p(520, 750) }), "front"), "kneeIn")?.label).toBe("Left knee");
    expect(find(analyzePosture(front({ rKnee: p(400, 750) }), "front"), "kneeOut")?.label).toBe("Right knee");
  });
  it("warns about hidden feet instead of guessing", () => {
    expect(analyzePosture(front({ lAnkle: p(560, 1000, 0.1) }), "front").warnings[0]).toMatch(/cut off or hidden/);
  });
  it("back view skips the head tilt (ears hidden behind hair)", () => {
    expect(find(analyzePosture(front(), "back"), "headTilt")).toBeUndefined();
  });
});

describe("posture: side view", () => {
  it("a stacked stance passes", () => {
    const r = analyzePosture(side(), "side");
    expect(r.warnings).toEqual([]);
    expect(priorities([r])).toEqual([]);
  });
  it("forward head and rounded shoulders", () => {
    const r = analyzePosture(side({ lEar: p(620, 110), nose: p(660, 110), lShoulder: p(530, 220) }), "side");
    expect(find(r, "forwardHead")?.severity).toBe("notable");
    expect(find(r, "roundedShoulders")?.severity).toBe("mild");
    expect(find(r, "hipsForward")?.severity).toBe("ok");
  });
  it("hips pushed forward (sway)", () => {
    const f = find(analyzePosture(side({ lHip: p(560, 520) }), "side"), "hipsForward")!;
    expect(f.severity).toBe("notable");
    expect(f.detail).toMatch(/sway/);
  });
  it("works facing the other way", () => {
    const mirror = (b: Body): Body => Object.fromEntries(Object.entries(b).map(([k, q]) => [k, { ...q, x: 1000 - q.x }])) as unknown as Body;
    const r = analyzePosture(mirror(side({ lEar: p(560, 110), nose: p(600, 110) })), "side");
    expect(find(r, "forwardHead")?.severity).toBe("notable");
  });
  it("knees locked back", () => {
    const f = find(analyzePosture(side({ lKnee: p(470, 760) }), "side"), "kneeHyperextension")!;
    expect(f.severity).not.toBe("ok");
  });
  it("turned toward the camera is a warning", () => {
    expect(analyzePosture(side({ rShoulder: p(620, 220) }), "side").warnings.join(" ")).toMatch(/side-on/);
  });
});

describe("posture: phone tilt (roll read from the background)", () => {
  it("a level body photographed with the phone rolled 3° reads level, and says it corrected", () => {
    const r = analyzePosture(rotateBody(front(), -3), "front", 3);
    expect(r.cameraTilt).toBe(3);
    expect(find(r, "shoulderTilt")?.severity).toBe("ok");
    expect(find(r, "hipTilt")?.severity).toBe("ok");
    expect(r.warnings).toEqual([]);
  });
  it("a real low shoulder survives the correction", () => {
    const r = analyzePosture(rotateBody(front({ lShoulder: p(600, 215) }), 4), "front", -4);
    expect(find(r, "shoulderTilt")?.detail).toBe("Your left shoulder sits lower.");
    expect(find(r, "shoulderTilt")?.value).toBe("4.3°");
  });
  it("too much tilt asks for a retake", () => {
    const r = analyzePosture(rotateBody(front(), 10), "front", -10);
    expect(r.cameraTilt).toBe(0);
    expect(r.findings).toEqual([]);
    expect(r.warnings[0]).toMatch(/tilted about 10°/);
  });
  it("the floor line no longer levels: staggered heels don't tip a level body (Dec 9 photo test)", () => {
    const staggered = front({ lHeel: p(560, 1040), rHeel: p(440, 1010), lFoot: p(570, 1060), rFoot: p(430, 1030) });
    const r = analyzePosture(staggered, "front", 0);
    expect(r.cameraTilt).toBe(0);
    expect(find(r, "shoulderTilt")?.severity).toBe("ok");
    expect(find(r, "lateralShift")?.value).toBe("0%");
  });
  it("hip tilt is never rated worse than slightly off: the hip points follow the upper body (generated-people test)", () => {
    const f = find(analyzePosture(front({ rHip: p(440, 488) }), "front", 0), "hipTilt")!; // ≈ 5.7°
    expect(f.severity).toBe("mild");
    expect(f.detail).toContain(HIP_TILT_CAPPED);
  });
  it("level unknown: lines that tip with the phone are rated no worse than slightly off", () => {
    const tilted = front({ rShoulder: p(400, 215) }); // right shoulder 15 px lower over 200 px ≈ 4.3°
    expect(find(analyzePosture(tilted, "front", 0), "shoulderTilt")?.severity).toBe("notable");
    const f = find(analyzePosture(tilted, "front", null), "shoulderTilt")!;
    expect(f.severity).toBe("mild");
    expect(f.detail).toContain(LEVEL_CAPPED);
    expect(find(analyzePosture(tilted, "front"), "shoulderTilt")?.severity).toBe("notable"); // not looked for (Claude's joints, tests)
  });
  it("no background edges: measured as taken, with a note", () => {
    const r = analyzePosture(front(), "front", null);
    expect(find(r, "shoulderTilt")?.severity).toBe("ok");
    expect(r.warnings).toContain(LEVEL_UNKNOWN);
  });
  it("side view is levelled by the same roll", () => {
    const r = analyzePosture(rotateBody(side(), 5), "side", -5);
    expect(r.cameraTilt).toBe(5);
    expect(find(r, "forwardHead")?.severity).toBe("ok");
  });
  it("a raised chin in a front photo is a warning", () => {
    expect(analyzePosture(front({ nose: p(500, 80) }), "front", 0).warnings).toContain(CHIN_UP);
    expect(analyzePosture(front(), "front", 0).warnings).not.toContain(CHIN_UP);
  });
});

describe("posture: limits", () => {
  it("a 1.7° hip tilt is flagged (it passed under the first, looser limits)", () => {
    const f = find(analyzePosture(front({ rHip: p(440, 496.4) }), "front"), "hipTilt")!; // 3.6 px over 120 px ≈ 1.7°
    expect(f.value).toBe("1.7°");
    expect(f.severity).toBe("mild");
  });
  it("each finding says where OK ends", () => {
    expect(limitText("hipTilt")).toBe("OK under 1.5°");
    expect(limitText("kneeIn")).toBe("OK under 4°");
    expect(limitText("hipsForward")).toBe("OK under 1.5%");
  });
});

describe("posture: plumbing", () => {
  it("maps MediaPipe's 33 landmarks to pixels", () => {
    const lm = Array.from({ length: 33 }, (_, i) => ({ x: i / 100, y: 0.5, visibility: 0.9 }));
    const b = bodyFromLandmarks(lm, 1000, 2000)!;
    expect(b.lShoulder).toEqual({ x: 110, y: 1000, v: 0.9 });
    expect(bodyFromLandmarks(lm.slice(0, 10), 10, 10)).toBeNull();
  });
  it("every finding has drills", () => {
    for (const d of Object.values(DRILLS)) expect(d.drills.length).toBeGreaterThan(1);
  });
  it("puts notable before mild", () => {
    const r = analyzePosture(front({ lShoulder: p(600, 215), rHip: p(440, 494) }), "front");
    expect(priorities([r]).map((f) => f.severity)).toEqual(["notable", "mild"]);
  });
});

describe("posture: feet", () => {
  /** Where the big toe shows in a front photo for a foot turned `out` degrees (true angle of the heel → second-toe line). */
  const toeX = (heelX: number, out: number, outwardPlusX: boolean, view: "front" | "back" = "front") => {
    const len = 800 * FOOT_LENGTH_RATIO;
    const real = heelX + (outwardPlusX ? 1 : -1) * len * Math.sin(((out - BIG_TOE_OFFSET_DEG) * Math.PI) / 180);
    const mag = view === "front" ? 1 / (1 - TOE_DEPTH_SHARE) : 1 / (1 + TOE_DEPTH_SHARE);
    return 500 + (real - 500) * mag;
  };
  const withFeet = (l: number, r: number, view: "front" | "back" = "front") =>
    front({ lHeel: p(560, 1030), rHeel: p(440, 1030), lFoot: p(toeX(560, l, true, view), 1040), rFoot: p(toeX(440, r, false, view), 1040) });

  it("measures how far each foot turns out, allowing for the big toe and the camera's perspective", () => {
    const r = analyzePosture(withFeet(30, 8), "front");
    const left = r.findings.find((f) => f.label === "Left foot")!, right = r.findings.find((f) => f.label === "Right foot")!;
    expect(left.key).toBe("footOut");
    expect(left.severity).toBe("notable");
    expect(parseFloat(left.value)).toBeCloseTo(30, 0);
    expect(left.detail).toBe("Your left foot turns out.");
    expect(right.severity).toBe("ok");
    expect(parseFloat(right.value)).toBeCloseTo(8, 0);
  });
  it("a foot turned in is its own finding; the back view reads the same feet the same", () => {
    const r = analyzePosture(withFeet(10, -12), "front");
    const right = r.findings.find((f) => f.label === "Right foot")!;
    expect(right.key).toBe("footIn");
    expect(right.severity).toBe("notable");
    const back = analyzePosture(withFeet(22, 8, "back"), "back");
    expect(back.findings.find((f) => f.label === "Left foot")!.severity).toBe("mild");
  });
  it("no heel or toe points (Claude-placed joints): no foot rows", () => {
    expect(analyzePosture(front(), "front").findings.some((f) => f.key === "footOut")).toBe(false);
  });
  it("feet check: grades the arch and heel rating per foot", () => {
    const f = feetFindings({ left: { arch: "flat", heel: "in" }, right: { arch: "neutral", heel: "straight" } });
    expect(f[0]).toMatchObject({ key: "archLow", label: "Left arch", severity: "notable" });
    expect(f[1]).toMatchObject({ label: "Right arch", severity: "ok" });
    expect(feetFindings({ left: { arch: "low", heel: "straight" }, right: { arch: "high", heel: "out" } }).map((x) => [x.key, x.severity])).toEqual([["archLow", "mild"], ["archHigh", "notable"]]);
    expect(feetFindings({ left: { arch: "neutral", heel: "in" }, right: { arch: "neutral", heel: "out" } }).map((x) => [x.key, x.severity])).toEqual([["archLow", "mild"], ["archHigh", "mild"]]);
    for (const k of ["archLow", "archHigh", "footOut", "footIn"] as const) expect(DRILLS[k].drills.length).toBeGreaterThan(2);
    expect(limitText("footOut")).toMatch(/18/);
  });
});

describe("posture: lines on a tilted photo", () => {
  it("rotatePoint undoes rotateBody", () => {
    const b = front();
    const turned = rotateBody(b, 4);
    const cx = (b.lAnkle.x + b.rAnkle.x) / 2, cy = (b.lAnkle.y + b.rAnkle.y) / 2;
    const back = rotatePoint(turned.nose, 4, cx, cy);
    expect(back.x).toBeCloseTo(b.nose.x, 6);
    expect(back.y).toBeCloseTo(b.nose.y, 6);
  });
  it("the plumb line follows the tilted photo, not the levelled body", () => {
    const tilted = rotateBody(front(), -4);
    const r = analyzePosture(tilted, "front", 4);
    expect(r.cameraTilt).toBeCloseTo(4, 0);
    const plumb = r.guides.find((g) => g.kind === "plumb")!;
    const lean = (Math.atan2(plumb.b.x - plumb.a.x, plumb.a.y - plumb.b.y) * 180) / Math.PI;
    expect(Math.abs(lean)).toBeCloseTo(4, 0);
  });
});
