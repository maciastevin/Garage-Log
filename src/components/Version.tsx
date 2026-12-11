import { showGetStarted } from "./GetStarted";
import { DialogKeys } from "./DialogKeys";
import { useEffect, useMemo, useState } from "react";
import { useData } from "../data/store";
import { useLadder } from "./Foundation";
import { healthRows } from "../engine/dataCheck";
import { formatDay, localToday } from "../engine/dates";
import { APP_VERSION, BUILD_TIME, RELEASES, type Release } from "../data/changelog";
import { CloseIcon } from "./Icons";
import "./Version.css";

/** D1: version, What's new and "a newer version is ready". */

const SEEN_KEY = "garage-log:seen-release";


/** The script this page loaded, e.g. "index-Di6G4jC-.js". */
function loadedBundle(): string | null {
  const s = document.querySelector<HTMLScriptElement>('script[type="module"][src*="index-"]');
  return s ? s.src.split("/").pop() ?? null : null;
}

/** The script the live index.html points to now. */
async function liveBundle(): Promise<string | null> {
  const res = await fetch(`./index.html?check=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) return null;
  const m = /assets\/(index-[^"']+\.js)/.exec(await res.text());
  return m ? m[1] : null;
}

/** Checks on open, every 10 minutes and when the app comes back to the front. */
export function UpdateBanner() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const mine = loadedBundle();
    if (!mine) return; // dev server
    let stop = false;
    const check = async () => {
      try {
        const live = await liveBundle();
        if (!stop && live && live !== mine) setReady(true);
      } catch {
        /* offline: try later */
      }
    };
    void check();
    const t = setInterval(check, 10 * 60 * 1000);
    const onVis = () => document.visibilityState === "visible" && void check();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
  if (!ready) return null;
  return (
    <div className="banner update-banner" role="status">
      <span>A newer version of Garage Log is ready.</span>
      <button className="link-btn" onClick={() => location.reload()}>Reload</button>
    </div>
  );
}

function ReleaseBody({ r }: { r: Release }) {
  return (
    <ul className="release-items">
      {r.items.map((x) => <li key={x}>{x}</li>)}
    </ul>
  );
}

/** Shows the newest release once per device. */
export function WhatsNew() {
  const latest = RELEASES[0];
  const [open, setOpen] = useState(() => {
    try {
      const seen = localStorage.getItem(SEEN_KEY);
      if (!seen) {
        // First run on this device: nothing to announce, remember the current release.
        localStorage.setItem(SEEN_KEY, latest.id);
        return false;
      }
      return seen !== latest.id;
    } catch {
      return false;
    }
  });
  if (!open) return null;
  const close = () => {
    try {
      localStorage.setItem(SEEN_KEY, latest.id);
    } catch {
      /* ignore */
    }
    setOpen(false);
  };
  return (
    <div className="whats-new-scrim" onClick={close}>
      <div className="whats-new" role="dialog" aria-modal="true" aria-label="What's new" onClick={(e) => e.stopPropagation()}>
        <DialogKeys onClose={close} />
        <div className="row-between">
          <p className="eyebrow">What's new · {latest.date}</p>
          <button className="icon-btn" onClick={close} aria-label="Close"><CloseIcon /></button>
        </div>
        <h2>{latest.title}</h2>
        <ReleaseBody r={latest} />
        <button className="primary big" onClick={close}>Close</button>
      </div>
    </div>
  );
}

/** Settings → About. */
export function AboutSection() {
  const [all, setAll] = useState(false);
  const [shown, setShown] = useState(false);
  const { state } = useData();
  const today = localToday();
  const l = useLadder(today);
  const rows = useMemo(() => {
    const lastG = [...state.recovery].map((r) => r.fetchedAt).filter((x): x is string => !!x).sort().pop() ?? null;
    return healthRows({
      items: state.items, logs: state.logs, workouts: state.workouts, today,
      screened: l.screened, missingChecks: l.screened ? l.totals.max / 3 - l.totals.scored : 0,
      garminAt: lastG, backupAt: state.settings.backup?.lastAt ?? null,
    });
  }, [state.items, state.logs, state.workouts, state.recovery, state.settings.backup, l, today]);
  // ISO dates from the engine read as "Dec 10".
  const dates = (t: string) => t.replace(/\d{4}-\d{2}-\d{2}/g, (d) => formatDay(d, false));
  return (
    <article className="card about">
      {/* H6: what's new first, then the health of the data, then the version. */}
      <p className="eyebrow">What's new · {dates(RELEASES[0].date)}</p>
      <h2>{RELEASES[0].title}</h2>
      <ReleaseBody r={RELEASES[0]} />
      {RELEASES.length > 1 && (
        <p><button className="link-btn" onClick={() => setAll(!all)}>{all ? "Hide earlier changes" : "Earlier changes"}</button></p>
      )}
      {all &&
        RELEASES.slice(1).map((r) => (
          <div key={r.id}>
            <h3 className="sub">{r.title} · {dates(r.date)}</h3>
            <ReleaseBody r={r} />
          </div>
        ))}
      <p className="eyebrow about-health-h">Data check</p>
      <ul className="about-health">
        {rows.map((r) => (
          <li key={r.label}>
            <span>{r.label}</span>
            <span className={r.ok ? "pill done" : "pill caution"}>{dates(r.value)}</span>
          </li>
        ))}
      </ul>
      <p className="muted">Fix anything flagged in Connections and backup → Data check.</p>
      {/* Readable date first; the short commit stays last so Claude can tell which build is live. */}
      <p className="mono muted">Version {BUILD_TIME ? new Date(BUILD_TIME).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "dev"} · {APP_VERSION}</p>
      <button className="link-btn" onClick={() => { showGetStarted(); setShown(true); }}>Show the setup checklist</button>
      {shown && <p className="saved">It's back on Today (until every step is done).</p>}
    </article>
  );
}
