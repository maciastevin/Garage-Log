import { useMemo, useState } from "react";
import { useData } from "../data/store";
import { dataCheck, type Fix } from "../engine/dataCheck";
import { localToday } from "../engine/dates";
import { clearErrors, logError, useErrors } from "../lib/errors";
import "./Health.css";

/** D3: Settings → Data check. */
export function DataCheckSection() {
  const { state, actions } = useData();
  const issues = useMemo(() => dataCheck(state.items, state.logs, state.workouts, localToday()), [state.items, state.logs, state.workouts]);
  const [busy, setBusy] = useState<string | null>(null);
  const [asked, setAsked] = useState<Set<string>>(new Set());

  async function apply(key: string, f: Fix) {
    setBusy(key);
    try {
      if (f.type === "item-patch") await actions.updateItem(f.id, f.patch);
      else if (f.type === "log-patch") await actions.updateLog(f.id, f.patch);
      else if (f.type === "log-remove") await actions.removeLog(f.id);
      else if (f.type === "workout-finish") {
        const w = state.workouts.find((x) => x.id === f.id);
        if (w) await actions.saveWorkout({ ...w, status: "finished", finishedAt: new Date().toISOString() });
      } else {
        await actions.addRequest(f.text);
        setAsked(new Set(asked).add(key));
      }
    } catch (e) {
      logError("data check fix", e);
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className="card health">
      <h2>Data check</h2>
      {issues.length === 0 ? (
        <p className="muted">All clear: {state.logs.length} logs and {state.items.length} plan items look right.</p>
      ) : (
        <>
          <p className="muted">{issues.length} thing{issues.length === 1 ? "" : "s"} to look at.</p>
          <ul className="issue-list">
            {issues.slice(0, 20).map((i) => (
              <li key={i.key}>
                <p>{i.what}</p>
                <div className="actions">
                  {asked.has(i.key) ? (
                    <span className="saved">Saved for Claude</span>
                  ) : (
                    i.fixes.map((f) => (
                      <button key={f.label} disabled={busy === i.key} onClick={() => apply(i.key, f)}>{f.label}</button>
                    ))
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
}

/** D4: Settings → Problems (this device's error log). */
export function ProblemsSection() {
  const { actions } = useData();
  const errors = useErrors();
  const [sent, setSent] = useState(false);
  if (errors.length === 0) return null;
  const when = (iso: string) => new Date(iso).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  async function send() {
    const lines = errors.slice(0, 10).map((e) => `- ${e.at} · ${e.where}: ${e.message}${e.code ? ` (${e.code})` : ""}`);
    await actions.addRequest(`App problems on my phone (newest first):\n${lines.join("\n")}\nPlease look into them.`);
    setSent(true);
  }
  return (
    <article className="card health">
      <h2>Problems</h2>
      <p className="muted">Things that went wrong on this phone, newest first.</p>
      <ul className="issue-list">
        {errors.slice(0, 10).map((e, i) => (
          <li key={e.at + i}>
            <p><strong>{e.where}</strong> · <span className="mono muted">{when(e.at)}</span></p>
            <p className="muted">{e.message}</p>
          </li>
        ))}
      </ul>
      <div className="actions">
        <button onClick={send} disabled={sent}>{sent ? "Saved for Claude" : "Save for Claude"}</button>
        <button className="link-btn" onClick={clearErrors}>Clear</button>
      </div>
    </article>
  );
}
