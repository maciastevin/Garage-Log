import { beforeEach, describe, expect, it } from "vitest";
import { coveredUntil, readToken, recentActivities, recentRecovery, recentRuns, resetTokenCache, toActivity, toRecovery, toRun } from "./garmin.js";
import { ACTIVITIES_TOOL, handleBody, RECOVERY_TOOL, TOOL } from "./mcp.js";

const run = {
  activityId: 123,
  activityName: "Tulsa Running",
  startTimeLocal: "2026-12-01 06:31:04",
  activityType: { typeKey: "running" },
  distance: 3218.688,
  duration: 1260,
  averageHR: 141.6,
};

function fakeFetch(activities: unknown[], tokenBody = "abc.def.ghi") {
  const calls: { url: string; auth: string }[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    const auth = String((init?.headers as Record<string, string>)?.Authorization ?? "");
    calls.push({ url, auth });
    if (url.includes("/token")) return new Response(tokenBody, { status: 200 });
    return new Response(JSON.stringify(activities), { status: 200 });
  }) as unknown as typeof fetch;
  return { f, calls };
}

beforeEach(() => resetTokenCache());

describe("toRun", () => {
  it("maps a Garmin run to the CSV-import id scheme, miles and minutes", () => {
    expect(toRun(run)).toEqual({
      id: "garmin-20261201063104",
      garminActivityId: 123,
      startTimeLocal: "2026-12-01 06:31:04",
      date: "2026-12-01",
      title: "Tulsa Running",
      typeKey: "running",
      distanceMi: 2,
      durationMin: 21,
      avgHr: 142,
    });
  });
  it("keeps trail and treadmill runs, drops everything else", () => {
    expect(toRun({ ...run, activityType: { typeKey: "treadmill_running" } })).not.toBeNull();
    expect(toRun({ ...run, activityType: { typeKey: "strength_training" } })).toBeNull();
    expect(toRun({ ...run, distance: 0 })).toBeNull();
  });
});

describe("readToken", () => {
  it("accepts plain text, quoted and JSON answers", () => {
    expect(readToken("tok\n")).toBe("tok");
    expect(readToken('"tok"')).toBe("tok");
    expect(readToken('{"access_token":"tok"}')).toBe("tok");
  });
});

describe("recentRuns", () => {
  it("gets a token with the API key, then searches with the bearer token", async () => {
    const { f, calls } = fakeFetch([run, { ...run, activityType: { typeKey: "cycling" } }]);
    const runs = await recentRuns("KEY", 14, f, new Date("2026-12-02T12:00:00Z"));
    expect(runs).toHaveLength(1);
    expect(calls[0].auth).toBe("ApiKey KEY");
    expect(calls[1].auth).toBe("Bearer abc.def.ghi");
    expect(calls[1].url).toContain("startDate=2026-11-18");
    expect(calls[1].url).toContain("endDate=2026-12-03");
  });
  it("reuses the token between calls", async () => {
    const { f, calls } = fakeFetch([run]);
    await recentRuns("KEY", 7, f);
    await recentRuns("KEY", 7, f);
    expect(calls.filter((c) => c.url.includes("/token"))).toHaveLength(1);
  });
});

describe("MCP handler", () => {
  it("initializes, lists the tool, and answers a call", async () => {
    const { f } = fakeFetch([run]);
    const deps = { apiKey: "KEY", fetchImpl: f, now: () => new Date("2026-12-02T12:00:00Z") };
    const init = (await handleBody({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, deps)) as any;
    expect(init.result.serverInfo.name).toBe("garage-log-garmin");
    const list = (await handleBody({ jsonrpc: "2.0", id: 2, method: "tools/list" }, deps)) as any;
    expect(list.result.tools[0].name).toBe(TOOL);
    const call = (await handleBody({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: TOOL, arguments: { days: 7 } } }, deps)) as any;
    expect(call.result.structuredContent.runs[0].id).toBe("garmin-20261201063104");
    expect(await handleBody({ jsonrpc: "2.0", method: "notifications/initialized" }, deps)).toBeNull();
  });
  it("reports a missing key as a tool error, not a crash", async () => {
    const r = (await handleBody({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: TOOL } }, { apiKey: undefined })) as any;
    expect(r.result.isError).toBe(true);
  });
});

describe("recent activities", () => {
  const strength = {
    activityId: 456,
    activityName: "Strength",
    startTimeLocal: "2026-12-01 17:05:00",
    activityType: { typeKey: "strength_training" },
    duration: 3120,
    elapsedDuration: 3300,
    averageHR: 112.4,
    maxHR: 151,
    calories: 388,
  };
  it("keeps every type, with elapsed and moving minutes", () => {
    const a = toActivity({ ...run, movingDuration: 1140, elapsedDuration: 1300 });
    expect(a).toMatchObject({ id: "garmin-20261201063104", typeKey: "running", durationMin: 21.7, movingMin: 19, distanceMi: 2, avgHr: 142 });
    expect(toActivity(strength)).toMatchObject({ activityId: "456", typeKey: "strength_training", durationMin: 55, movingMin: undefined, distanceMi: undefined, maxHr: 151, calories: 388 });
  });
  it("is served by garmin_recent_activities", async () => {
    const { f } = fakeFetch([run, strength]);
    const deps = { apiKey: "KEY", fetchImpl: f, now: () => new Date("2026-12-02T12:00:00Z") };
    const list = (await handleBody({ jsonrpc: "2.0", id: 2, method: "tools/list" }, deps)) as any;
    expect(list.result.tools.map((t: any) => t.name)).toEqual([TOOL, ACTIVITIES_TOOL, RECOVERY_TOOL]);
    const call = (await handleBody({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: ACTIVITIES_TOOL, arguments: { days: 7 } } }, deps)) as any;
    expect(call.result.structuredContent.activities.map((a: any) => a.typeKey)).toEqual(["strength_training", "running"]);
    expect((await recentActivities("KEY", 7, f, new Date("2026-12-02T12:00:00Z"))).length).toBe(2);
  });
});

describe("recovery", () => {
  const sleep = [
    { calendarDate: "2026-12-02", sleepTimeSeconds: 23400, sleepScores: { overall: { value: 72 } }, restingHeartRate: 55 },
    { dailySleepDTO: { calendarDate: "2026-12-01", sleepTimeSeconds: 20700, overallSleepScore: 61 } },
  ];
  const hrv = { hrvSummaries: [{ calendarDate: "2026-12-02", lastNightAvg: 48, weeklyAvg: 52, status: "balanced" }] };
  const summaries = [{ calendarDate: "2026-12-01", restingHeartRate: 57 }];

  it("merges sleep, HRV and resting heart rate by day, from several shapes", () => {
    expect(toRecovery(sleep, hrv, summaries)).toEqual([
      { date: "2026-12-02", sleepH: 6.5, sleepScore: 72, restingHr: 55, hrvAvg: 48, hrvWeeklyAvg: 52, hrvStatus: "BALANCED" },
      { date: "2026-12-01", sleepH: 5.8, sleepScore: 61, restingHr: 57 },
    ]);
  });
  it("tolerates empty or odd answers", () => {
    expect(toRecovery(null, {}, "x")).toEqual([]);
  });
  it("keeps going when one source fails, and says which", async () => {
    const calls: string[] = [];
    const f = (async (url: string) => {
      calls.push(url);
      if (url.includes("/token")) return new Response("tok", { status: 200 });
      if (url.includes("/sleep-service/")) return new Response(JSON.stringify(sleep), { status: 200 });
      if (url.includes("/hrv-service/")) return new Response("", { status: 403 });
      return new Response(JSON.stringify(summaries), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await recentRecovery("KEY", 7, f, new Date("2026-12-02T14:00:00Z"));
    expect(r.sources).toMatchObject({ sleep: "ok", hrv: "HTTP 403", summaries: "ok" });
    expect(r.days[0]).toMatchObject({ date: "2026-12-02", sleepH: 6.5 });
    expect(calls.some((u) => u.includes("startDate=2026-11-26&endDate=2026-12-02"))).toBe(true);
    expect(calls.some((u) => u.includes("/hrv-service/hrv/daily/2026-11-26/2026-12-02"))).toBe(true);
    expect(r.shapes.sleep).toContain("calendarDate");
  });
  it("adds steps and calories from the summary, and steps from the steps service", () => {
    const sum = [{ calendarDate: "2026-12-02", totalSteps: 8412, dailyStepGoal: 7500, activeKilocalories: 642, totalKilocalories: 2810, restingHeartRate: 54 }];
    const steps = [
      { calendarDate: "2026-12-02", totalSteps: 9000, stepGoal: 8000 },
      { calendarDate: "2026-12-01", totalSteps: 11230, stepGoal: 7500 },
    ];
    const days = toRecovery(null, null, sum, steps);
    expect(days[0]).toEqual({ date: "2026-12-02", restingHr: 54, steps: 8412, stepGoal: 7500, activeKcal: 642, totalKcal: 2810 });
    expect(days[1]).toEqual({ date: "2026-12-01", steps: 11230, stepGoal: 7500 });
  });
  it("reads summaries wrapped in { data: [...] } or keyed by date", () => {
    const wrapped = { data: [{ date: "2026-12-02", totalKilocalories: 2810, activeKilocalories: 642, restingHeartRate: 54 }] };
    expect(toRecovery(null, null, wrapped)[0]).toEqual({ date: "2026-12-02", totalKcal: 2810, activeKcal: 642, restingHr: 54 });
    const byDate = { data: { "2026-12-01": { totalKilocalories: 2500 } } };
    expect(toRecovery(null, null, byDate)[0]).toEqual({ date: "2026-12-01", totalKcal: 2500 });
  });
  it("reads calories and resting HR nested under calories / heartRate", () => {
    const body = { data: [{ calendarDate: "2026-12-03", calories: { total: 2650, active: 520 }, heartRate: { restingValue: 55 } }] };
    expect(toRecovery(null, null, body)[0]).toEqual({ date: "2026-12-03", totalKcal: 2650, activeKcal: 520, restingHr: 55 });
  });
  it("says when today's summary was last updated", () => {
    const body = { data: [{ calendarDate: "2026-12-05", calories: { burnedTotal: 1270 }, wellnessChronology: { startTimestampLocal: "2026-12-05T00:00:00.0", endTimestampLocal: "2026-12-06T00:00:00.0", totalDurationInMillis: 51_300_000 } }] };
    expect(toRecovery(null, null, body)[0]).toEqual({ date: "2026-12-05", totalKcal: 1270, asOf: "2026-12-05T14:15" });
    expect(coveredUntil({ startTimestampLocal: "2026-12-04T00:00:00.0", endTimestampLocal: "2026-12-05T00:00:00.0", totalDurationInMillis: 90_000_000 })).toBe("2026-12-05T00:00");
    expect(coveredUntil({ startTimestampLocal: "2026-12-05T00:00:00.0" })).toBeUndefined();
  });
  it("falls back to one summary per day for calories", async () => {
    const calls: string[] = [];
    const f = (async (url: string) => {
      calls.push(url);
      if (url.includes("/token")) return new Response("tok", { status: 200 });
      if (url.includes("/v2/dailysummaries")) return new Response("", { status: 404 });
      if (url.includes("/stats/steps/daily/")) return new Response(JSON.stringify([{ calendarDate: "2026-12-02", totalSteps: 5000 }]), { status: 200 });
      if (url.includes("/socialProfile")) return new Response(JSON.stringify({ displayName: "tevin-1" }), { status: 200 });
      if (url.includes("/usersummary/daily/tevin-1")) {
        const d = new URL(url).searchParams.get("calendarDate");
        return new Response(JSON.stringify({ calendarDate: d, totalKilocalories: 2500, activeKilocalories: 400, totalSteps: 6000, restingHeartRate: 56 }), { status: 200 });
      }
      return new Response("[]", { status: 200 });
    }) as unknown as typeof fetch;
    const r = await recentRecovery("KEY", 2, f, new Date("2026-12-02T20:00:00Z"));
    expect(r.sources).toMatchObject({ summaries: "HTTP 404", steps: "ok", profile: "ok", daily: "ok (2/2)" });
    expect(r.days[0]).toMatchObject({ date: "2026-12-02", steps: 6000, activeKcal: 400, totalKcal: 2500, restingHr: 56 });
    expect(r.days).toHaveLength(2);
    expect(calls.filter((u) => u.includes("/usersummary/daily/")).length).toBe(2);
  });
  it("is served as garmin_recovery", async () => {
    const f = (async (url: string) => new Response(url.includes("/token") ? "tok" : JSON.stringify(sleep), { status: 200 })) as unknown as typeof fetch;
    const call = (await handleBody({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: RECOVERY_TOOL, arguments: { days: 3 } } }, { apiKey: "K", fetchImpl: f, now: () => new Date("2026-12-02T14:00:00Z") })) as any;
    expect(call.result.structuredContent.days[0].sleepH).toBe(6.5);
  });
});
