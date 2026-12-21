import { useMemo } from "react";
import { useData } from "../data/store";
import { localToday, formatDay } from "../engine/dates";
import { postureWarmup, RECHECK_DAYS } from "../engine/postureWarmup";

/** Plan: the posture warm-up from your latest checks, with the switch that adds it to every workout. */
export function PostureWarmupCard() {
  const { state, actions } = useData();
  const today = localToday();
  const warm = useMemo(() => postureWarmup(state.logs, today), [state.logs, today]);
  if (!warm) return null;
  const on = !!state.settings.postureWarmup;
  return (
    <article className="card posture-warm">
      <div className="row-between">
        <div>
          <p className="eyebrow">Posture warm-up · about {warm.drills.length * 2} min</p>
          <h2 style={{ fontSize: "var(--fs-lg)" }}>From your posture check{warm.from !== today ? ` of ${formatDay(warm.from, false)}` : ""}</h2>
        </div>
      </div>
      <ul className="posture-warm-list">
        {warm.drills.map((d) => (
          <li key={d.id}>
            <span className="row-between"><strong>{d.name}</strong><span className="mono">{d.dose}</span></span>
            <span className="muted">For {d.forLabel.toLowerCase()}. {d.cue}</span>
          </li>
        ))}
      </ul>
      {warm.recheck && <p className="banner subtle">That check is over {RECHECK_DAYS / 7} weeks old. Re-check from Posture check in the menu so the drills match how you stand now.</p>}
      <label className="posture-warm-switch">
        <input type="checkbox" checked={on} onChange={(e) => actions.saveSettings({ postureWarmup: e.target.checked })} />
        <span>Start every workout with these</span>
      </label>
      <p className="muted">{on ? "They're added first in the warm-up when you start a workout. Workouts already started keep what they had." : "Off: the drills only show here and on the posture check."}</p>
    </article>
  );
}
