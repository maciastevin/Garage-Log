import type { GarminActivity, LogEntry } from "../data/model";
import { KM_PER_MI } from "../data/model";

/** Minimal RFC 4180 CSV parser (quotes, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim() !== "")) rows.push(row);
  return rows;
}

/** "00:32:15", "32:15", "1:02:03.4" → minutes. */
export function parseDuration(s: string): number | undefined {
  const parts = s.trim().split(":").map(Number);
  if (!parts.length || parts.some((n) => Number.isNaN(n))) return undefined;
  const secs = parts.reduce((acc, n) => acc * 60 + n, 0);
  return Math.round((secs / 60) * 10) / 10;
}

function num(s: string | undefined): number | undefined {
  if (s == null) return undefined;
  const n = parseFloat(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : undefined;
}

/**
 * Parse a Garmin Connect "Activities → Export CSV" file into run logs.
 * Keeps running activities (Running, Trail Running, Treadmill Running, …).
 * `unit` is the distance unit the export was made in.
 */
export function parseGarminCsv(text: string, unit: "mi" | "km", now = new Date().toISOString()): LogEntry[] {
  const rows = parseCsv(text.replace(/^﻿/, ""));
  if (rows.length < 2) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const iType = col("activity type");
  const iDate = col("date");
  const iTitle = col("title");
  const iDist = col("distance");
  // Moving time first, like the connector, so the same run shows the same pace from either source.
  const iTime = col("moving time") >= 0 ? col("moving time") : col("time");
  const iHr = col("avg hr");
  if (iType < 0 || iDate < 0 || iDist < 0) throw new Error("This doesn't look like a Garmin Connect activities export.");

  const out: LogEntry[] = [];
  for (const r of rows.slice(1)) {
    const type = (r[iType] ?? "").trim();
    if (!/run/i.test(type)) continue;
    const stamp = (r[iDate] ?? "").trim(); // "2026-11-20 06:31:04"
    const date = stamp.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const dist = num(r[iDist]);
    if (!dist) continue;
    const miles = unit === "km" ? dist / KM_PER_MI : dist;
    out.push({
      id: `garmin-${stamp.replace(/[^0-9]/g, "")}`,
      date,
      kind: "run",
      createdAt: now,
      source: "garmin",
      title: (iTitle >= 0 ? r[iTitle]?.trim() : "") || type,
      distanceMi: Math.round(miles * 100) / 100,
      durationMin: iTime >= 0 ? parseDuration(r[iTime] ?? "") : undefined,
      avgHr: iHr >= 0 ? num(r[iHr]) : undefined,
    });
  }
  return out;
}

/** The run shape the Garage Log Garmin connector returns (garmin-connector/lib/garmin.ts). */
interface ConnectorRun {
  id?: unknown;
  date?: unknown;
  title?: unknown;
  distanceMi?: unknown;
  durationMin?: unknown;
  avgHr?: unknown;
}

/** Find `{ runs: [...] }` in a connector payload: plain, under structuredContent, or as JSON text content. */
function findRuns(payload: unknown, depth = 0): ConnectorRun[] | null {
  if (depth > 3 || payload == null) return null;
  if (typeof payload === "string") {
    try {
      return findRuns(JSON.parse(payload), depth + 1);
    } catch {
      return null;
    }
  }
  if (typeof payload !== "object") return null;
  const o = payload as Record<string, unknown>;
  if (Array.isArray(o.runs)) return o.runs as ConnectorRun[];
  if (o.structuredContent) return findRuns(o.structuredContent, depth + 1);
  if (Array.isArray(o.content)) {
    for (const c of o.content as { text?: unknown }[]) {
      const r = findRuns(c?.text, depth + 1);
      if (r) return r;
    }
  }
  return null;
}

/** Connector payload → run logs (ids match the CSV import, so nothing lands twice). */
export function connectorRunsToLogs(payload: unknown, now = new Date().toISOString()): LogEntry[] {
  const runs = findRuns(payload);
  if (!runs) throw new Error("The Garmin connector answered in a shape Garage Log doesn't recognise.");
  const out: LogEntry[] = [];
  for (const r of runs) {
    const id = typeof r.id === "string" && /^garmin-\d{8,14}$/.test(r.id) ? r.id : null;
    const date = typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : null;
    const dist = typeof r.distanceMi === "number" && r.distanceMi > 0 ? r.distanceMi : null;
    if (!id || !date || !dist) continue;
    out.push({
      id,
      date,
      kind: "run",
      createdAt: now,
      source: "garmin",
      title: typeof r.title === "string" && r.title ? r.title : "Run",
      distanceMi: Math.round(dist * 100) / 100,
      durationMin: typeof r.durationMin === "number" ? r.durationMin : undefined,
      avgHr: typeof r.avgHr === "number" ? r.avgHr : undefined,
    });
  }
  return out;
}

function findActivities(p: unknown): Record<string, unknown>[] | null {
  if (!p || typeof p !== "object") return null;
  const o = p as Record<string, unknown>;
  if (Array.isArray(o.activities)) return o.activities as Record<string, unknown>[];
  for (const k of ["structuredContent", "result", "data"]) {
    const inner = findActivities(o[k]);
    if (inner) return inner;
  }
  if (Array.isArray(o.content)) {
    for (const c of o.content as { type?: string; text?: string }[]) {
      if (c?.type === "text" && typeof c.text === "string" && c.text.trim().startsWith("{")) {
        try {
          const inner = findActivities(JSON.parse(c.text));
          if (inner) return inner;
        } catch {
          /* not JSON */
        }
      }
    }
  }
  return null;
}

/**
 * The garmin_recent_activities answer → run logs (moving time when Garmin has it, so walk breaks
 * don't slow the pace) and the other activities, kept aside for linking to a workout.
 */
export function connectorActivities(payload: unknown, now = new Date().toISOString()): { runs: LogEntry[]; others: GarminActivity[] } {
  const list = findActivities(payload);
  if (!list) throw new Error("The Garmin connector answered in a shape Garage Log doesn't recognise.");
  const runs: LogEntry[] = [];
  const others: GarminActivity[] = [];
  for (const a of list) {
    const id = typeof a.id === "string" && /^garmin-\d{8,14}$/.test(a.id) ? a.id : null;
    const date = typeof a.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.date) ? a.date : null;
    const type = typeof a.typeKey === "string" ? a.typeKey : "other";
    if (!id || !date) continue;
    const n = (k: string) => (typeof a[k] === "number" && Number.isFinite(a[k] as number) ? (a[k] as number) : undefined);
    if (/run/i.test(type)) {
      const dist = n("distanceMi");
      if (!dist) continue;
      runs.push({
        id,
        date,
        kind: "run",
        createdAt: now,
        source: "garmin",
        title: typeof a.title === "string" && a.title ? a.title : "Run",
        distanceMi: Math.round(dist * 100) / 100,
        durationMin: n("movingMin") ?? n("durationMin"),
        avgHr: n("avgHr"),
      });
    } else {
      others.push({
        id,
        activityId: typeof a.activityId === "string" ? a.activityId : id,
        date,
        startTimeLocal: typeof a.startTimeLocal === "string" ? a.startTimeLocal : date,
        typeKey: type,
        title: typeof a.title === "string" && a.title ? a.title : type.replace(/_/g, " "),
        durationMin: n("durationMin"),
        movingMin: n("movingMin"),
        distanceMi: n("distanceMi"),
        avgHr: n("avgHr"),
        maxHr: n("maxHr"),
        calories: n("calories"),
      });
    }
  }
  return { runs, others };
}
