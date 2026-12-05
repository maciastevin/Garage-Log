import { localToday } from "../engine/dates";
import { useEffect, useRef } from "react";
import type { McpLike } from "../data/backend";
import type { AppState, Settings } from "../data/model";
import { useData } from "../data/store";
import { logError } from "./errors";
import { DRIVE, findId } from "./mcp";

/**
 * D2: once a week, a full JSON backup (the same file as Settings → Download backup) goes to the
 * Drive folder "Garage Log Backups". Runs a minute after the app opens, only in the synced app.
 * Restore it with Settings → Restore from backup.
 */
export const BACKUP_FOLDER = "Garage Log Backups";
export const BACKUP_EVERY_DAYS = 7;

export function backupDue(backup: Settings["backup"], now = Date.now()): boolean {
  if (!backup?.lastAt) return true;
  return now - Date.parse(backup.lastAt) >= BACKUP_EVERY_DAYS * 86_400_000;
}

export async function runBackup(mcp: McpLike, state: AppState): Promise<NonNullable<Settings["backup"]>> {
  let folderId = state.settings.backup?.folderId;
  if (!folderId) {
    const made = await mcp.callTool(DRIVE, "create_file", { title: BACKUP_FOLDER, contentMimeType: "application/vnd.google-apps.folder" });
    folderId = findId(made.payload) ?? undefined;
    if (!folderId) throw { code: "tool_error", message: "Drive made the backup folder but didn't return its id." };
  }
  const day = localToday();
  const res = await mcp.callTool(DRIVE, "create_file", {
    title: `Garage Log backup ${day}.json`,
    parentId: folderId,
    textContent: JSON.stringify({ version: 2, ...state }),
    contentMimeType: "application/json",
  });
  return { folderId, lastAt: new Date().toISOString(), lastFileId: findId(res.payload) ?? undefined };
}

export function useAutoBackup(): void {
  const { runtime, loading, state, actions } = useData();
  const ref = useRef({ state, actions });
  ref.current = { state, actions };
  const tried = useRef(false);
  useEffect(() => {
    const mcp = runtime?.mcp;
    if (!mcp || loading || runtime?.backend.mode !== "cloud" || tried.current) return;
    if (!backupDue(ref.current.state.settings.backup)) return;
    const t = setTimeout(async () => {
      if (tried.current) return;
      tried.current = true; // once per app open
      const { state: st, actions: act } = ref.current;
      try {
        const backup = await runBackup(mcp, st);
        await act.saveSettings({ backup });
      } catch (e) {
        logError("weekly Drive backup", e);
        const msg = (e as { message?: string })?.message ?? "Backup failed.";
        await act.saveSettings({ backup: { ...st.settings.backup, error: msg } }).catch(() => undefined);
      }
    }, 60_000);
    return () => clearTimeout(t);
  }, [runtime, loading]);
}
