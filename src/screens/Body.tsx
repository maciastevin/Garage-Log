import { signed } from "../lib/units";
import { DialogKeys } from "../components/DialogKeys";
import { TrendChart } from "../components/Charts";
import { PhotosSection } from "../components/Photos";
import { CloseIcon } from "../components/Icons";
import { KG_PER_LB, type Settings } from "../data/model";
import { useData } from "../data/store";
import { changeOver, dailyReadings, isStale, latestAverage, projectTarget, rollingAverage, scaleChanges, scalesUsed, type ScaleField } from "../engine/body";
import { span } from "../engine/insights";
import "./Progress.css";
import { formatDay, localToday } from "../engine/dates";
import { BodyFatCheckCard } from "../components/Coach";
import { useState } from "react";
import { PostureCheck } from "../components/PostureCheck";
import "../components/PostureCheck.css";

const FIELDS: { field: ScaleField; title: string; kind: "mass" | "pct" }[] = [
  { field: "bodyFatPct", title: "Body fat", kind: "pct" },
  { field: "weightLb", title: "Weight", kind: "mass" },
  { field: "muscleMassLb", title: "Muscle mass", kind: "mass" },
  { field: "waterPct", title: "Water", kind: "pct" },
];

/** lb → the user's unit, 1 decimal. */
function massOut(lb: number, s: Settings): number {
  return s.weightUnit === "kg" ? Math.round(lb * KG_PER_LB * 10) / 10 : Math.round(lb * 10) / 10;
}

/** Body (BD-1): the four scale values as 7-day averages, with target lines and a projected date. */
export default function Body({ onClose, startPosture = false }: { onClose: () => void; startPosture?: boolean }) {
  const { state } = useData();
  const s = state.settings;
  const targets = s.targets ?? {};
  const current = scalesUsed(state.logs)[0];
  const changes = scaleChanges(state.logs).slice(-3).reverse();
  const weighIns = state.logs.some((l) => l.kind === "weigh-in");
  const [posture, setPosture] = useState(startPosture);
  const lastPosture = state.logs.filter((l) => l.kind === "posture").sort((a, b) => b.date.localeCompare(a.date))[0];
  // Opened from the menu, the check is its own place: closing it goes back where you were, not into Body.
  if (posture) return <PostureCheck onClose={() => (startPosture ? onClose() : setPosture(false))} />;

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Body">
        <DialogKeys onClose={onClose} />
      <header className="overlay-head">
        <div>
          <p className="eyebrow">Weigh-ins, photos and posture</p>
          <h2>Body</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="overlay-body scroll">
        <PhotosSection />
        <article className="card posture-entry">
          <div>
            <p className="eyebrow">Posture check</p>
            <p>{lastPosture ? `Last check ${formatDay(lastPosture.date, false)}. ${lastPosture.note ?? ""}` : "A photo shows how you stand: level shoulders and hips, head and hips over your feet, and exercises for what sits off."}</p>
          </div>
          <button onClick={() => setPosture(true)}>{lastPosture ? "Check again" : "Check my posture"}</button>
        </article>
        {weighIns && <p className="muted">The bold line is your 7-day average, the number to watch. Dots are single days, which swing with water and food.</p>}
        {current ? (
          <div className="card scale-note">
            <p className="eyebrow">Scale</p>
            <p>Weighing on <strong>{current}</strong>.</p>
            {changes.map((c) => (
              <p key={c.date + c.to} className="muted">
                Switched from {c.from} to {c.to} on {formatDay(c.date, false)}. Scales read body fat, water and muscle differently, so a jump that day is
                the scale, not you. Compare readings on the same scale, and give the 7-day average a week to settle.
              </p>
            ))}
          </div>
        ) : (
          weighIns && <p className="muted">Add which scale you use when you weigh in. Different scales read differently, so the app can flag a switch.</p>
        )}
        <BodyFatCheckCard today={localToday()} />
        {FIELDS.map(({ field, title, kind }) => {
          const unit = kind === "pct" ? "%" : s.weightUnit;
          const conv = (v: number) => (kind === "mass" ? massOut(v, s) : v);
          const readings = dailyReadings(state.logs, field);
          const avg = rollingAverage(readings);
          const latest = latestAverage(readings);
          const targetLb = field === "bodyFatPct" ? targets.bodyFatPct : field === "weightLb" ? targets.weightLb : undefined;
          const proj = targetLb != null ? projectTarget(readings, targetLb) : null;
          const stale = isStale(latest, localToday());
          const ch = stale ? null : changeOver(readings);
          const chText = stale
            ? `No weigh-in since ${formatDay(latest!.date)}. Weigh in to see the trend again.`
            : ch
            ? ch.delta === 0
              ? `Flat ${span(ch.days)}.`
              : `${ch.delta < 0 ? "Down" : "Up"} ${kind === "mass" ? `${massOut(Math.abs(ch.delta), s)} ${unit}` : `${Math.abs(ch.delta)}%`} ${span(ch.days)}.`
            : readings.length
              ? "A trend shows after a week of weigh-ins."
              : null;
          return (
            <article className="card" key={field}>
              <p className="eyebrow">{title}</p>
              <div className="headline">
                <span className="headline-num">{latest ? conv(latest.value) : "–"}</span>
                <span className="headline-unit">{unit} · {stale ? `last ${formatDay(latest!.date, false)}` : "7-day avg"}</span>
              </div>
              {chText && <p className="trend-sentence">{chText}</p>}
              {targetLb != null && (
                <p className="projection">
                  Target {conv(targetLb)} {unit}
                  {proj === "reached"
                    ? " · reached"
                    : proj
                      ? ` · on pace for ${formatDay(proj.date, false)} (${signed(kind === "mass" ? conv(proj.perWeek) : proj.perWeek)} ${unit}/wk)`
                      : readings.length
                        ? " · projection after 2 weeks of weigh-ins"
                        : ""}
                </p>
              )}
              <TrendChart
                title={`${title} 7-day average`}
                unit={unit}
                daily={readings.map((r) => ({ x: r.date, y: conv(r.value) }))}
                average={avg.map((r) => ({ x: r.date, y: conv(r.value) }))}
                target={targetLb != null ? conv(targetLb) : undefined}
              />
            </article>
          );
        })}
        {targets.bodyFatPct == null && (
          <p className="muted">Set a body fat target in Settings → Targets to see the target line and a projected date.</p>
        )}
      </div>
    </div>
  );
}
