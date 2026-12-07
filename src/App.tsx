import { useEffect, useState, type ReactNode } from "react";
import { Mark } from "./components/Brand";
import { ChartIcon, FuelIcon, ListIcon, MenuIcon, NoteIcon, PersonIcon, PlanIcon, TodayIcon } from "./components/Icons";
import { AskClaudeSheet } from "./components/AskClaude";
import Learn, { LearnNav, MenuSheet } from "./screens/Learn";
import { DataProvider, useData } from "./data/store";
import { useGarminSync } from "./lib/garminSync";
import { useSheetSync } from "./lib/sheetSync";
import LogHistory from "./screens/LogHistory";
import Plan from "./screens/Plan";
import Body from "./screens/Body";
import Fuel from "./screens/Fuel";
import Progress from "./screens/Progress";
import Settings from "./screens/Settings";
import { LOCAL_LINE } from "./data/glossary";
import Today from "./screens/Today";
import { UpdateBanner, WhatsNew } from "./components/Version";
import { useAutoBackup } from "./lib/autoBackup";
import { useStaleWorkouts } from "./lib/staleWorkouts";

type Tab = "today" | "plan" | "fuel" | "progress" | "log";
const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: "today", label: "Today", icon: <TodayIcon /> },
  { id: "plan", label: "Plan", icon: <PlanIcon /> },
  { id: "fuel", label: "Fuel", icon: <FuelIcon /> },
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
  // If the database never answers, say so instead of showing grey boxes forever.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!loading) return setSlow(false);
    const t = setTimeout(() => setSlow(true), 12_000);
    return () => clearTimeout(t);
  }, [loading]);
  useGarminSync();
  useSheetSync();
  useAutoBackup();
  useStaleWorkouts();
  const [tab, setTab] = useState<Tab>("today");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [bodyOpen, setBodyOpen] = useState<false | "body" | "posture">(false);
  const [fuelPhoto, setFuelPhoto] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [learn, setLearn] = useState<{ focus?: string } | null>(null);
  const openLearn = (focus?: string) => setLearn({ focus });

  const mode = runtime?.backend.mode;
  return (
    <LearnNav.Provider value={openLearn}>
    <div className="app">
      <header className="topbar">
        <button className="icon-btn menu-btn" onClick={() => setMenuOpen(true)} disabled={loading} aria-label="Menu: Learn, Body, Posture check">
          <MenuIcon />
        </button>
        <span className="brand"><Mark size={28} />Garage Log</span>
        <span
          className={`sync ${!runtime || stale ? "syncing" : mode === "cloud" ? "cloud" : "local"}`}
          title={mode === "cloud" ? "Synced across your devices" : LOCAL_LINE}
        >
          <span className="sync-text">{!runtime || stale ? "Syncing" : mode === "cloud" ? "Synced" : "On this phone"}</span>
        </span>
        <button className="icon-btn" onClick={() => setAskOpen(true)} aria-label="Note for Claude">
          <NoteIcon />
        </button>
        <button className="icon-btn" onClick={() => setSettingsOpen(true)} disabled={loading} aria-label="Settings">
          <PersonIcon />
        </button>
      </header>

      {error && (
        <div className="banner" role="alert">
          <span>{error}</span>
          <button className="link-btn" onClick={() => setError(null)}>Hide</button>
        </div>
      )}
      <UpdateBanner />
      <WhatsNew />
      {stale && !error && <div className="banner subtle">Can't reach your other devices right now. Keep logging; it syncs when you're back online.</div>}

      <main className="content">
        {loading ? (
          <div className="loading">
            {slow && (
              <div className="banner" role="alert">
                <span>Still loading your data. Check your connection, then try again.</span>
                <button className="link-btn" onClick={() => location.reload()}>Try again</button>
              </div>
            )}
            <div className="skeleton" />
            <div className="skeleton short" />
            <div className="skeleton" />
          </div>
        ) : (
          <>
            {tab === "today" && (
              <Today
                onOpenBody={() => setBodyOpen("body")}
                onOpenFuel={(photo) => {
                  setFuelPhoto(!!photo);
                  setTab("fuel");
                }}
              />
            )}
            {tab === "fuel" && <Fuel startPhoto={fuelPhoto} onPhotoStarted={() => setFuelPhoto(false)} />}
            {tab === "plan" && <Plan />}
            {tab === "progress" && <Progress onOpenBody={() => setBodyOpen("body")} />}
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
      {bodyOpen && <Body onClose={() => setBodyOpen(false)} startPosture={bodyOpen === "posture"} />}
      {learn && <Learn focus={learn.focus} onClose={() => setLearn(null)} />}
      {askOpen && <AskClaudeSheet onClose={() => setAskOpen(false)} />}
      {menuOpen && (
        <MenuSheet
          onClose={() => setMenuOpen(false)}
          onLearn={() => openLearn()}
          onBody={() => setBodyOpen("body")}
          onPosture={() => setBodyOpen("posture")}
        />
      )}
    </div>
    </LearnNav.Provider>
  );
}
