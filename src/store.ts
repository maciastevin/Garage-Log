import { useCallback, useEffect, useState } from "react";
import { defaultData, type AppData } from "./engine/session";

const KEY = "garage-log:v1";

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppData;
      if (parsed?.version === 1) return parsed;
    }
  } catch {
    /* storage unavailable or corrupt: fall back to defaults */
  }
  return defaultData();
}

export function useAppData() {
  const [data, setData] = useState<AppData>(loadData);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      /* ignore quota / private-mode errors */
    }
  }, [data]);

  const reset = useCallback(() => setData(defaultData()), []);
  return { data, setData, reset };
}

/** Today's date in local time as YYYY-MM-DD. */
export function todayISO(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
