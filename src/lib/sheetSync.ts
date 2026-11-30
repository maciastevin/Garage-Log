import { useEffect, useRef, useSyncExternalStore } from "react";
import type { McpLike } from "../data/backend";
import type { AppState, Settings } from "../data/model";
import { newId, useData } from "../data/store";
import { colLetter, HEADERS, padRows, reconcile, TABS, type AppChange, type TabName } from "../engine/sheetSync";
import { DRIVE, mcpErrorText, SHEETS } from "./mcp";

/** GL-10: the two-way "Garage Log" Google Sheet. */

export interface SheetStatus {
  state: "idle" | "syncing" | "ok" | "error";
  message?: string;
  lastAdded?: number;
  lastEdited?: number;
}

let status: SheetStatus = { state: "idle" };
const listeners = new Set<() => void>();
function setStatus(next: SheetStatus) {
  status = next;
  listeners.forEach((l) => l());
}
export function useSheetStatus(): SheetStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status
  );
}

/** Find the first array of rows (`values`) anywhere in a connector payload. */
export function findValues(p: unknown): string[][] {
  if (!p || typeof p !== "object") return [];
  const o = p as Record<string, unknown>;
  if (Array.isArray(o.values)) return o.values as string[][];
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (v && typeof v === "object") {
      const inner = findValues(v);
      if (inner.length) return inner;
    }
  }
  return [];
}

function findId(p: unknown): string | null {
  if (!p || typeof p !== "object") return null;
  const o = p as Record<string, unknown>;
  if (typeof o.id === "string") return o.id;
  if (typeof o.spreadsheetId === "string") return o.spreadsheetId;
  for (const k of ["file", "result", "data"]) {
    const inner = findId(o[k]);
    if (inner) return inner;
  }
  return null;
}

/** Sheet ids and titles from a get_spreadsheet payload. */
function findSheets(p: unknown): { sheetId: number; title: string }[] {
  const out: { sheetId: number; title: string }[] = [];
  const walk = (x: unknown) => {
    if (!x || typeof x !== "object") return;
    if (Array.isArray(x)) return x.forEach(walk);
    const o = x as Record<string, unknown>;
    const props = o.properties as Record<string, unknown> | undefined;
    if (props && typeof props.sheetId === "number" && typeof props.title === "string") out.push({ sheetId: props.sheetId, title: props.title });
    Object.values(o).forEach(walk);
  };
  walk(p);
  return out;
}

const csv = (rows: string[][]) => rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\n");

/** Create the "Garage Log" sheet with Plan, Log, Body and Fuel tabs. */
export async function createSheet(mcp: McpLike): Promise<NonNullable<Settings["sheet"]>> {
  const res = await mcp.callTool(DRIVE, "create_file", {
    title: "Garage Log",
    textContent: csv([HEADERS.Plan]),
    contentMimeType: "text/csv",
  });
  const spreadsheetId = findId(res.payload);
  if (!spreadsheetId) throw { code: "tool_error", message: "Drive made the sheet but didn't return its id." };
  const info = await mcp.callTool(SHEETS, "get_spreadsheet", { spreadsheetId, fields: ["sheets.properties.sheetId", "sheets.properties.title"] });
  const first = findSheets(info.payload)[0];
  const requests: Record<string, unknown>[] = [];
  if (first && first.title !== "Plan") {
    requests.push({ updateSheetProperties: { properties: { sheetId: first.sheetId, title: "Plan", gridProperties: { frozenRowCount: 1 } }, fields: "title,gridProperties.frozenRowCount" } });
  }
  for (const t of TABS.filter((t) => t !== "Plan")) {
    requests.push({ addSheet: { properties: { title: t, gridProperties: { frozenRowCount: 1 } } } });
  }
  await mcp.callTool(SHEETS, "update_spreadsheet", { spreadsheetId, requests });
  return { spreadsheetId, url: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`, lastSyncAt: "", rowCounts: {} };
}

/**
 * One sync: read every tab, apply sheet additions and edits to the app, then rewrite every tab from the app.
 * Returns the new sheet settings.
 */
export async function syncSheet(
  mcp: McpLike,
  state: AppState,
  apply: (changes: AppChange[]) => Promise<void>
): Promise<{ sheet: NonNullable<Settings["sheet"]>; added: number; edited: number; skipped: number }> {
  const sheet = state.settings.sheet;
  if (!sheet) throw new Error("No sheet yet.");
  const read: Partial<Record<TabName, string[][]>> = {};
  for (const t of TABS) {
    const res = await mcp.callTool(SHEETS, "get_values", { spreadsheetId: sheet.spreadsheetId, range: `${t}!A1:${colLetter(HEADERS[t].length)}10000` });
    read[t] = findValues(res.payload);
  }
  const now = new Date().toISOString();
  const r = reconcile(state.items, state.logs, read, sheet.lastSyncAt, now, (tab) => newId(tab === "Plan" ? "sheet-" : "l-"));
  if (r.changes.length) await apply(r.changes);

  const rowCounts: NonNullable<Settings["sheet"]>["rowCounts"] = {};
  for (const t of TABS) {
    const width = HEADERS[t].length;
    const prev = Math.max(sheet.rowCounts?.[t] ?? 0, read[t]?.length ?? 0);
    const values = padRows(r.tabs[t], prev, width);
    await mcp.callTool(SHEETS, "update_values", {
      spreadsheetId: sheet.spreadsheetId,
      range: `${t}!A1:${colLetter(width)}${values.length}`,
      values,
    });
    rowCounts[t] = r.tabs[t].length;
  }
  return { sheet: { ...sheet, lastSyncAt: now, rowCounts }, added: r.added, edited: r.edited, skipped: r.skipped };
}

let syncNow: (() => Promise<void>) | null = null;
/** Manual "Sync now" from Settings. */
export function requestSheetSync(): Promise<void> {
  return syncNow ? syncNow() : Promise.resolve();
}

const QUIET = new Set(["server_not_connected", "server_not_found", "not_granted", "capability_disabled", "capability_removed"]);
const AFTER_CHANGE_MS = 30_000;

/**
 * Keep the sheet current: sync when the app opens (reads back what you typed in the sheet),
 * then 30 s after the app's data changes, while the app is visible.
 */
export function useSheetSync(): void {
  const { runtime, loading, state, actions } = useData();
  const ref = useRef({ state, actions });
  ref.current = { state, actions };
  const busy = useRef(false);
  const stopped = useRef(false);
  const lastSeen = useRef<string>("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasSheet = !!state.settings.sheet;

  useEffect(() => {
    const mcp = runtime?.mcp;
    if (!mcp || loading || !hasSheet) {
      syncNow = null;
      return;
    }
    stopped.current = false;
    const run = async () => {
      if (busy.current) return;
      busy.current = true;
      setStatus({ ...status, state: "syncing" });
      try {
        const { state: st, actions: act } = ref.current;
        const r = await syncSheet(mcp, st, act.applySheetChanges);
        await act.saveSettings({ sheet: r.sheet });
        setStatus({ state: "ok", lastAdded: r.added, lastEdited: r.edited, message: r.skipped ? `${r.skipped} sheet row${r.skipped === 1 ? "" : "s"} couldn't be read (check the date and number columns).` : undefined });
      } catch (e) {
        const code = (e as { code?: string })?.code ?? "";
        if (QUIET.has(code)) stopped.current = true;
        setStatus({ state: "error", message: code ? mcpErrorText(e, SHEETS) : e instanceof Error ? e.message : "Sheet sync failed." });
      } finally {
        busy.current = false;
      }
    };
    syncNow = run;
    run();
    return () => {
      syncNow = null;
    };
  }, [runtime, loading, hasSheet]);

  // Write changes to the sheet 30 s after the app's data changes (debounced).
  const fingerprint = `${state.items.length}:${state.logs.length}:${state.items.reduce((m, i) => (i.updatedAt && i.updatedAt > m ? i.updatedAt : m), "")}:${state.logs.reduce((m, l) => {
    const t = l.updatedAt ?? l.createdAt;
    return t > m ? t : m;
  }, "")}`;
  useEffect(() => {
    if (!hasSheet || loading || stopped.current) return;
    if (!lastSeen.current) {
      lastSeen.current = fingerprint;
      return;
    }
    if (fingerprint === lastSeen.current) return;
    lastSeen.current = fingerprint;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (document.visibilityState === "visible" && syncNow) syncNow();
    }, AFTER_CHANGE_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [fingerprint, hasSheet, loading]);
}
