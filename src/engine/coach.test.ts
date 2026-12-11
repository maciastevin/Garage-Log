import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type LogEntry, type PlanItem, type Settings } from "../data/model";
import { benchmarkResults, clockText, parseClock } from "./benchmarks";
import { bodyFatCheck, navyBodyFat } from "./body";
import { checkinDue, weeklyCheckIn } from "./checkin";
import { addDays } from "./dates";
import { loadCheck, sessions } from "./load";
import { adviceFor, adviceForDay, easyModeLine, applyAdvice, deloadRest, runAdvice, setOneWentBadly } from "./readiness";
import { isEasyRun, mileageRamp, runCheck, runTarget } from "./runs";
import { applyStrength } from "./session";
import { stallFor } from "./stalls";
import type { Exercise } from "./types";
import { missedSessions, shiftFromMissed } from "./week";
import { buildWorkout, liftResult, type Workout, type WorkoutLift } from "./workout";

let n = 0;
const log = (p: Partial<LogEntry> & Pick<LogEntry, "date" | "kind">): LogEntry => ({ id: `l${n++}`, createdAt: `${p.date}T12:00:00Z`, source: "app", ...p });
const item = (id: string, start: string, p: Partial<PlanItem> = {}): PlanItem =>
  ({ id, kind: "session", title: id, area: "Strength", start, end: start, status: "todo", owner: "me", detail: "", results: "", ...p }) as PlanItem;

const dips: Exercise = { id: "dips", name: "Dips", movement: "push", state: { method: "two-set", weightKg: 20, incrementKg: 5 } };
const pulls: Exercise = { id: "pullups", name: "Pull-ups", movement: "pull", isPullup: true, state: { method: "two-set", weightKg: 10, incrementKg: 2.5 } };
const legDay = item("push", "2026-12-07", { title: "Push" });

describe("readiness (Barseagle pain and sleep rules)", () => {
  it("is a full session when all is well", () => {
    const a = adviceFor({ sleepH: 8, feel: "good", pain: "none" });
    expect(a).toMatchObject({ intensity: 100, kgOff: 0, noMaxTest: false, reasons: [] });
  });
  it("takes 5 / 10 / 15 kg off for pain", () => {
    expect(adviceFor({ feel: "good", pain: "niggle" }).kgOff).toBe(5);
    expect(adviceFor({ feel: "good", pain: "warmup-off" }).kgOff).toBe(10);
    expect(adviceFor({ feel: "good", pain: "bad", painWhere: "elbow" }).reasons[0]).toMatch(/15–20 kg lighter.*elbow|elbow.*15–20/);
  });
  it("moves max tests off a short night (≤ 6 h)", () => {
    const a = adviceFor({ sleepH: 6, feel: "good", pain: "none" });
    expect(a.noMaxTest).toBe(true);
    expect(a.intensity).toBe(85);
    expect(adviceFor({ sleepH: 7, feel: "good", pain: "none" }).noMaxTest).toBe(false);
  });
  it("makes a fatigued day a deload", () => {
    expect(adviceFor({ feel: "fatigued", pain: "none" })).toMatchObject({ intensity: 60, noMaxTest: true });
  });

  const w = buildWorkout(legDay, [dips, pulls], "2026-12-07", "2026-12-07T17:00:00Z");
  const lift = (x: Workout, id: string) => x.blocks.find((b) => b.type === "lift" && b.exerciseId === id) as WorkoutLift;
  const work = (b: WorkoutLift) => b.sets.filter((s) => s.tag === "work");

  it("leaves the workout alone without advice", () => {
    expect(applyAdvice(w, null, [dips])).toBe(w);
    expect(applyAdvice(w, adviceFor({ feel: "good", pain: "none" }), [dips])).toEqual(w);
  });
  it("takes the pain kilos off 2-Set working sets and says why", () => {
    const x = lift(applyAdvice(w, adviceFor({ feel: "good", pain: "warmup-off" }), [dips, pulls]), "dips");
    expect(work(x).map((s) => s.weightKg)).toEqual([10, 5]);
    expect(x.light?.why).toMatch(/10 kg lighter/);
    const inLb = lift(applyAdvice(w, adviceFor({ feel: "good", pain: "warmup-off" }), [dips, pulls], "lb"), "dips");
    expect(inLb.light?.why).toMatch(/20 lb lighter/);
    expect(inLb.light?.why).not.toMatch(/kg/);
  });
  it("a niggle on a slightly-off day is never heavier than the slightly-off day alone", () => {
    const offOnly = work(lift(applyAdvice(w, adviceFor({ feel: "off", pain: "none" }), [dips, pulls]), "dips")).map((s) => s.weightKg!);
    const both = lift(applyAdvice(w, adviceFor({ feel: "off", pain: "niggle" }), [dips, pulls]), "dips");
    work(both).forEach((s, i) => expect(s.weightKg!).toBeLessThan(offOnly[i]));
    expect(both.light?.why).toMatch(/10% lighter, then 5 kg/);
  });
  it("deloads a fatigued day: 7.5 kg lighter and about 5 reps short", () => {
    const x = lift(applyAdvice(w, adviceFor({ feel: "fatigued", pain: "none" }), [dips, pulls]), "pullups");
    expect(work(x).map((s) => s.targetReps)).toEqual([3, 7]);
    expect(work(x)[0].weightKg).toBe(2.5);
    expect(x.light?.deload).toBe(true);
  });
  it("logs a lighter day as light, so the working weight stays", () => {
    const x = lift(applyAdvice(w, adviceFor({ feel: "off", pain: "none" }), [dips]), "dips");
    const done = { ...x, sets: x.sets.map((s) => ({ ...s, done: true, reps: s.tag === "work" ? 15 : 6 })) };
    const r = liftResult(done)!;
    expect(r.kind).toBe("light");
    expect(applyStrength(dips, r.kind, r.sets, "kg").exercise.state).toEqual(dips.state);
  });
  it("easy mode counts as a tired day when no check was done", () => {
    const s: Settings = { ...DEFAULT_SETTINGS, easyMode: { from: "2026-12-05", until: "2026-12-08", reason: "sick" } };
    expect(adviceForDay([], s, "2026-12-07")?.intensity).toBe(60);
    expect(adviceForDay([], s, "2026-12-09")).toBeNull();
    const checked = [log({ date: "2026-12-07", kind: "readiness", readiness: { feel: "good", pain: "none", sleepH: 8 } })];
    expect(adviceForDay(checked, s, "2026-12-07")).toMatchObject({ intensity: 85, noMaxTest: true });
  });

  it("lighter sessions can run for today only, with a plain line", () => {
    const m = { from: "2026-12-09", until: "2026-12-09", reason: "medical" as const };
    const s: Settings = { ...DEFAULT_SETTINGS, easyMode: m };
    expect(adviceForDay([], s, "2026-12-09")?.intensity).toBe(60);
    expect(adviceForDay([], s, "2026-12-10")).toBeNull();
    expect(easyModeLine(m, "2026-12-09", "Wed Dec 9")).toBe("Lighter sessions today · labs or doctor");
    expect(easyModeLine({ ...m, until: "2026-12-11" }, "2026-12-09", "Fri Dec 11")).toBe("Lighter sessions until Fri Dec 11 · labs or doctor");
  });

  it("deloads the rest of a lift when set 1 goes badly (3+ under target)", () => {
    const b = lift(w, "dips");
    const firstIdx = b.sets.findIndex((s) => s.tag === "work");
    const bad = { ...b, sets: b.sets.map((s, i) => (i === firstIdx ? { ...s, done: true, reps: 7 } : s)) };
    expect(setOneWentBadly(bad, false)).toBe(true);
    expect(setOneWentBadly({ ...bad, sets: bad.sets.map((s, i) => (i === firstIdx ? { ...s, reps: 8 } : s)) }, false)).toBe(false);
    const d = deloadRest(bad, false);
    expect(work(d).map((s) => [s.weightKg, s.targetReps])).toEqual([[20, 10], [7.5, 10]]);
    expect(d.light?.why).toMatch(/Rest 3 days/);
  });
});

describe("training load (effort × minutes)", () => {
  const today = "2026-12-28";
  const runs = (from: string, weeks: number, mins: number) =>
    Array.from({ length: weeks }, (_, k) => log({ date: addDays(from, k * 7), kind: "run", distanceMi: 3, durationMin: mins, effort: 5 }));

  it("uses typical efforts when none was given", () => {
    const s = sessions([log({ date: today, kind: "run", durationMin: 30 }), log({ date: today, kind: "mobility" })], []);
    expect(s.map((x) => [x.effort, x.minutes, x.estimated])).toEqual([[4, 30, true], [2, 15, true]]);
  });
  it("counts a finished workout once, by its time", () => {
    const w = { id: "w", itemId: "i", date: today, title: "Pull", area: "Strength", status: "finished", startedAt: `${today}T17:00:00Z`, finishedAt: `${today}T17:50:00Z`, blocks: [{ type: "lift" }], effort: 8 } as unknown as Workout;
    const s = sessions([log({ date: today, kind: "mobility", workoutId: "w" })], [w]);
    expect(s).toEqual([{ date: today, minutes: 50, effort: 8, estimated: false, kind: "strength" }]);
  });
  it("warns when the week is over 30% above the 4 before", () => {
    const logs = [...runs("2026-11-25", 4, 30), log({ date: today, kind: "run", durationMin: 60, effort: 5 }), log({ date: "2026-12-27", kind: "run", durationMin: 30, effort: 5 })];
    const c = loadCheck(logs, [], today);
    expect(c.base).toBe(150);
    expect(c.week).toBe(450);
    expect(c.warn).toBe(true);
    expect(c.line).toMatch(/200% above/);
  });
  it("needs two earlier weeks before comparing", () => {
    expect(loadCheck([log({ date: today, kind: "run", durationMin: 30 })], [], today)).toMatchObject({ ratio: null, warn: false });
  });
});

describe("weekly check-in", () => {
  const settings: Settings = { ...DEFAULT_SETTINGS, targets: { kcal: 2200, calc: { goalBodyFatPct: 10, pace: "steady", job: "desk", trainingDays: 5, setOn: "2026-11-30" } } };
  const weighs = (from: string, start: number, perDay: number, days: number) =>
    Array.from({ length: days }, (_, k) => log({ date: addDays(from, k), kind: "weigh-in", weightLb: Math.round((start + perDay * k) * 10) / 10 }));
  const meals = (from: string, days: number, kcal: number) => Array.from({ length: days }, (_, k) => log({ date: addDays(from, k), kind: "meal", kcal }));
  const today = "2026-12-13";

  it("needs a target, meals and a trend first", () => {
    expect(weeklyCheckIn([], DEFAULT_SETTINGS, today).reason).toMatch(/No calorie target/);
    expect(weeklyCheckIn(meals("2026-12-11", 2, 2200), settings, today).reason).toMatch(/Only 2 days/);
  });
  it("leaves today out: a half-logged Sunday doesn't read as a low day", () => {
    const logs = [...weighs("2026-11-30", 207, -0.02, 14), ...meals("2026-12-06", 7, 2200), log({ date: today, kind: "meal", kcal: 500 })];
    const c = weeklyCheckIn(logs, settings, today);
    expect(c.intakeAvg).toBe(2200);
    expect(c.reason).not.toMatch(/Hit the target/);
  });
  it("asks to hit the target before changing it", () => {
    const c = weeklyCheckIn([...weighs("2026-11-30", 207, -0.1, 14), ...meals("2026-12-07", 7, 2600)], settings, today);
    expect(c.proposedKcal).toBeNull();
    expect(c.reason).toMatch(/Hit the target/);
  });
  it("trims 100 kcal when loss is under half the pace", () => {
    const c = weeklyCheckIn([...weighs("2026-11-30", 207, -0.02, 14), ...meals("2026-12-07", 7, 2200)], settings, today);
    expect(c.goalChange).toBe(-1.6);
    expect(c.proposedKcal).toBe(2100);
  });
  it("adds 100 when loss is faster than 1.5× the pace", () => {
    expect(weeklyCheckIn([...weighs("2026-11-30", 207, -0.4, 14), ...meals("2026-12-07", 7, 2200)], settings, today).proposedKcal).toBe(2300);
  });
  it("uses measured maintenance when there are 14+ meal days, within 200 kcal", () => {
    const c = weeklyCheckIn([...weighs("2026-11-23", 207, 0, 21), ...meals("2026-11-23", 21, 2200)], settings, today);
    expect(c.proposedKcal).toBe(2000);
    expect(c.reason).toMatch(/Measured maintenance ≈ 2,200/);
  });
  it("shows on Sunday, and Monday if missed", () => {
    const wk = [log({ date: "2026-12-09", kind: "weigh-in", weightLb: 205 })];
    expect(checkinDue(wk, "2026-12-13")).toBe("2026-12-07");
    expect(checkinDue(wk, "2026-12-14")).toBe("2026-12-07");
    expect(checkinDue(wk, "2026-12-15")).toBeNull();
    expect(checkinDue([...wk, log({ date: "2026-12-13", kind: "checkin", checkin: { weekOf: "2026-12-07", proposedKcal: null, decision: "keep", summary: "" } })], "2026-12-14")).toBeNull();
  });
  it("skips a week with nothing logged (new user)", () => {
    expect(checkinDue([], "2026-12-13")).toBeNull();
    expect(checkinDue([], "2026-12-14")).toBeNull();
  });
});

describe("runs", () => {
  it("knows easy runs", () => {
    expect(isEasyRun("Easy run 3 mi")).toBe(true);
    expect(isEasyRun("Long run")).toBe(true);
    expect(isEasyRun("Tempo 20 min")).toBe(false);
    expect(isEasyRun("Hill repeats")).toBe(false);
  });
  it("gives easy runs a heart-rate target and checks them", () => {
    expect(runTarget({ title: "Zone 2 run" }, 145)).toMatch(/under 145/);
    expect(runTarget({ title: "Zone 2 run" }, undefined)).toBeNull();
    expect(runCheck({ avgHr: 152, title: "Easy run" }, 145)).toMatchObject({ ok: false });
    expect(runCheck({ avgHr: 147, title: "Easy run" }, 145)).toMatchObject({ ok: true });
    expect(runCheck({ avgHr: 170, title: "Tempo" }, 145)).toBeNull();
  });
  it("flags mileage more than 10% (or 1 mile) over last week", () => {
    const today = "2026-12-14";
    const r = (d: string, mi: number) => log({ date: d, kind: "run", distanceMi: mi });
    expect(mileageRamp([r("2026-12-02", 6), r("2026-12-10", 6.5)], today)).toMatchObject({ thisWeek: 6.5, lastWeek: 6, warn: false });
    expect(mileageRamp([r("2026-12-02", 10), r("2026-12-10", 11.5)], today)).toMatchObject({ limit: 11, warn: true });
  });
});

describe("stalls and drops (2-Set)", () => {
  const lift = (date: string, reps: number, kg: number, sessionKind: LogEntry["sessionKind"] = "work") =>
    log({ date, kind: "strength", exerciseId: "dips", sessionKind, sets: [{ reps, weightKg: kg }, { reps: 12, weightKg: kg - 5 }] });
  it("flags 3 sessions at one weight short of target", () => {
    const s = stallFor([lift("2026-12-01", 8, 20), lift("2026-12-06", 9, 20), lift("2026-12-11", 8, 20)], dips);
    expect(s).toMatchObject({ kind: "stalled", kgOff: [5, 7.5] });
  });
  it("flags a drop of 3+ reps", () => {
    expect(stallFor([lift("2026-12-01", 10, 20), lift("2026-12-06", 7, 20)], dips)?.kind).toBe("dropped");
  });
  it("ignores lighter days and progress", () => {
    expect(stallFor([lift("2026-12-01", 8, 20), lift("2026-12-06", 5, 10, "light"), lift("2026-12-11", 9, 20)], dips)).toBeNull();
    expect(stallFor([lift("2026-12-01", 10, 20), lift("2026-12-06", 8, 25)], dips)).toBeNull();
  });
});

describe("body fat sanity check", () => {
  it("matches the Navy formula", () => {
    expect(navyBodyFat(36, 16, 70)).toBeCloseTo(19.2, 0);
    expect(navyBodyFat(15, 16, 70)).toBeNull();
  });
  const w = (date: string, bf: number, p: Partial<LogEntry> = {}) => log({ date, kind: "weigh-in", weightLb: 207, bodyFatPct: bf, scale: "Bathroom", ...p });
  it("warns on a jump of more than 2 points on the same scale", () => {
    const c = bodyFatCheck([w("2026-11-26", 16.2), w("2026-11-28", 16), w("2026-11-30", 13.4)])!;
    expect(c).toMatchObject({ usual: 16.1, jump: -2.7, warn: true });
    expect(c.line).toMatch(/trust the trend/);
  });
  it("compares with the tape when there is one", () => {
    const c = bodyFatCheck([w("2026-11-30", 13.4, { waistIn: 36, neckIn: 16 })], 70)!;
    expect(c.navy).toBeCloseTo(19.2, 0);
    expect(c.warn).toBe(true);
    expect(bodyFatCheck([w("2026-11-30", 13.4)])!.line).toMatch(/waist and neck/);
  });
});

describe("back on track", () => {
  const items = [
    item("a", "2026-12-01", { status: "done" }),
    item("b", "2026-12-02"),
    item("c", "2026-12-03"),
    item("d", "2026-12-04"),
    item("e", "2026-12-07"),
    item("race", "2027-03-01", { kind: "milestone", area: "Race" }),
    item("am", "2026-11-30", { area: "Morning", end: "2026-12-27" }),
    item("rev", "2026-12-06", { area: "Review" }),
  ];
  it("lists missed sessions", () => {
    expect(missedSessions(items, "2026-12-05").map((i) => i.id)).toEqual(["b", "c", "d"]);
  });
  it("moves open sessions so the first missed lands today, keeping the spacing", () => {
    expect(shiftFromMissed(items, "2026-12-05")).toEqual([
      { id: "b", patch: { start: "2026-12-05", end: "2026-12-05" } },
      { id: "c", patch: { start: "2026-12-06", end: "2026-12-06" } },
      { id: "d", patch: { start: "2026-12-07", end: "2026-12-07" } },
      { id: "e", patch: { start: "2026-12-10", end: "2026-12-10" } },
    ]);
  });
  it("one miss never stacks two workouts on a day", () => {
    const busyToday = [item("b", "2026-12-04"), item("t", "2026-12-05"), item("u", "2026-12-06")];
    expect(shiftFromMissed(busyToday, "2026-12-05")).toEqual([{ id: "b", patch: { start: "2026-12-07", end: "2026-12-07" } }]);
  });
  it("one miss moves only that session; benchmark days never move", () => {
    const one = [item("b", "2026-12-04"), item("e", "2026-12-07"), item("bm", "2026-12-08", { title: "Benchmark day" })];
    expect(shiftFromMissed(one, "2026-12-05")).toEqual([{ id: "b", patch: { start: "2026-12-05", end: "2026-12-05" } }]);
    const two = [item("b", "2026-12-03"), item("c", "2026-12-04"), item("bm", "2026-12-08", { title: "Benchmark day" })];
    expect(shiftFromMissed(two, "2026-12-05").map((m) => m.id)).toEqual(["b", "c"]);
  });
});

describe("benchmarks", () => {
  it("compares latest with first, positive = better", () => {
    const r = benchmarkResults([
      log({ date: "2026-12-01", kind: "benchmark", benchmarkId: "burpees-30", value: 120 }),
      log({ date: "2026-12-26", kind: "benchmark", benchmarkId: "burpees-30", value: 105 }),
      log({ date: "2026-12-01", kind: "benchmark", benchmarkId: "dead-hang", value: 50 }),
    ]);
    expect(r.find((x) => x.benchmark.id === "burpees-30")).toMatchObject({ better: 15, count: 2 });
    expect(r.find((x) => x.benchmark.id === "dead-hang")).toMatchObject({ better: null, count: 1 });
  });
  it("reads and writes clock times", () => {
    expect(parseClock("1:45")).toBe(105);
    expect(parseClock("16:30")).toBe(990);
    expect(parseClock("45")).toBe(45);
    expect(parseClock("x")).toBeNull();
    expect(clockText(105)).toBe("1:45");
    expect(clockText(45)).toBe("45 s");
  });
});

describe("lighter-day warm-ups", () => {
  it("follow the new first working weight", () => {
    const w = buildWorkout(legDay, [dips], "2026-12-07", "2026-12-07T17:00:00Z");
    const x = applyAdvice(w, adviceFor({ feel: "good", pain: "warmup-off" }), [dips]).blocks.find((b) => b.type === "lift") as WorkoutLift;
    expect(x.sets.filter((s) => s.tag === "warmup").map((s) => s.weightKg)).toEqual([5, 7.5]);
  });
});

describe("physical therapy checks", () => {
  it("adds red flags to bad pain", () => {
    expect(adviceFor({ feel: "good", pain: "bad" }).reasons.join(" ")).toMatch(/numbness|swelling/);
  });
  it("spots the same sore area 3 times in 2 weeks", async () => {
    const { painPattern } = await import("./readiness");
    const r = (date: string, where?: string, pain: "niggle" | "none" = "niggle") => log({ date, kind: "readiness", readiness: { feel: "good", pain, painWhere: where } });
    expect(painPattern([r("2026-12-01", "Left elbow"), r("2026-12-05", "left elbow "), r("2026-12-10", "left elbow")], "2026-12-12")).toMatch(/left elbow 3 times/);
    expect(painPattern([r("2026-11-20", "left elbow"), r("2026-12-05", "left elbow"), r("2026-12-10", "left elbow")], "2026-12-12")).toBeNull();
    expect(painPattern([r("2026-12-08"), r("2026-12-09"), r("2026-12-10"), r("2026-12-11"), r("2026-12-12", undefined, "none")], "2026-12-12")).toMatch(/most days/);
  });
  it("makes the rest of a lift lighter on pain mid-session", async () => {
    const { painDuringLift } = await import("./readiness");
    const w = buildWorkout(legDay, [dips], "2026-12-07", "2026-12-07T17:00:00Z");
    const b = w.blocks.find((x) => x.type === "lift") as WorkoutLift;
    const first = b.sets.findIndex((s) => s.tag === "work");
    const x = painDuringLift({ ...b, sets: b.sets.map((s, i) => (i === first ? { ...s, done: true, reps: 9 } : s)) });
    expect(x.sets.filter((s) => s.tag === "work").map((s) => s.weightKg)).toEqual([20, 5]);
    expect(x.light?.why).toMatch(/Pain during this lift/);
  });
});

describe("readiness for Bodyweight lifts and runs (Dec 2026)", () => {
  const push: Exercise = { id: "pushups", name: "Push-ups", movement: "push", state: { method: "bodyweight", repsPerSet: 10, testedMax: 20, needsRetest: false, variation: "full" } };
  const day = item("push2", "2026-12-07", { title: "Push" });
  const w = buildWorkout(day, [push], "2026-12-07", "2026-12-07T17:00:00Z");
  const bw = (x: Workout) => x.blocks.find((b) => b.type === "lift" && b.exerciseId === "pushups") as WorkoutLift;
  const reps = (b: WorkoutLift) => b.sets.filter((s) => s.tag === "work").map((s) => s.targetReps);

  it("takes a rep off each set on a slightly-off day and marks it light", () => {
    const x = bw(applyAdvice(w, adviceFor({ feel: "off", pain: "none" }), [push]));
    expect(reps(x)).toEqual([9, 9, 9, 9]);
    expect(x.light?.deload).toBe(false);
    expect(liftResult({ ...x, sets: x.sets.map((s) => ({ ...s, reps: s.targetReps, done: true })) })?.kind).toBe("light");
  });
  it("cuts about 40% of the reps on a wiped day", () => {
    expect(reps(bw(applyAdvice(w, adviceFor({ feel: "fatigued", pain: "none" }), [push])))).toEqual([6, 6, 6, 6]);
  });
  it("adds an easier-step note for pain", () => {
    expect(bw(applyAdvice(w, adviceFor({ feel: "good", pain: "niggle" }), [push])).light?.why).toMatch(/easier ladder step/);
  });
  it("leaves a normal day alone", () => {
    expect(bw(applyAdvice(w, adviceFor({ feel: "good", pain: "none" }), [push]))).toEqual(bw(w));
  });
  it("tells runs what a lighter day means", () => {
    expect(runAdvice(null)).toBeNull();
    expect(runAdvice(adviceFor({ feel: "good", pain: "none" }))).toBeNull();
    expect(runAdvice(adviceFor({ feel: "fatigued", pain: "none" }))).toMatch(/walk or jog/);
    expect(runAdvice(adviceFor({ feel: "off", pain: "none" }))).toMatch(/HR cap/);
    expect(runAdvice(adviceFor({ feel: "good", pain: "none", sleepH: 5 }))).toMatch(/no intervals/);
  });
});

describe("soreness (Dec 2026)", () => {
  it("very sore makes a full day lighter; a bit sore changes nothing", () => {
    expect(adviceFor({ feel: "good", pain: "none", sore: "very" }).intensity).toBe(85);
    expect(adviceFor({ feel: "good", pain: "none", sore: "some" }).intensity).toBe(100);
    expect(adviceFor({ feel: "fatigued", pain: "none", sore: "very" }).intensity).toBe(60);
  });
});
