import type { LogEntry, LogKind, PlanItem } from "../data/model";

/**
 * GL-10: the "Garage Log" Google Sheet is a two-way copy of the plan and the log.
 * Tabs: Plan, Log, Body, Fuel. Every row has id and updatedAt. Pure functions only:
 * the app reads the tabs, `reconcile` decides what changes in the app and what each tab
 * should contain, then the app writes the tabs back.
 *
 * Rules:
 * - A row with no id is new: it is added to the app (and gets an id).
 * - A row whose content differs from the app's copy is a sheet edit. It wins unless the app
 *   changed that entry after the last sync; then the later updatedAt wins (app on a tie).
 * - A row deleted in the sheet does NOT delete anything in the app (it comes back next write).
 * - A row whose id the app no longer has was deleted in the app: it is dropped from the sheet, never
 *   re-added (before Dec 2026 such rows came back as new entries, which resurrected deleted meals).
 *   Only on the very first sync (no lastSyncAt) is an unknown id imported.
 * - Strength sets are read-only in the sheet: they feed progression, so edit them in the app.
 */

export type TabName = "Plan" | "Log" | "Body" | "Fuel";
export const TABS: TabName[] = ["Plan", "Log", "Body", "Fuel"];

export type Cell = string | number;
type Row = Cell[];

export const HEADERS: Record<TabName, string[]> = {
  Plan: ["id", "updatedAt", "start", "end", "title", "area", "status", "detail", "results"],
  Log: ["id", "updatedAt", "date", "kind", "what", "sets (read-only)", "distance (mi)", "duration (min)", "avg HR", "outcome", "note", "source"],
  Body: ["id", "updatedAt", "date", "weight (lb)", "body fat %", "water %", "muscle (lb)", "note", "scale", "waist (in)", "neck (in)"],
  Fuel: ["id", "updatedAt", "date", "time", "meal", "kcal", "protein (g)", "carbs (g)", "fat (g)"],
};

const LOG_KINDS: LogKind[] = ["strength", "run", "mobility"];

export function tabOf(l: LogEntry): TabName {
  return l.kind === "weigh-in" ? "Body" : l.kind === "meal" ? "Fuel" : "Log";
}

/**
 * Text cell. Sheets reads text starting with = + - @ as a formula (a plan note "+5 lb …" came back as
 * #ERROR!), so such text gets a leading apostrophe, which Sheets keeps as plain text.
 */
const s = (v: unknown): string => {
  const t = v == null ? "" : String(v);
  return /^[=+\-@]/.test(t) ? `'${t}` : t;
};
/** A formula error shown in a cell (#ERROR!, #REF!, #N/A …): never copy it into the app. */
export const isSheetError = (v: Cell | undefined): boolean => typeof v === "string" && /^#(ERROR!|REF!|VALUE!|NAME\?|N\/A|DIV\/0!|NUM!|NULL!)$/.test(v.trim());
const n = (v: unknown): Cell => (v == null || v === "" ? "" : Number(v));
const updatedOf = (x: { updatedAt?: string; createdAt?: string }) => x.updatedAt ?? x.createdAt ?? "";

function setsText(l: LogEntry): string {
  if (l.sessionKind === "test") return `test: ${l.sets?.[0]?.reps ?? 0}`;
  return (l.sets ?? []).map((x) => (x.weightKg ? `${x.reps}@${Math.round(x.weightKg * 10) / 10}kg` : String(x.reps))).join(", ");
}

export function planRow(i: PlanItem): Row {
  return [i.id, updatedOf(i), i.start, i.end, i.title, i.area, i.status, s(i.detail), s(i.results)];
}

export function logRow(l: LogEntry): Row {
  switch (tabOf(l)) {
    case "Body":
      return [l.id, updatedOf(l), l.date, n(l.weightLb), n(l.bodyFatPct), n(l.waterPct), n(l.muscleMassLb), s(l.note), s(l.scale), n(l.waistIn), n(l.neckIn)];
    case "Fuel":
      return [l.id, updatedOf(l), l.date, s(l.time), s(l.title), n(l.kcal), n(l.proteinG), n(l.carbsG), n(l.fatG)];
    default:
      return [
        l.id,
        updatedOf(l),
        l.date,
        l.kind,
        s(l.exerciseName ?? l.title),
        l.kind === "strength" ? setsText(l) : "",
        n(l.distanceMi),
        n(l.durationMin),
        n(l.avgHr),
        s(l.outcome),
        s(l.note),
        l.source,
      ];
  }
}

/** Sheets returns formatted strings; compare cells as trimmed text, numbers by value. */
function same(a: Cell | undefined, b: Cell | undefined): boolean {
  // The apostrophe that keeps "+5 lb …" as text isn't shown back by Sheets; an error cell is never an edit.
  if (isSheetError(a) || isSheetError(b)) return true;
  const x = a == null ? "" : String(a).trim().replace(/^'(?=[=+\-@])/, "");
  const y = b == null ? "" : String(b).trim().replace(/^'(?=[=+\-@])/, "");
  if (x === y) return true;
  const nx = Number(x);
  const ny = Number(y);
  return x !== "" && y !== "" && Number.isFinite(nx) && Number.isFinite(ny) && Math.abs(nx - ny) < 1e-9;
}

/** Compare the editable columns only (not id or updatedAt). */
function rowsDiffer(a: Row, b: Row, from = 2): boolean {
  const len = Math.max(a.length, b.length);
  for (let i = from; i < len; i++) if (!same(a[i], b[i])) return true;
  return false;
}

const num = (v: Cell | undefined): number | undefined => {
  if (v == null || String(v).trim() === "") return undefined;
  const x = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(x) ? x : undefined;
};
const str = (v: Cell | undefined): string | undefined => {
  if (isSheetError(v)) return undefined;
  const t = v == null ? "" : String(v).trim().replace(/^'(?=[=+\-@])/, "");
  return t === "" ? undefined : t;
};
const isDate = (v: string | undefined): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Fields a sheet row sets on an entry of that tab. Null when the row is unusable. */
export function fieldsFromRow(tab: TabName, r: Row): Record<string, unknown> | null {
  switch (tab) {
    case "Plan": {
      const start = str(r[2]);
      const title = str(r[4]);
      if (!isDate(start) || !title) return null;
      const end = isDate(str(r[3])) ? str(r[3])! : start;
      const status = str(r[6]);
      return {
        start,
        end: end < start ? start : end,
        title,
        area: str(r[5]) ?? "Plan",
        status: status === "done" || status === "doing" || status === "skipped" ? status : "todo",
        // A cell showing a formula error keeps the app's text instead of blanking it.
        ...(isSheetError(r[7]) ? {} : { detail: str(r[7]) ?? "" }),
        ...(isSheetError(r[8]) ? {} : { results: str(r[8]) ?? "" }),
      };
    }
    case "Body": {
      const date = str(r[2]);
      const w = num(r[3]);
      if (!isDate(date) || w == null) return null;
      return { kind: "weigh-in", date, weightLb: w, bodyFatPct: num(r[4]), waterPct: num(r[5]), muscleMassLb: num(r[6]), note: str(r[7]), scale: str(r[8]), waistIn: num(r[9]), neckIn: num(r[10]) };
    }
    case "Fuel": {
      const date = str(r[2]);
      const kcal = num(r[5]);
      if (!isDate(date) || kcal == null) return null;
      return {
        kind: "meal",
        date,
        time: str(r[3]),
        title: str(r[4]) ?? "Meal",
        kcal,
        proteinG: num(r[6]) ?? 0,
        carbsG: num(r[7]),
        fatG: num(r[8]),
      };
    }
    case "Log": {
      const date = str(r[2]);
      const kind = str(r[3]) as LogKind | undefined;
      if (!isDate(date) || !kind || !LOG_KINDS.includes(kind)) return null;
      // Sets stay as logged in the app; the sheet can change date, title, run numbers, outcome and note.
      return {
        kind,
        date,
        title: str(r[4]),
        distanceMi: num(r[6]),
        durationMin: num(r[7]),
        avgHr: num(r[8]),
        outcome: str(r[9]),
        note: str(r[10]),
      };
    }
  }
}

export interface AppChange {
  collection: "items" | "logs";
  id: string;
  /** "merge" edits an existing entry; "set" creates one. */
  op: "set" | "merge";
  data: Record<string, unknown>;
  tab: TabName;
}

export interface ReconcileResult {
  changes: AppChange[];
  /** Full contents for each tab after applying the changes, header first. */
  tabs: Record<TabName, Row[]>;
  added: number;
  edited: number;
  skipped: number;
}

/**
 * Decide what the sheet changes in the app, and what the sheet should hold afterwards.
 * `sheet` is each tab as read (header row first; missing tab = []).
 * `lastSyncAt` is when this app last wrote the sheet ("" for never).
 */
export function reconcile(
  items: PlanItem[],
  logs: LogEntry[],
  sheet: Partial<Record<TabName, Row[]>>,
  lastSyncAt: string,
  now: string,
  newId: (tab: TabName) => string
): ReconcileResult {
  const changes: AppChange[] = [];
  let added = 0;
  let edited = 0;
  let skipped = 0;

  const sessions = items.filter((i) => i.kind === "session");
  const itemById = new Map(items.map((i) => [i.id, i]));
  const logById = new Map(logs.map((l) => [l.id, l]));

  for (const tab of TABS) {
    const rows = (sheet[tab] ?? []).slice(1); // drop header
    for (const r of rows) {
      if (!r || r.every((c) => String(c ?? "").trim() === "")) continue;
      const id = str(r[0]);
      const fields = fieldsFromRow(tab, r);
      const existing = id ? (tab === "Plan" ? itemById.get(id) : logById.get(id)) : undefined;

      if (!existing) {
        // An id the app doesn't have after a previous sync = deleted in the app: let the row go.
        if (id && lastSyncAt) {
          skipped++;
          continue;
        }
        // New in the sheet (no id, or the first sync of a sheet made elsewhere).
        if (!fields) {
          skipped++;
          continue;
        }
        const nid = id ?? newId(tab);
        if (tab === "Plan") {
          changes.push({
            collection: "items",
            id: nid,
            op: "set",
            tab,
            data: { kind: "session", owner: "me", ...fields, updatedAt: now, updatedBy: "sheet" },
          });
        } else {
          changes.push({ collection: "logs", id: nid, op: "set", tab, data: { ...fields, source: "app", createdAt: now, updatedAt: now, via: "sheet" } });
        }
        added++;
        continue;
      }

      const appRow = tab === "Plan" ? planRow(existing as PlanItem) : logRow(existing as LogEntry);
      if (!rowsDiffer(appRow, r)) continue;
      if (!fields) {
        skipped++;
        continue;
      }
      const appUpdated = updatedOf(existing as { updatedAt?: string; createdAt?: string });
      const appChangedSinceSync = !lastSyncAt || appUpdated > lastSyncAt;
      if (appChangedSinceSync) {
        // Both sides changed: the later updatedAt wins; the app wins a tie or a blank sheet time.
        const sheetUpdated = str(r[1]) ?? "";
        if (!(sheetUpdated > appUpdated)) continue;
      }
      const data: Record<string, unknown> = { ...fields, updatedAt: now };
      if (tab === "Plan") data.updatedBy = "sheet";
      delete data.kind; // never change an entry's kind from the sheet
      changes.push({ collection: tab === "Plan" ? "items" : "logs", id: existing.id, op: "merge", tab, data });
      edited++;
    }
  }

  // The app after the changes, rendered back into the tabs.
  const nextItems = new Map(sessions.map((i) => [i.id, i]));
  const nextLogs = new Map(logs.filter((l) => l.kind !== "photo-set").map((l) => [l.id, l]));
  for (const c of changes) {
    if (c.collection === "items") {
      const prev = nextItems.get(c.id);
      nextItems.set(c.id, { ...(prev ?? ({} as PlanItem)), ...(c.data as Partial<PlanItem>), id: c.id } as PlanItem);
    } else {
      const prev = nextLogs.get(c.id);
      nextLogs.set(c.id, { ...(prev ?? ({} as LogEntry)), ...(c.data as Partial<LogEntry>), id: c.id } as LogEntry);
    }
  }
  const tabs: Record<TabName, Row[]> = { Plan: [HEADERS.Plan], Log: [HEADERS.Log], Body: [HEADERS.Body], Fuel: [HEADERS.Fuel] };
  [...nextItems.values()]
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title))
    .forEach((i) => tabs.Plan.push(planRow(i)));
  [...nextLogs.values()]
    .sort((a, b) => (a.date + (a.time ?? "") + a.createdAt).localeCompare(b.date + (b.time ?? "") + b.createdAt))
    .forEach((l) => tabs[tabOf(l)].push(logRow(l)));

  return { changes, tabs, added, edited, skipped };
}

/** Pad a tab's new rows with blank rows so rows left over from a longer previous write are cleared. */
export function padRows(rows: Row[], previousLength: number, width: number): Row[] {
  const out = rows.map((r) => [...r, ...Array(Math.max(0, width - r.length)).fill("")]);
  for (let i = rows.length; i < previousLength; i++) out.push(Array(width).fill(""));
  return out;
}

/** A1 column letter for a 1-based column count (up to 26 is enough here). */
export function colLetter(nCols: number): string {
  return String.fromCharCode(64 + Math.min(26, Math.max(1, nCols)));
}
