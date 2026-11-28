import { useState } from "react";
import { useAppData } from "./store";
import Today from "./screens/Today";
import History from "./screens/History";
import Setup from "./screens/Setup";

type Tab = "today" | "history" | "setup";
const TABS: { id: Tab; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "history", label: "History" },
  { id: "setup", label: "Setup" },
];

export default function App() {
  const { data, setData, reset } = useAppData();
  const [tab, setTab] = useState<Tab>("today");

  return (
    <div className="app">
      <header className="topbar">
        <span className="brand">Garage Log</span>
      </header>

      <main className="content">
        {tab === "today" && <Today data={data} setData={setData} />}
        {tab === "history" && <History data={data} />}
        {tab === "setup" && <Setup data={data} setData={setData} reset={reset} />}
      </main>

      <nav className="tabbar" aria-label="Sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={tab === t.id ? "tab active" : "tab"}
            aria-current={tab === t.id ? "page" : undefined}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
