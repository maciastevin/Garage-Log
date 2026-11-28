import type { LogEntry } from "../data/model";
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
  const iTime = col("time") >= 0 ? col("time") : col("moving time");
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
