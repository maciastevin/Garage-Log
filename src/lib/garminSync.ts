import { useEffect, useRef, useSyncExternalStore } from "react";
import { useData } from "../data/store";
import { connectorActivities, connectorRunsToLogs } from "../engine/garmin";
import { planRunImport } from "../engine/garminMatch";
import { mcpErrorText } from "./mcp";
import type { RecoveryDay } from "../data/model";

/** The connector's garmin_recovery answer → recovery rows (id = date). */
export function recoveryDays(payload: unknown): RecoveryDay[] {
  const list = findDays(payload) ?? [];
  const at = new Date().toISOString();
  return list
    .filter((d): d is Record<string, unknown> => typeof d === "object" && d !== null && typeof (d as { date?: unknown }).date === "string")
    .map((d) => {
      const n = (k: string) => (typeof d[k] === "number" ? (d[k] as number) : undefined);
      return { id: d.date as string, date: d.date as string, sleepH: n("sleepH"), sleepScore: n("sleepScore"), hrvAvg: n("hrvAvg"), hrvWeeklyAvg: n("hrvWeeklyAvg"), hrvStatus: typeof d.hrvStatus === "string" ? d.hrvStatus : undefined, restingHr: n("restingHr"), steps: n("steps"), stepGoal: n("stepGoal"), activeKcal: n("activeKcal"), totalKcal: n("totalKcal"), asOf: typeof d.asOf === "string" ? d.asOf : undefined, fetchedAt: at };
    })
    .map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)) as unknown as RecoveryDay);
}
/** The tool's per-endpoint notes ("ok" or the HTTP error), kept so a missing number can be traced. */
export function recoverySources(payload: unknown): Record<string, unknown> | undefined {
  const o = findObj(payload);
  if (!o) return undefined;
  const out: Record<string, unknown> = {};
  if (o.sources && typeof o.sources === "object") out.sources = o.sources;
  if (o.shapes && typeof o.shapes === "object") out.shapes = o.shapes;
  return Object.keys(out).length ? out : undefined;
}
function findObj(payload: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 3 || payload == null) return null;
  if (typeof payload === "string") {
    try {
      return findObj(JSON.parse(payload), depth + 1);
    } catch {
      return null;
    }
  }
  if (typeof payload !== "object") return null;
  const o = payload as Record<string, unknown>;
  if (Array.isArray(o.days)) return o;
  if (o.structuredContent) return findObj(o.structuredContent, depth + 1);
  if (Array.isArray(o.content)) {
    for (const c of o.content as { text?: unknown }[]) {
      const r = findObj(c?.text, depth + 1);
      if (r) return r;
    }
  }
  return null;
}
/** `{ days: [...] }` plain, under structuredContent, or as JSON text content (same shapes as runs). */
function findDays(payload: unknown, depth = 0): unknown[] | null {
  if (depth > 3 || payload == null) return null;
  if (typeof payload === "string") {
    try {
      return findDays(JSON.parse(payload), depth + 1);
    } catch {
      return null;
    }
  }
  if (typeof payload !== "object") return null;
  const o = payload as Record<string, unknown>;
  if (Array.isArray(o.days)) return o.days;
  if (o.structuredContent) return findDays(o.structuredContent, depth + 1);
  if (Array.isArray(o.content)) {
    for (const c of o.content as { text?: unknown }[]) {
      const r = findDays(c?.text, depth + 1);
      if (r) return r;
    }
  }
  return null;
}

/** Display name of the custom connector in claude.ai (must match exactly) and its one tool. */
export const GARMIN_SERVER = "Garage Log Garmin";
export const GARMIN_TOOL = "garmin_recent_runs";
/** All activity types (strength, yoga, walks…); used when the connector has it, else runs only. */
export const GARMIN_ACTIVITIES_TOOL = "garmin_recent_activities";
/** Sleep, HRV, resting heart rate, steps and calories (connector 0.2+; steps/calories 0.3). Missing on older connectors: skipped quietly. */
export const GARMIN_RECOVERY_TOOL = "garmin_recovery";
const EVERY_MS = 3 * 60 * 1000;
const LOOKBACK_DAYS = 14;

export interface GarminSyncStatus {
  state: "idle" | "syncing" | "ok" | "not-connected" | "error";
  lastSyncAt?: string;
  lastAdded?: number;
  message?: string;
}

let status: GarminSyncStatus = { state: "idle" };
/** Last endpoint notes saved, so they're written once per change, not every 3 minutes. */
let lastCheck = "";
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
        const plan = planRunImport(runs, st.logs, st.items, st.settings.garminDeleted ?? []);
        const added = await act.addLogs(plan.create);
        for (const m of plan.merge) await act.updateLog(m.logId, m.patch);
        for (const id of plan.complete) await act.updateItem(id, { status: "done", doneAt: new Date().toISOString() });
        // Everything else waits to be attached to a workout.
        const kept = others.length ? await act.saveGarminActivities(others) : 0;
        // Recovery: best effort, never fails the sync.
        let recovery = "";
        try {
          const res = await mcp.callTool(GARMIN_SERVER, GARMIN_RECOVERY_TOOL, { days: 7 });
          const days = recoveryDays(res.payload);
          const check = recoverySources(res.payload);
          const key = JSON.stringify(check ?? null);
          await act.saveRecovery(days, key !== lastCheck ? check : undefined);
          lastCheck = key;
          recovery = days.length ? "" : " No sleep data yet.";
        } catch {
          recovery = " Sleep and HRV: reconnect the connector to allow garmin_recovery.";
        }
        setStatus({ state: "ok", lastSyncAt: new Date().toISOString(), lastAdded: added + plan.merge.length + kept, message: recovery.trim() || undefined });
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
