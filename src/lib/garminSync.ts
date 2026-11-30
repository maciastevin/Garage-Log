import { useEffect, useRef, useSyncExternalStore } from "react";
import { useData } from "../data/store";
import { connectorActivities, connectorRunsToLogs } from "../engine/garmin";
import { planRunImport } from "../engine/garminMatch";
import { mcpErrorText } from "./mcp";

/** Display name of the custom connector in claude.ai (must match exactly) and its one tool. */
export const GARMIN_SERVER = "Garage Log Garmin";
export const GARMIN_TOOL = "garmin_recent_runs";
/** All activity types (strength, yoga, walks…); used when the connector has it, else runs only. */
export const GARMIN_ACTIVITIES_TOOL = "garmin_recent_activities";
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
  const { runtime, loading, actions, state } = useData();
  const actionsRef = useRef({ actions, state });
  actionsRef.current = { actions, state };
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
        let runs;
        let others: import("../data/model").GarminActivity[] = [];
        try {
          const res = await mcp.callTool(GARMIN_SERVER, GARMIN_ACTIVITIES_TOOL, { days: LOOKBACK_DAYS });
          ({ runs, others } = connectorActivities(res.payload));
        } catch (e) {
          // Older connector (runs only) or tool not allowed yet: fall back to runs.
          const code = (e as { code?: string })?.code ?? "";
          if (QUIET_CODES.has(code)) throw e;
          const res = await mcp.callTool(GARMIN_SERVER, GARMIN_TOOL, { days: LOOKBACK_DAYS });
          runs = connectorRunsToLogs(res.payload);
        }
        const { state: st, actions: act } = actionsRef.current;
        // Runs: link to the day's planned run, merge into a run you logged by hand, never add twice.
        const plan = planRunImport(runs, st.logs, st.items);
        const added = await act.addLogs(plan.create);
        for (const m of plan.merge) await act.updateLog(m.logId, m.patch);
        for (const id of plan.complete) await act.updateItem(id, { status: "done", doneAt: new Date().toISOString() });
        // Everything else waits to be attached to a workout.
        const kept = others.length ? await act.saveGarminActivities(others) : 0;
        setStatus({ state: "ok", lastSyncAt: new Date().toISOString(), lastAdded: added + plan.merge.length + kept });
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
