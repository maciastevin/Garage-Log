import { useData } from "../data/store";
import { movementOn } from "../engine/recovery";

const fmt = (n: number) => n.toLocaleString("en-US");

/** Today tile: Garmin steps and calories burned. Hidden until Garmin sends them for the day. */
export function MovementTile({ date, isToday, stat }: { date: string; isToday: boolean; stat?: boolean }) {
  const { state } = useData();
  const m = movementOn(state.recovery, date);
  if (!m) return null;
  const goal = m.stepGoal ? ` / ${fmt(m.stepGoal)}` : "";
  const kcal = m.activeKcal != null ? `${fmt(m.activeKcal)} active kcal` : m.totalKcal != null ? `${fmt(m.totalKcal)} kcal burned` : "";
  const title = [
    m.steps != null ? `${fmt(m.steps)} steps${isToday ? " so far" : ""}${goal}` : "",
    m.totalKcal != null ? `${fmt(m.totalKcal)} kcal burned in total` : "",
    m.avgSteps != null ? `last 7 days ${fmt(m.avgSteps)} a day` : "",
  ].filter(Boolean).join(" · ");
  if (stat) {
    // Design C stat row cell (Today): same numbers as the tile, one short line under.
    return (
      <div className={`stat${m.stepPct != null && m.stepPct >= 100 ? " done" : ""}`} title={title} aria-label={`Garmin: ${title}`}>
        <span className="eyebrow">{m.steps != null ? "Steps" : "Burned"}</span>
        <span className="stat-num">{m.steps != null ? fmt(m.steps) : fmt(m.activeKcal ?? m.totalKcal!)}</span>
        <span className="stat-sub">{m.steps != null ? (m.stepGoal ? `${m.stepPct! >= 100 ? "✓ " : ""}of ${fmt(m.stepGoal)}` : "Garmin") : m.activeKcal != null ? "active kcal" : "kcal burned"}</span>
      </div>
    );
  }
  return (
    <div className={`tile${m.stepPct != null && m.stepPct >= 100 ? " done" : ""}`} title={title} aria-label={`Garmin: ${title}`}>
      <span className="eyebrow">{m.steps != null ? "Steps" : "Burned"} · Garmin</span>
      <span className="tile-num">{m.steps != null ? fmt(m.steps) : fmt(m.activeKcal ?? m.totalKcal!)}</span>
      <span className="mono muted">
        {m.steps != null ? [m.stepGoal ? `${m.stepPct! >= 100 ? "✓ " : ""}goal ${fmt(m.stepGoal)}` : "", kcal].filter(Boolean).join(" · ") : m.activeKcal != null ? "active kcal" : "kcal burned"}
      </span>
    </div>
  );
}
