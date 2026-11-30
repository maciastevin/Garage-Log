import { Tags } from "../components/Brand";
import { logQualities } from "../engine/qualities";
import { useState } from "react";
import type { LogEntry, LogKind } from "../data/model";
import { useData } from "../data/store";
import { formatDay } from "../engine/dates";
import { liftLabel, minutesLabel, paceLabel, showDistance, showWeight } from "../lib/units";

const FILTERS: { id: LogKind | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "strength", label: "Strength" },
  { id: "run", label: "Runs" },
  { id: "weigh-in", label: "Weigh-ins" },
  { id: "mobility", label: "Mobility" },
  { id: "meal", label: "Meals" },
];

export default function LogHistory() {
  const { state, actions } = useData();
  const [filter, setFilter] = useState<LogKind | "all">("all");
  const [confirm, setConfirm] = useState<string | null>(null);
  const logs = state.logs
    .filter((l) => filter === "all" || l.kind === filter)
    .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt));

  return (
    <section>
      <h1>Log</h1>
      <div className="chips-row">
        {FILTERS.map((f) => (
          <button key={f.id} className={filter === f.id ? "chip on" : "chip"} onClick={() => setFilter(f.id)}>{f.label}</button>
        ))}
      </div>
      {logs.length === 0 && <p className="muted">Nothing logged yet. Your baseline tests show up here.</p>}
      <ul className="history">
        {logs.map((l) => (
          <li key={l.id} className="card">
            <div className="card-head">
              <span className="eyebrow">{formatDay(l.date)}</span>
              <span className="tags">
                <Tags qualities={logQualities(l, state.exercises, state.items)} area={l.kind === "weigh-in" || l.kind === "photo-set" ? "Body" : l.kind === "meal" ? "Fuel" : l.kind} />
                <span className="tag plain">{l.source === "garmin" ? "Garmin" : l.source === "claude" ? "Claude" : "App"}</span>
              </span>
            </div>
            <h2 style={{ marginTop: 10 }}>{l.exerciseName ?? l.title ?? l.kind}</h2>
            <p>{describe(l, state.settings)}</p>
            {l.outcome && <p className="muted">{l.outcome}</p>}
            {l.note && <p className="note-text">{l.note}</p>}
            <div className="card-foot">
              <span />
              {confirm === l.id ? (
                <span className="actions">
                  <button className="danger" onClick={() => actions.removeLog(l.id).then(() => setConfirm(null))}>Delete for good</button>
                  <button onClick={() => setConfirm(null)}>Keep</button>
                </span>
              ) : (
                <button className="link-btn" onClick={() => setConfirm(l.id)}>Delete</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function describe(l: LogEntry, s: Parameters<typeof showDistance>[1]): string {
  switch (l.kind) {
    case "strength": {
      if (l.sessionKind === "test") return `Max test: ${l.sets?.[0]?.reps ?? 0} reps`;
      const sets = l.sets ?? [];
      const last = sets[sets.length - 1];
      return sets.map((x) => `${x.reps} reps${x.weightKg != null ? ` × ${liftLabel(x.weightKg, s.weightUnit)}` : ""}`).join(" · ") +
        (last?.rir != null ? ` · ${last.rir} left in the tank` : "");
    }
    case "run":
      return [
        l.distanceMi ? showDistance(l.distanceMi, s) : "",
        l.durationMin ? minutesLabel(l.durationMin) : "",
        l.distanceMi && l.durationMin ? paceLabel(l.distanceMi, l.durationMin, s) : "",
        l.avgHr ? `${l.avgHr} bpm` : "",
      ].filter(Boolean).join(" · ");
    case "photo-set":
      return `Front, side and back photos in Google Drive${l.claudeNote ? " · Claude note" : ""}`;
    case "meal":
      return [`${l.kcal ?? 0} kcal`, `${l.proteinG ?? 0} g protein`, l.carbsG != null ? `${l.carbsG} g carbs` : "", l.fatG != null ? `${l.fatG} g fat` : "", l.time ?? ""]
        .filter(Boolean)
        .join(" · ");
    case "weigh-in":
      return [
        l.weightLb ? showWeight(l.weightLb, s) : "",
        l.bodyFatPct ? `${l.bodyFatPct}% body fat` : "",
        l.waterPct ? `${l.waterPct}% water` : "",
        l.muscleMassLb ? `${showWeight(l.muscleMassLb, s)} muscle` : "",
      ].filter(Boolean).join(" · ");
    default:
      return "Done";
  }
}
