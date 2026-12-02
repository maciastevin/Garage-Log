import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type AppState } from "../data/model";
import { backupDue, runBackup } from "./autoBackup";

describe("weekly Drive backup", () => {
  it("is due with no backup, or 7+ days after the last", () => {
    const now = Date.parse("2026-12-09T12:00:00Z");
    expect(backupDue(undefined, now)).toBe(true);
    expect(backupDue({ lastAt: "2026-12-03T12:00:00Z" }, now)).toBe(false);
    expect(backupDue({ lastAt: "2026-12-02T12:00:00Z" }, now)).toBe(true);
  });
  it("makes the folder once, then writes the backup file into it", async () => {
    const calls: { tool: string; args: Record<string, unknown> }[] = [];
    const mcp = { callTool: async (_s: string, tool: string, args: Record<string, unknown>) => (calls.push({ tool, args }), { payload: { id: calls.length === 1 ? "folder1" : "file1" } }) };
    const state = { settings: DEFAULT_SETTINGS, logs: [{ id: "l1" }] } as unknown as AppState;
    const b = await runBackup(mcp as never, state);
    expect(b).toMatchObject({ folderId: "folder1", lastFileId: "file1" });
    expect(calls[0].args.contentMimeType).toBe("application/vnd.google-apps.folder");
    expect(calls[1].args.parentId).toBe("folder1");
    expect(JSON.parse(calls[1].args.textContent as string)).toMatchObject({ version: 2, logs: [{ id: "l1" }] });
    calls.length = 0;
    await runBackup(mcp as never, { ...state, settings: { ...DEFAULT_SETTINGS, backup: { folderId: "folder1" } } } as AppState);
    expect(calls).toHaveLength(1);
  });
});
