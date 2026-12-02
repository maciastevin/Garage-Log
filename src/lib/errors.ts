import { useSyncExternalStore } from "react";

/**
 * D4: a small error log on this device (last 50), so failures stop being silent. Settings → Problems
 * lists them and can send one to Claude. Kept in localStorage (best effort) so a reload doesn't lose them.
 */

export interface AppError {
  at: string;
  where: string;
  message: string;
  code?: string;
}

const KEY = "garage-log:errors";
const MAX = 50;
let list: AppError[] = load();
const listeners = new Set<() => void>();

function load(): AppError[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.slice(0, MAX) : [];
  } catch {
    return [];
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or blocked: keep in memory */
  }
  listeners.forEach((l) => l());
}

export function errorText(e: unknown): { message: string; code?: string } {
  if (e instanceof Error) return { message: e.message };
  if (e && typeof e === "object") {
    const o = e as { message?: unknown; code?: unknown };
    return { message: typeof o.message === "string" ? o.message : JSON.stringify(e).slice(0, 300), code: typeof o.code === "string" ? o.code : undefined };
  }
  return { message: String(e) };
}

export function logError(where: string, e: unknown): void {
  const { message, code } = errorText(e);
  // The same failure repeating (a retry loop) counts once a minute.
  const last = list[0];
  if (last && last.where === where && last.message === message && Date.now() - Date.parse(last.at) < 60_000) return;
  list = [{ at: new Date().toISOString(), where, message: message.slice(0, 500), code }, ...list].slice(0, MAX);
  save();
}

export function clearErrors(): void {
  list = [];
  save();
}

export function useErrors(): AppError[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => list
  );
}

/** Catch what nothing else caught. */
export function installGlobalErrorLog(): void {
  window.addEventListener("error", (ev) => logError("page", ev.error ?? ev.message));
  window.addEventListener("unhandledrejection", (ev) => logError("background task", ev.reason));
}
