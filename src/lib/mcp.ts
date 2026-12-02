import type { McpLike } from "../data/backend";
import type { LogEntry, Settings } from "../data/model";
import { logsToRows, SHEET_HEADER, toCsv } from "../engine/sheet";

export const DRIVE = "Google Drive";
export const SHEETS = "Google Sheets";

/** A plain-language message for a connector failure, by error code. */
export function mcpErrorText(e: unknown, server: string): string {
  const code = (e as { code?: string })?.code;
  switch (code) {
    case "needs_reauth":
      return `${server} needs reconnecting: claude.ai → Settings → Connectors.`;
    case "server_not_connected":
    case "server_not_found":
      return `Add the ${server} connector in claude.ai → Settings → Connectors.`;
    case "selection_required":
      return `Choose which ${server} account to use in the prompt Claude shows, then try again.`;
    case "approval_required":
    case "consent_required":
    case "not_in_manifest":
      return `Garage Log needs your OK to use ${server}. Tap again and choose Allow.`;
    case "blocked_by_policy":
      return `Your organization blocks ${server} here.`;
    case "server_unavailable":
      return `${server} didn't answer. Check the sheet before trying again.`;
    case "tool_error":
      return `${server} refused: ${(e as { message?: string }).message ?? "unknown error"}`;
    case "not_granted":
    case "capability_disabled":
    case "capability_removed":
      return "Connectors only work when Garage Log is opened inside Claude.";
    default:
      return `${server} failed. Check the sheet before trying again.`;
  }
}

export function findId(p: unknown): string | null {
  if (!p || typeof p !== "object") return null;
  const o = p as Record<string, unknown>;
  if (typeof o.id === "string") return o.id;
  for (const k of ["file", "result", "data"]) {
    const inner = findId(o[k]);
    if (inner) return inner;
  }
  return null;
}

/**
 * First run: create a Google Sheet with every log. After that: append only logs
 * created since the last export.
 */
export async function exportToDrive(
  mcp: McpLike,
  logs: LogEntry[],
  settings: Settings
): Promise<{ drive: NonNullable<Settings["drive"]>; added: number }> {
  const now = new Date().toISOString();
  if (!settings.drive) {
    const rows = [SHEET_HEADER, ...logsToRows(logs, settings.weightUnit)];
    const res = await mcp.callTool(DRIVE, "create_file", {
      title: "Garage Log — training log",
      textContent: toCsv(rows),
      contentMimeType: "text/csv",
    });
    const id = findId(res.payload);
    if (!id) throw { code: "tool_error", message: "Drive created the file but didn't return its id." };
    const p = res.payload as Record<string, unknown>;
    const link = typeof p?.webViewLink === "string" && p.webViewLink.startsWith("https://") ? p.webViewLink : null;
    return {
      drive: { spreadsheetId: id, url: link ?? `https://docs.google.com/spreadsheets/d/${id}/edit`, lastExportAt: now },
      added: logs.length,
    };
  }
  const fresh = logs.filter((l) => l.createdAt > settings.drive!.lastExportAt);
  if (fresh.length) {
    await mcp.callTool(SHEETS, "append_values", {
      spreadsheetId: settings.drive.spreadsheetId,
      range: "A1",
      values: logsToRows(fresh, settings.weightUnit),
    });
  }
  return { drive: { ...settings.drive, lastExportAt: now }, added: fresh.length };
}
