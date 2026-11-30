import { useEffect, useRef, useSyncExternalStore } from "react";
import { useData } from "../data/store";
import { connectorRunsToLogs } from "../engine/garmin";
import { mcpErrorText } from "./mcp";

/** Display name of the custom connector in claude.ai (must match exactly) and its one tool. */
export const GARMIN_SERVER = "Garage Log Garmin";
export const GARMIN_TOOL = "garmin_recent_runs";
const EVERY_MS = 3 * 60 * 1000;
const LOOKBACK_DAYS = 14;

export interface GarminSyncStatus {
  state: "idle" | "syncing" | "ok" | "not-connected" | "error";
  lastSyncAt?: string;
  lastAdded?: number;
  message?: string;
}

let status: GarminSyncStatus = { state: "idle" };
const listeners = new Set<() => void>();
function setStatus(next: GarminSyncStatus) {
  status = next;
  listeners.forEach((l) => l());
}

export function useGarminStatus(): GarminSyncStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status
  );
}

let syncNow: (() => Promise<void>) | null = null;
/** Manual "Sync now" from Settings. */
export function requestGarminSync(): Promise<void> {
  return syncNow ? syncNow() : Promise.resolve();
}

const QUIET_CODES = new Set(["server_not_connected", "server_not_found", "not_granted", "capability_disabled", "capability_removed"]);

/**
 * Pull recent Garmin runs through the personal connector: once when the app opens,
 * then every 3 minutes while it is visible. Runs keep the CSV-import ids, so nothing lands twice.
 */
export function useGarminSync(): void {
  const { runtime, loading, actions } = useData();
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const busy = useRef(false);
  const stopped = useRef(false);

  useEffect(() => {
    const mcp = runtime?.mcp;
    if (!mcp || loading) return;
    stopped.current = false;

    const run = async () => {
      if (busy.current) return;
      busy.current = true;
      setStatus({ ...status, state: "syncing" });
      try {
        const res = await mcp.callTool(GARMIN_SERVER, GARMIN_TOOL, { days: LOOKBACK_DAYS });
        const logs = connectorRunsToLogs(res.payload);
        const added = await actionsRef.current.addLogs(logs);
        setStatus({ state: "ok", lastSyncAt: new Date().toISOString(), lastAdded: added });
      } catch (e) {
        const code = (e as { code?: string })?.code ?? "";
        if (QUIET_CODES.has(code)) {
          stopped.current = true; // connector not added yet: don't retry until the app is reopened
          setStatus({ state: "not-connected", message: mcpErrorText(e, GARMIN_SERVER) });
        } else {
          setStatus({
            ...status,
            state: "error",
            message: code ? mcpErrorText(e, GARMIN_SERVER) : e instanceof Error ? e.message : "Garmin sync failed.",
          });
        }
      } finally {
        busy.current = false;
      }
    };

    syncNow = async () => {
      stopped.current = false;
      await run();
    };

    void run();
    const timer = setInterval(() => {
      if (!stopped.current && document.visibilityState === "visible") void run();
    }, EVERY_MS);
    const onVisible = () => {
      if (stopped.current || document.visibilityState !== "visible") return;
      const last = status.lastSyncAt ? Date.parse(status.lastSyncAt) : 0;
      if (Date.now() - last > EVERY_MS - 30_000) void run();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      syncNow = null;
    };
  }, [runtime, loading]);
}
