/**
 * Garmin Connect Personal API client (read-only) and the run shape Garage Log uses.
 * Docs: https://developer.garmin.com/gc-developer-program/personal/personal-api
 * The key is exchanged for a ~24 h bearer token; the token endpoint answers with the token as plain text.
 */

export const GARMIN_HOST = "https://personal.connectapi.garmin.com";
const TOKEN_PATH = "/personalapitoken-service/personal-api/personal-api-key/token";
const SEARCH_PATH = "/activitylist-service/activities/search/activities";
const METERS_PER_MI = 1609.344;

export interface GarminRun {
  /** Same id scheme as the app's CSV import, so a run never lands twice. */
  id: string;
  garminActivityId: number | string | null;
  startTimeLocal: string;
  date: string;
  title: string;
  typeKey: string;
  distanceMi: number;
  durationMin?: number;
  avgHr?: number;
}

type Fetch = typeof fetch;

/** Pull the token out of a plain-text, quoted or JSON answer. */
export function readToken(body: string): string {
  const t = body.trim();
  if (t.startsWith("{")) {
    const o = JSON.parse(t) as Record<string, unknown>;
    const v = o.access_token ?? o.accessToken ?? o.token;
    if (typeof v === "string" && v) return v;
    throw new Error("Garmin's token answer had no token in it.");
  }
  const v = t.replace(/^"|"$/g, "");
  if (!v) throw new Error("Garmin returned an empty token.");
  return v;
}

let cached: { token: string; until: number } | null = null;

export async function getToken(apiKey: string, f: Fetch = fetch, now = Date.now()): Promise<string> {
  if (cached && cached.until > now) return cached.token;
  const res = await f(GARMIN_HOST + TOKEN_PATH, { method: "POST", headers: { Authorization: `ApiKey ${apiKey}` } });
  if (!res.ok) {
    throw new Error(
      res.status === 401 || res.status === 403
        ? "Garmin refused the API key. It may have expired or been deleted: create a new one in Garmin Connect and update GARMIN_API_KEY."
        : `Garmin token request failed (${res.status}).`
    );
  }
  const token = readToken(await res.text());
  cached = { token, until: now + 23 * 60 * 60 * 1000 }; // tokens last ~24 h
  return token;
}

export function resetTokenCache(): void {
  cached = null;
}

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** Garmin activity summary → Garage Log run, or null when it isn't a run. */
export function toRun(a: Record<string, unknown>): GarminRun | null {
  const type = (a.activityType as { typeKey?: string } | undefined)?.typeKey ?? "";
  if (!/run/i.test(type)) return null;
  const stamp = typeof a.startTimeLocal === "string" ? a.startTimeLocal : "";
  const date = stamp.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const meters = num(a.distance);
  if (!meters) return null;
  const secs = num(a.duration) ?? num(a.movingDuration) ?? num(a.elapsedDuration);
  const hr = num(a.averageHR);
  return {
    id: `garmin-${stamp.replace(/[^0-9]/g, "").slice(0, 14)}`,
    garminActivityId: (a.activityId as number | string | undefined) ?? null,
    startTimeLocal: stamp,
    date,
    title: (typeof a.activityName === "string" && a.activityName.trim()) || type,
    typeKey: type,
    distanceMi: Math.round((meters / METERS_PER_MI) * 100) / 100,
    durationMin: secs != null ? Math.round((secs / 60) * 10) / 10 : undefined,
    avgHr: hr != null ? Math.round(hr) : undefined,
  };
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** Runs that started in the last `days` days, newest first. */
export async function recentRuns(apiKey: string, days: number, f: Fetch = fetch, now = new Date()): Promise<GarminRun[]> {
  const token = await getToken(apiKey, f, now.getTime());
  const from = new Date(now.getTime() - days * 86_400_000);
  const to = new Date(now.getTime() + 86_400_000); // include today in every time zone
  const q = new URLSearchParams({ start: "0", limit: "100", startDate: ymd(from), endDate: ymd(to) });
  const res = await f(`${GARMIN_HOST}${SEARCH_PATH}?${q}`, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) resetTokenCache();
  if (!res.ok) throw new Error(`Garmin activity search failed (${res.status}).`);
  const body = (await res.json()) as unknown;
  const list = Array.isArray(body) ? body : ((body as { activityList?: unknown[] })?.activityList ?? []);
  return list
    .map((a) => toRun(a as Record<string, unknown>))
    .filter((r): r is GarminRun => r !== null)
    .sort((a, b) => b.startTimeLocal.localeCompare(a.startTimeLocal));
}

/** Any Garmin activity (strength, yoga, walk, run…), for linking to a Garage Log workout. */
export interface GarminActivity {
  id: string;
  activityId: string;
  startTimeLocal: string;
  date: string;
  title: string;
  typeKey: string;
  /** Elapsed time (start to stop). */
  durationMin?: number;
  /** Moving time, when Garmin has it (runs, walks). */
  movingMin?: number;
  distanceMi?: number;
  avgHr?: number;
  maxHr?: number;
  calories?: number;
}

const mins = (secs: number | undefined) => (secs != null ? Math.round((secs / 60) * 10) / 10 : undefined);

export function toActivity(a: Record<string, unknown>): GarminActivity | null {
  const type = (a.activityType as { typeKey?: string } | undefined)?.typeKey ?? "other";
  const stamp = typeof a.startTimeLocal === "string" ? a.startTimeLocal : "";
  const date = stamp.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const meters = num(a.distance);
  const hr = num(a.averageHR);
  const max = num(a.maxHR);
  const cal = num(a.calories);
  return {
    id: `garmin-${stamp.replace(/[^0-9]/g, "").slice(0, 14)}`,
    activityId: String(a.activityId ?? stamp),
    startTimeLocal: stamp,
    date,
    title: (typeof a.activityName === "string" && a.activityName.trim()) || type,
    typeKey: type,
    durationMin: mins(num(a.elapsedDuration) ?? num(a.duration)),
    movingMin: mins(num(a.movingDuration)),
    distanceMi: meters ? Math.round((meters / METERS_PER_MI) * 100) / 100 : undefined,
    avgHr: hr != null ? Math.round(hr) : undefined,
    maxHr: max != null ? Math.round(max) : undefined,
    calories: cal != null ? Math.round(cal) : undefined,
  };
}

/** Every activity that started in the last `days` days, newest first. */
export async function recentActivities(apiKey: string, days: number, f: Fetch = fetch, now = new Date()): Promise<GarminActivity[]> {
  const token = await getToken(apiKey, f, now.getTime());
  const from = new Date(now.getTime() - days * 86_400_000);
  const to = new Date(now.getTime() + 86_400_000);
  const q = new URLSearchParams({ start: "0", limit: "100", startDate: ymd(from), endDate: ymd(to) });
  const res = await f(`${GARMIN_HOST}${SEARCH_PATH}?${q}`, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) resetTokenCache();
  if (!res.ok) throw new Error(`Garmin activity search failed (${res.status}).`);
  const body = (await res.json()) as unknown;
  const list = Array.isArray(body) ? body : ((body as { activityList?: unknown[] })?.activityList ?? []);
  return list
    .map((a) => toActivity(a as Record<string, unknown>))
    .filter((r): r is GarminActivity => r !== null)
    .sort((a, b) => b.startTimeLocal.localeCompare(a.startTimeLocal));
}

// ---------- recovery: sleep, HRV, resting heart rate ----------

export interface RecoveryDay {
  /** The morning the night ended (Garmin's calendar date for sleep). */
  date: string;
  sleepH?: number;
  sleepScore?: number;
  hrvAvg?: number;
  hrvWeeklyAvg?: number;
  /** Garmin's HRV status, e.g. BALANCED, UNBALANCED, LOW, POOR. */
  hrvStatus?: string;
  restingHr?: number;
  /** Steps walked that day (Garmin's all-day count, partial for today). */
  steps?: number;
  stepGoal?: number;
  /** Calories burned through movement that day (active), and in total (active + resting/BMR). */
  activeKcal?: number;
  totalKcal?: number;
  /** When Garmin's cloud last added data to the day, local "YYYY-MM-DDTHH:MM" (today's totals lag the watch until it syncs). */
  asOf?: string;
}

export const SLEEP_PATH = "/sleep-service/sleep/dailySleepSummariesByDate";
export const HRV_PATH = "/hrv-service/hrv/daily";
export const SUMMARY_PATH = "/usersummary-service/v2/dailysummaries";
/** Daily step totals: [{ calendarDate, totalSteps, stepGoal }]. */
export const STEPS_PATH = "/usersummary-service/stats/steps/daily";
/** Fallback for calories when the range summary isn't available: profile → one summary per day. */
export const PROFILE_PATH = "/userprofile-service/socialProfile";
export const DAILY_PATH = "/usersummary-service/usersummary/daily";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** Depth-first search for the first value under any of `keys` (Garmin nests the same fields differently per service). */
/**
 * The day's summary covers from startTimestampLocal for totalDurationInMillis: their sum is when Garmin last
 * added data, capped at endTimestampLocal. Local wall-clock times, so the math runs as if UTC and never converts.
 */
export function coveredUntil(chron: unknown): string | undefined {
  if (!isObj(chron)) return undefined;
  const c = chron as Obj;
  const start = typeof c.startTimestampLocal === "string" ? Date.parse(c.startTimestampLocal.slice(0, 19) + "Z") : NaN;
  const ms = typeof c.totalDurationInMillis === "number" ? c.totalDurationInMillis : NaN;
  if (!Number.isFinite(start) || !Number.isFinite(ms) || ms <= 0) return undefined;
  const end = typeof c.endTimestampLocal === "string" ? Date.parse(c.endTimestampLocal.slice(0, 19) + "Z") : NaN;
  const at = Number.isFinite(end) ? Math.min(start + ms, end) : start + ms;
  return new Date(at).toISOString().slice(0, 16);
}

export function findKey(v: unknown, keys: string[], depth = 0): unknown {
  if (depth > 5 || v == null) return undefined;
  if (Array.isArray(v)) {
    for (const x of v) {
      const r = findKey(x, keys, depth + 1);
      if (r !== undefined) return r;
    }
    return undefined;
  }
  if (!isObj(v)) return undefined;
  for (const k of keys) if (v[k] !== undefined && v[k] !== null) return v[k];
  for (const x of Object.values(v)) {
    if (typeof x === "object") {
      const r = findKey(x, keys, depth + 1);
      if (r !== undefined) return r;
    }
  }
  return undefined;
}

/** A list of per-day records from any of the shapes Garmin answers with (array, {list}, {dailySleepDTO}, {hrvSummaries}…). */
const DAY_RE = /^\d{4}-\d{2}-\d{2}/;
const hasDate = (x: unknown) => isObj(x) && findKey(x, ["calendarDate", "date"]) !== undefined;
export function dayRecords(body: unknown, depth = 0): Obj[] {
  if (depth > 3) return [];
  if (Array.isArray(body)) return body.filter(isObj);
  if (!isObj(body)) return [];
  for (const v of Object.values(body)) if (Array.isArray(v) && v.some(hasDate)) return v.filter(isObj);
  // An object keyed by date: { "2026-12-02": {...}, ... }
  const dated = Object.entries(body).filter(([k, v]) => DAY_RE.test(k) && isObj(v));
  if (dated.length) return dated.map(([k, v]) => ({ calendarDate: k.slice(0, 10), ...(v as Obj) }));
  // A wrapper such as { data: ... } or { data: { values: [...] } }
  for (const k of ["data", "values", "summaries", "dailySummaries", "payload"]) {
    if (body[k] != null && typeof body[k] === "object") {
      const inner = dayRecords(body[k], depth + 1);
      if (inner.length) return inner;
    }
  }
  return hasDate(body) ? [body] : [];
}

const dateOf = (r: Obj): string | undefined => {
  const d = findKey(r, ["calendarDate", "date"]);
  return typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : undefined;
};
const numAt = (r: Obj, keys: string[]) => num(findKey(r, keys));

/** Merge the three services into one row per day. Pure, so it's tested without Garmin. */
export function toRecovery(sleep: unknown, hrv: unknown, summaries: unknown, steps: unknown = null): RecoveryDay[] {
  const days = new Map<string, RecoveryDay>();
  const day = (d: string) => days.get(d) ?? (days.set(d, { date: d }), days.get(d)!);
  for (const r of dayRecords(sleep)) {
    const d = dateOf(r);
    if (!d) continue;
    const secs = numAt(r, ["sleepTimeSeconds", "totalSleepSeconds", "sleepTimeInSeconds", "durationInSeconds"]);
    const scoreRaw = findKey(r, ["overallSleepScore", "sleepScore", "overall"]);
    const score = num(scoreRaw) ?? (isObj(scoreRaw) ? num(scoreRaw.value) : undefined);
    const row = day(d);
    if (secs != null && secs > 0) row.sleepH = Math.round((secs / 3600) * 10) / 10;
    if (score != null) row.sleepScore = Math.round(score);
    const rhr = numAt(r, ["restingHeartRate"]);
    if (rhr != null && row.restingHr == null) row.restingHr = Math.round(rhr);
    const hrvNight = numAt(r, ["avgOvernightHrv"]);
    if (hrvNight != null && row.hrvAvg == null) row.hrvAvg = Math.round(hrvNight);
  }
  for (const r of dayRecords(hrv)) {
    const d = dateOf(r);
    if (!d) continue;
    const row = day(d);
    const last = numAt(r, ["lastNightAvg", "avgOvernightHrv"]);
    const weekly = numAt(r, ["weeklyAvg"]);
    const status = findKey(r, ["status", "hrvStatus"]);
    if (last != null) row.hrvAvg = Math.round(last);
    if (weekly != null) row.hrvWeeklyAvg = Math.round(weekly);
    if (typeof status === "string" && status) row.hrvStatus = status.toUpperCase();
  }
  for (const r of dayRecords(summaries)) {
    const d = dateOf(r);
    if (!d) continue;
    const row = day(d);
    // Older summaries keep these at the top; the current one nests them: { calories: {…}, heartRate: {…} }.
    const hr = isObj(r.heartRate) ? (r.heartRate as Obj) : r;
    const cal = isObj(r.calories) ? (r.calories as Obj) : r;
    const rhr = numAt(r, ["restingHeartRate", "restingHeartRateValue", "currentDayRestingHeartRate"]) ?? numAt(hr, ["restingValue", "resting", "restingHeartRate"]);
    if (rhr != null && rhr > 0) row.restingHr = Math.round(rhr);
    const st = numAt(r, ["totalSteps", "steps"]);
    if (st != null && st >= 0) row.steps = Math.round(st);
    const goal = numAt(r, ["dailyStepGoal", "stepGoal"]);
    if (goal != null && goal > 0) row.stepGoal = Math.round(goal);
    const active = numAt(r, ["activeKilocalories", "activeCalories"]) ?? numAt(cal, ["active", "activeBurned", "burnedActive", "activeKcal"]);
    if (active != null && active >= 0) row.activeKcal = Math.round(active);
    const total = numAt(r, ["totalKilocalories", "totalCalories"]) ?? numAt(cal, ["total", "totalBurned", "burnedTotal", "totalKcal"]);
    if (total != null && total > 0) row.totalKcal = Math.round(total);
    const asOf = coveredUntil(r.wellnessChronology);
    if (asOf) row.asOf = asOf;
  }
  // The steps service answers for days the summary missed; it doesn't overwrite a summary's count.
  for (const r of dayRecords(steps)) {
    const d = dateOf(r);
    if (!d) continue;
    const row = day(d);
    const st = numAt(r, ["totalSteps", "steps"]);
    if (st != null && st >= 0 && row.steps == null) row.steps = Math.round(st);
    const goal = numAt(r, ["stepGoal", "dailyStepGoal"]);
    if (goal != null && goal > 0 && row.stepGoal == null) row.stepGoal = Math.round(goal);
  }
  return [...days.values()].filter((r) => Object.keys(r).length > 1).sort((a, b) => b.date.localeCompare(a.date));
}

export interface RecoveryResult {
  days: RecoveryDay[];
  /** Per source: "ok" or why it failed, so a missing field is easy to trace. */
  sources: Record<string, string>;
  /** Top-level keys of each answer (no values), to adjust field names after the first live call. */
  shapes: Record<string, string[]>;
}

/** Sleep, HRV, resting heart rate, steps and calories for the last `days` days. Each source can fail on its own. */
export async function recentRecovery(apiKey: string, days: number, f: Fetch = fetch, now = new Date()): Promise<RecoveryResult> {
  const token = await getToken(apiKey, f, now.getTime());
  const start = ymd(new Date(now.getTime() - (days - 1) * 86_400_000));
  const end = ymd(now);
  const get = async (url: string): Promise<{ body: unknown; note: string }> => {
    try {
      const res = await f(GARMIN_HOST + url, { headers: { Authorization: `Bearer ${token}` } });
      if (res.status === 401) resetTokenCache();
      if (!res.ok) return { body: null, note: `HTTP ${res.status}` };
      const text = await res.text();
      return { body: text ? JSON.parse(text) : null, note: "ok" };
    } catch (e) {
      return { body: null, note: e instanceof Error ? e.message : "failed" };
    }
  };
  const [sleep, hrv, sum, steps] = await Promise.all([
    get(`${SLEEP_PATH}?startDate=${start}&endDate=${end}`),
    get(`${HRV_PATH}/${start}/${end}`),
    get(`${SUMMARY_PATH}?startDate=${start}&endDate=${end}`),
    get(`${STEPS_PATH}/${start}/${end}`),
  ]);
  // Top-level keys, and for a one-key wrapper ({ data: … }) the keys one level down too, so a missing number can be traced.
  const keys = (b: unknown): string[] => {
    const top = Array.isArray(b) ? (isObj(b[0]) ? Object.keys(b[0]) : []) : isObj(b) ? Object.keys(b) : [];
    if (isObj(b) && top.length === 1) {
      const inner = (b as Obj)[top[0]];
      const first = Array.isArray(inner) ? inner[0] : inner;
      const sub = isObj(first) ? Object.keys(first).slice(0, 40) : [`[${typeof first}]`];
      // One more level for the nested objects that hold the numbers (calories, heartRate, movement…).
      const deep = isObj(first) ? Object.entries(first).filter(([, v]) => isObj(v)).flatMap(([k, v]) => Object.keys(v as Obj).slice(0, 12).map((kk) => `${top[0]}.${k}.${kk}`)) : [];
      return [...top, ...sub.map((k) => `${top[0]}.${k}`), ...deep];
    }
    return top;
  };
  const sources: Record<string, string> = { sleep: sleep.note, hrv: hrv.note, summaries: sum.note, steps: steps.note };
  const shapes: Record<string, string[]> = { sleep: keys(sleep.body), hrv: keys(hrv.body), summaries: keys(sum.body), steps: keys(steps.body) };
  let summaries: unknown = sum.body;
  // No calories from the range summary: ask for one summary per day (the endpoint Garmin Connect itself uses).
  const hasKcal = dayRecords(sum.body).some((r) => numAt(r, ["totalKilocalories", "activeKilocalories"]) != null);
  if (!hasKcal) {
    const profile = await get(PROFILE_PATH);
    sources.profile = profile.note;
    const name = findKey(profile.body, ["displayName", "userName"]);
    if (typeof name === "string" && name) {
      const dates = Array.from({ length: Math.min(days, 10) }, (_, i) => ymd(new Date(now.getTime() - i * 86_400_000)));
      const each = await Promise.all(dates.map((d) => get(`${DAILY_PATH}/${encodeURIComponent(name)}?calendarDate=${d}`)));
      const okDays = each.filter((x) => x.note === "ok" && isObj(x.body)).map((x) => x.body as Obj);
      sources.daily = okDays.length ? `ok (${okDays.length}/${dates.length})` : each[0]?.note ?? "failed";
      shapes.daily = keys(okDays[0]);
      summaries = [...dayRecords(sum.body), ...okDays];
    }
  }
  return { days: toRecovery(sleep.body, hrv.body, summaries, steps.body), sources, shapes };
}
