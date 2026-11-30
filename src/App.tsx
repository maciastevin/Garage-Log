import { useState, type ReactNode } from "react";
import { ChartIcon, ListIcon, PersonIcon, PlanIcon, TodayIcon } from "./components/Icons";
import { DataProvider, useData } from "./data/store";
import { useGarminSync } from "./lib/garminSync";
import LogHistory from "./screens/LogHistory";
import Plan from "./screens/Plan";
import Progress from "./screens/Progress";
import Settings from "./screens/Settings";
import Today from "./screens/Today";

type Tab = "today" | "plan" | "progress" | "log";
const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: "today", label: "Today", icon: <TodayIcon /> },
  { id: "plan", label: "Plan", icon: <PlanIcon /> },
  { id: "progress", label: "Progress", icon: <ChartIcon /> },
  { id: "log", label: "Log", icon: <ListIcon /> },
];

export default function App() {
  return (
    <DataProvider>
      <Shell />
    </DataProvider>
  );
}

function Shell() {
  const { runtime, loading, stale, error, setError } = useData();
  useGarminSync();
  const [tab, setTab] = useState<Tab>("today");
  const [settingsOpen, setSettingsOpen] = useState(false);

  const mode = runtime?.backend.mode;
  return (
    <div className="app">
      <header className="topbar">
        <span className="brand">Garage Log</span>
        <span className={`sync ${mode ?? "pending"}`} title={mode === "cloud" ? "Synced across devices" : "Saved on this device"}>
          {!runtime ? "Connecting…" : mode === "cloud" ? (stale ? "Reconnecting…" : "Synced") : "This device"}
        </span>
        <button className="icon-btn" onClick={() => setSettingsOpen(true)} aria-label="Profile and settings">
          <PersonIcon />
        </button>
      </header>

      {error && (
        <div className="banner" role="alert">
          <span>{error}</span>
          <button className="link-btn" onClick={() => setError(null)}>Dismiss</button>
        </div>
      )}
      {stale && !error && <div className="banner subtle">Your data can't be reached yet. What you see may be out of date.</div>}

      <main className="content">
        {loading ? (
          <div className="loading">
            <div className="skeleton" />
            <div className="skeleton short" />
            <div className="skeleton" />
          </div>
        ) : (
          <>
            {tab === "today" && <Today />}
            {tab === "plan" && <Plan />}
            {tab === "progress" && <Progress />}
            {tab === "log" && <LogHistory />}
          </>
        )}
      </main>

      <nav className="tabbar" aria-label="Sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={tab === t.id ? "tab active" : "tab"}
            aria-current={tab === t.id ? "page" : undefined}
            onClick={() => setTab(t.id)}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      {settingsOpen && <Settings onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}
