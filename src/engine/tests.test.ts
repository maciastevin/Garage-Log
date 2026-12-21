import { describe, expect, it } from "vitest";
import type { LogEntry } from "../data/model";
import { ladder, SCREEN_ITEMS, type ScreenScore } from "./foundation";
import type { Exercise } from "./types";
import {
  QUALITY_TESTS, cooperVo2, ffmi, sideGap, painFreeDays, qualityResults, testById, testLocked, testResult, testSummary, testLogLine,
} from "./tests";

let n = 0;
const log = (date: string, p: Partial<LogEntry>): LogEntry => ({ id: `l${n++}`, date, createdAt: `${date}T08:00:0${n % 10}Z`, source: "app", kind: "benchmark", ...p });
const result = (id: string, date: string, value: number, test?: LogEntry["test"]) => log(date, { benchmarkId: id, value, test });
const all = (v: ScreenScore) => Object.fromEntries(SCREEN_ITEMS.map((i) => [i.id, v])) as Record<string, ScreenScore>;

describe("quality tests", () => {
  it("covers all ten qualities, with the 3-day split", () => {
    expect(new Set(QUALITY_TESTS.map((t) => t.quality)).size).toBe(10);
    expect(QUALITY_TESTS.filter((t) => t.day === 3).map((t) => t.id)).toEqual(["t-cooper"]);
  });

  it("Cooper distance gives VO2 max", () => {
    expect(cooperVo2(2560)).toBe(45.9);
    expect(cooperVo2(2742)).toBe(50);
  });

  it("normalised FFMI from weight, body fat and height", () => {
    expect(ffmi(185, 15, 71)).toBe(21.9);
    expect(ffmi(185, null, 71)).toBeNull();
    expect(ffmi(185, 15, undefined)).toBeNull();
  });

  it("latest vs previous, signed so positive is better, and the target", () => {
    const logs = [result("t-pullups-max", "2027-01-05", 10), result("t-pullups-max", "2027-02-16", 12)];
    const r = testResult(testById("t-pullups-max")!, { logs, today: "2027-02-20" });
    expect(r).toMatchObject({ value: 12, previous: 10, change: 2, text: "12 pull-ups", targetLine: "goal 15+", metTarget: false });
    const s = testResult(testById("t-sprint-40")!, { logs: [result("t-sprint-40", "2027-01-04", 6.4), result("t-sprint-40", "2027-02-15", 6.1)], today: "2027-02-20" });
    expect(s.change).toBe(0.3);
  });

  it("broad jump target is your height; 60 s all-out reads heart-rate recovery", () => {
    const j = testResult(testById("t-broad-jump")!, { logs: [result("t-broad-jump", "2027-01-04", 2.21)], today: "2027-01-05", heightIn: 71 });
    expect(j.targetLine).toBe("≈ height 1.8 m");
    expect(j.metTarget).toBe(true);
    const a = testResult(testById("t-allout-60")!, { logs: [result("t-allout-60", "2027-01-04", 410, { conditions: [], hrEnd: 178, hr1: 146 })], today: "2027-01-05" });
    expect(a.text).toBe("410 m · HR −32 at 1 min");
    expect(a.metTarget).toBe(true);
  });

  it("mobility comes from the screen; FFMI from weigh-ins", () => {
    const logs: LogEntry[] = [
      log("2027-01-05", { kind: "screen", screen: { scores: { ...all(3), hamstrings: 1, ankle: 0 } } }),
      ...[1, 2, 3].map((d) => log(`2027-01-0${d}`, { kind: "weigh-in", weightLb: 185, bodyFatPct: 15 })),
    ];
    const l = ladder(logs, "2027-01-06");
    const rs = qualityResults({ logs, today: "2027-01-06", heightIn: 71, ladder: l });
    expect(rs).toHaveLength(10);
    expect(rs.find((r) => r.test.quality === "mobility")!.text).toBe("19 / 24");
    expect(rs.find((r) => r.test.quality === "hypertrophy")!.text).toBe("FFMI 21.9");
  });

  it("tests that load an area at Correct wait", () => {
    const logs = [log("2027-01-05", { kind: "screen", screen: { scores: { ...all(3), deepsquat: 1 } } })];
    const l = ladder(logs, "2027-01-06");
    expect(testLocked(testById("t-broad-jump")!, l)).toBe("Waits until hips and legs passes the retest");
    expect(testLocked(testById("t-cooper")!, l)).toBeNull();
    expect(testLocked(testById("t-pullups-max")!, l)).toBeNull();
  });

  it("counts pain-free days from readiness checks", () => {
    const r = (date: string, pain: "none" | "niggle") => log(date, { kind: "readiness", readiness: { feel: "good", pain } as LogEntry["readiness"] });
    expect(painFreeDays([r("2027-01-01", "none"), r("2027-01-02", "niggle"), r("2027-01-03", "none"), r("2026-11-01", "none")], "2027-01-05")).toEqual({ free: 2, checked: 3 });
  });

  it("summarises a test for Log", () => {
    expect(testSummary(result("t-cooper", "2027-01-08", 2560))).toBe("12-minute run (Cooper): VO2 max ≈ 45.9 · 2560 m");
  });

  it("shuttle keeps both directions and flags a side gap", () => {
    const r = testResult(testById("t-shuttle-5105")!, { logs: [result("t-shuttle-5105", "2027-01-08", 5.3, { conditions: [], left: 5.3, right: 5.6 })], today: "2027-01-09" });
    expect(r.text).toBe("5.3 s · L 5.3 s · R 5.6 s");
    expect(sideGap({ conditions: [], left: 5.3, right: 5.6 })).toEqual({ left: 5.3, right: 5.6, gap: 0.3, slower: "right" });
    expect(sideGap({ conditions: [], left: 5.3 })).toBeNull();
  });
});

describe("testing rules on the headline (page review, Dec 17, Progress fix 1)", () => {
  const lsit = QUALITY_TESTS.find((t) => t.id === "t-lsit")!;
  const log = (date: string, value: number, conditions?: string[]): LogEntry => ({
    id: `b-${date}`, date, kind: "benchmark", createdAt: `${date}T08:00:00Z`, source: "app", benchmarkId: "t-lsit", value,
    ...(conditions ? { test: { conditions } } : {}),
  }) as LogEntry;
  const ok = ["rested", "warmup", "clean"];

  it("a result without rested and warm-up ticked is logged with a mark; the last counted result stays", () => {
    const r = testResult(lsit, { logs: [log("2026-11-09", 14, ok), log("2026-12-08", 9, [])], today: "2026-12-17" });
    expect(r.value).toBe(14);
    expect(r.text).toBe("14 s");
    expect(r.history.map((h) => h.counted)).toEqual([true, false]);
    expect(r.retest).toBe("Not counted: rested and same warm-up weren't ticked. Retest on a better day.");
  });

  it("a counted drop over 10% waits for a retest, and counts once a second result confirms it", () => {
    const once = testResult(lsit, { logs: [log("2026-11-09", 14, ok), log("2026-12-08", 11, ok)], today: "2026-12-17" });
    expect(once.value).toBe(14);
    expect(once.retest).toBe("More than 10% down: retest on a better day before it counts.");
    const twice = testResult(lsit, { logs: [log("2026-11-09", 14, ok), log("2026-12-08", 11, ok), log("2026-12-15", 11.5, ok)], today: "2026-12-17" });
    expect(twice.value).toBe(11.5);
    expect(twice.retest).toBeNull();
    const small = testResult(lsit, { logs: [log("2026-11-09", 14, ok), log("2026-12-08", 13, ok)], today: "2026-12-17" });
    expect(small.value).toBe(13);
    expect(small.change).toBe(-1);
  });

  it("a first result with nothing ticked still shows, marked", () => {
    const r = testResult(lsit, { logs: [log("2026-12-08", 9, [])], today: "2026-12-17" });
    expect(r.value).toBe(9);
    expect(r.retest).toBe("Not counted: rested and same warm-up weren't ticked.");
  });

  it("results saved before conditions existed still count", () => {
    const r = testResult(lsit, { logs: [log("2026-11-09", 12), log("2026-12-08", 15)], today: "2026-12-17" });
    expect(r.value).toBe(15);
    expect(r.retest).toBeNull();
  });
});

describe("Log rows follow the testing rules (page review, Dec 17, Log fix 1)", () => {
  const ok = ["rested", "warmup"];
  const nov6 = { ...result("t-pullups-max", "2026-11-06", 10, { conditions: ok }), id: "nov6" };
  const dec4 = { ...result("t-pullups-max", "2026-12-04", 12, { conditions: [] }), id: "dec4" };

  it("the sample: Nov 6 is the first test, Dec 4 isn't counted", () => {
    const logs = [nov6, dec4];
    expect(testLogLine(logs, nov6)).toBe("10 pull-ups · first test · rested · same warm-up");
    expect(testLogLine(logs, dec4)).toBe("12 pull-ups · not counted: rested and same warm-up weren't ticked");
    // Progress agrees: the counted headline is still Nov 6's 10.
    expect(testResult(QUALITY_TESTS.find((t) => t.id === "t-pullups-max")!, { logs, today: "2026-12-17" }).value).toBe(10);
  });

  it("a counted result shows the change since the last counted one; a big drop waits for a retest", () => {
    const dec10 = { ...result("t-pullups-max", "2026-12-10", 12, { conditions: ok }), id: "dec10" };
    expect(testLogLine([nov6, dec4, dec10], dec10)).toBe("12 pull-ups · +2 since Nov 6 · rested · same warm-up");
    const drop = { ...result("t-pullups-max", "2026-12-10", 8, { conditions: ok }), id: "drop" };
    expect(testLogLine([nov6, drop], drop)).toBe("8 pull-ups · not counted: more than 10% down, retest on a better day · rested · same warm-up");
  });

  it("lower is better: a faster sprint reads as a minus", () => {
    const a = { ...result("t-sprint-40", "2026-11-06", 6.2, { conditions: ok }), id: "a" };
    const b = { ...result("t-sprint-40", "2026-12-04", 6, { conditions: ok }), id: "b" };
    expect(testLogLine([a, b], b)).toBe("6 s · −0.2 s since Nov 6 · rested · same warm-up");
  });
});

describe("ask before a result goes uncounted (page review, Dec 18)", () => {
  it("asks unless both counting conditions are ticked; Yes ticks both", async () => {
    const { needsCountChoice, withCountConditions } = await import("./tests");
    expect(needsCountChoice([])).toBe(true);
    expect(needsCountChoice(["rested", "clean"])).toBe(true);
    expect(needsCountChoice(["warmup", "rested"])).toBe(false);
    expect(withCountConditions(["clean"]).sort()).toEqual(["clean", "rested", "warmup"]);
  });
});

describe("one pull-up number, and mobility per screen (page review, Dec 19)", () => {
  const ok = ["rested", "warmup"];
  const pull = { id: "pullups", name: "Pull-ups", movement: "pull", isPullup: true, state: { method: "bodyweight", testedMax: 14, repsPerSet: 7, variation: "pull-ups", needsRetest: false } } as unknown as Exercise;
  const logs = [
    { ...result("t-pullups-max", "2026-11-06", 10, { conditions: ok }), id: "a" },
    { ...result("t-pullups-max", "2026-12-07", 12, { conditions: ok }), id: "b" },
  ];
  it("the newer of the counted test and the tested max; an undated tested max is the current state", async () => {
    const { pullupNumber, strengthFromExercises } = await import("./tests");
    expect(pullupNumber(logs, [pull], "2026-12-19")).toEqual({ value: 14, date: "2026-12-19" });
    // A tested max from a Dec 1 max test is older than the Dec 7 test.
    const maxLog = { id: "m", date: "2026-12-01", kind: "strength", exerciseId: "pullups", sessionKind: "test", sets: [{ reps: 14 }], createdAt: "x", source: "app" } as unknown as LogEntry;
    expect(pullupNumber([...logs, maxLog], [pull], "2026-12-19")).toEqual({ value: 12, date: "2026-12-07" });
    // A practice max (saved not counted, page review Dec 19) is left out: the counted test stays the number.
    const practice = { ...maxLog, date: "2026-12-18", notCounted: true } as LogEntry;
    expect(pullupNumber([...logs, practice], [pull], "2026-12-19")).toEqual({ value: 12, date: "2026-12-07" });
    const { strengthSeries } = await import("./stats");
    expect(strengthSeries([practice], "pullups").tests).toEqual([]);
    const r = testResult(QUALITY_TESTS.find((t) => t.id === "t-pullups-max")!, { logs, today: "2026-12-19" });
    expect(strengthFromExercises(r, [pull], logs, "2026-12-19").text).toBe("14 pull-ups");
  });
  it("the Pull-ups chart shows test-day results as tested maxes", async () => {
    const { strengthSeries } = await import("./stats");
    expect(strengthSeries(logs, "pullups", true).tests.map((p) => p.value)).toEqual([10, 12]);
  });
  it("mobility gets one point per screen and a change", async () => {
    const { ladder } = await import("./foundation");
    const mob = { overhead: 1, behind: 1, wrists: 1, hamstrings: 1, hipflexors: 1, hipswide: 1, deepsquat: 1, ankle: 1, push: 3, pull: 3, squat: 3, hinge: 3, lunge: 3 };
    const later = { ...mob, overhead: 3, behind: 3 };
    const screens = [
      { id: "s1", date: "2026-11-02", kind: "screen", createdAt: "x", source: "app", screen: { scores: mob } },
      { id: "s2", date: "2026-12-05", kind: "screen", createdAt: "y", source: "app", screen: { scores: later } },
    ] as unknown as LogEntry[];
    const l = ladder(screens, "2026-12-19");
    const r = testResult(QUALITY_TESTS.find((t) => t.id === "t-mobility")!, { logs: screens, today: "2026-12-19", ladder: l });
    expect(r.history).toHaveLength(2);
    expect(r.change).toBe(r.history[1].value - r.history[0].value);
    expect(r.change).toBe(4);
  });
});
