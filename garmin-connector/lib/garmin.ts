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
