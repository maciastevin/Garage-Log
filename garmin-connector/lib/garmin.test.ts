import { beforeEach, describe, expect, it } from "vitest";
import { readToken, recentActivities, recentRuns, resetTokenCache, toActivity, toRun } from "./garmin.js";
import { ACTIVITIES_TOOL, handleBody, TOOL } from "./mcp.js";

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
    expect(list.result.tools.map((t: any) => t.name)).toEqual([TOOL, ACTIVITIES_TOOL]);
    const call = (await handleBody({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: ACTIVITIES_TOOL, arguments: { days: 7 } } }, deps)) as any;
    expect(call.result.structuredContent.activities.map((a: any) => a.typeKey)).toEqual(["strength_training", "running"]);
    expect((await recentActivities("KEY", 7, f, new Date("2026-12-02T12:00:00Z"))).length).toBe(2);
  });
});
