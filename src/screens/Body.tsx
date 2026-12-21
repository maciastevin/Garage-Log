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
import { daysBetween, formatDay, localToday } from "../engine/dates";
import { WeighInForm } from "../components/Forms";
import { BodyFatCheckCard } from "../components/Coach";
import { useState } from "react";
import { LatestBody3D, PostureCheck } from "../components/PostureCheck";
import { useLadder } from "../components/Foundation";
import { postureCard } from "../engine/foundation";
import { RECHECK_DAYS } from "../engine/postureWarmup";
import "../components/PostureCheck.css";
import { ffmi } from "../engine/tests";
import { bodyFatGoal } from "../engine/goals";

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
  // Page review (Dec 18), Body fix 1: the one body fat goal (dated goal from Goals and races, else the target).
  const bfGoal = bodyFatGoal(state.goals, s.targets);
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
        <ScaleSummary />
        <PostureCard hasCheck={!!lastPosture} onCheck={() => setPosture(true)} />
        <PhotosSection />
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
          const targetLb = field === "bodyFatPct" ? bfGoal?.pct : field === "weightLb" ? targets.weightLb : undefined;
          const proj = targetLb != null ? projectTarget(readings, targetLb) : null;
          // Empty: the scale summary's one "Log weigh-in" stands in for these cards (page review, Dec 19).
          if (!readings.length) return null;
          // Stale: the summary says it once; cards keep the last reading and drop trend and projection.
          const stale = isStale(latest, localToday());
          const ch = stale ? null : changeOver(readings);
          const chText = stale
            ? null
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
              {targetLb != null && !stale && (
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
        {!bfGoal && (
          <p className="muted">Set a body fat goal in Settings → Goals and races to see the target line and a projected date.</p>
        )}
      </div>
    </div>
  );
}

/** Which way is good for each reading while cutting toward the body fat goal (water: neither). */
const GOOD_WAY: Record<ScaleField, -1 | 1 | 0> = { weightLb: -1, bodyFatPct: -1, muscleMassLb: 1, waterPct: 0 };

/**
 * Design C (DESIGN.md §10.1): the scale at a glance, like a smart-scale app. Weight leads; the other readings
 * are tiles with a pill for their 2-week change, coloured by whether it moves toward the goal.
 */

function ScaleSummary() {
  const { state, actions } = useData();
  const [weighing, setWeighing] = useState(false);
  const s = state.settings;
  const bfGoal = bodyFatGoal(state.goals, s.targets);
  const today = localToday();
  const rows = FIELDS.map(({ field, title, kind }) => {
    const readings = dailyReadings(state.logs, field);
    const latest = latestAverage(readings);
    const stale = isStale(latest, today);
    const ch = latest && !stale ? changeOver(readings) : null;
    const unit = kind === "pct" ? "%" : s.weightUnit;
    const out = (v: number) => (kind === "mass" ? massOut(v, s) : Math.round(v * 10) / 10);
    const delta = ch ? out(ch.delta) : null;
    const way = GOOD_WAY[field];
    const tone = delta == null || delta === 0 || way === 0 ? "" : Math.sign(delta) === way ? " good" : " caution";
    const pill = delta == null ? null : delta === 0 ? "Flat" : `${signed(delta)} ${unit === "%" ? "pts" : unit}`;
    return { field, title, unit, latest, stale, value: latest ? out(latest.value) : null, pill, tone, days: ch?.days };
  });
  const weight = rows.find((r) => r.field === "weightLb")!;
  // One weigh-in path for empty and stale (page review, Dec 19): a line and "Log weigh-in", above the fold.
  const weighIn = weighing ? (
    <div className="scale-weigh">
      <WeighInForm settings={s} scales={scalesUsed(state.logs)} compact onSave={async (w) => { await actions.addLog({ date: today, kind: "weigh-in", title: "Weigh-in", ...w }); setWeighing(false); }} />
      <button className="link-btn" onClick={() => setWeighing(false)}>Cancel</button>
    </div>
  ) : (
    <button className="primary scale-log" onClick={() => setWeighing(true)}>Log weigh-in</button>
  );
  if (!weight.latest)
    return (
      <section className="scale-summary empty" aria-label="Scale summary">
        <p className="eyebrow">Weight</p>
        <p>No weigh-ins yet. Log one to see your weight, body fat and the 7-day trend.</p>
        {weighIn}
      </section>
    );
  const tiles = rows.filter((r) => r.field !== "weightLb" && r.value != null);
  return (
    <section className="scale-summary" aria-label="Scale summary">
      <p className="eyebrow">Weight · {weight.stale ? `last ${formatDay(weight.latest.date, false)}` : "7-day average"}</p>
      <div className="scale-big">
        <span className="scale-num">{weight.value}</span>
        <span className="scale-unit">{weight.unit}</span>
        {weight.pill && <span className={`scale-pill${weight.tone}`}>{weight.pill}{weight.days && weight.pill !== "Flat" ? ` ${span(weight.days)}` : ""}</span>}
      </div>
      {weight.stale && (
        <>
          <p className="scale-stale">Last weigh-in {formatDay(weight.latest.date, false)} · {daysBetween(weight.latest.date, today)} days ago</p>
          {weighIn}
        </>
      )}
      {tiles.length > 0 && (
        <div className="scale-tiles">
          {tiles.map((t) => (
            <div key={t.field} className="scale-tile">
              <span className="scale-tile-label">{t.title}</span>
              <span className="scale-tile-num">{t.value}<span className="unit">{t.unit === "%" ? "%" : ` ${t.unit}`}</span></span>
              {t.pill && <span className={`scale-pill${t.tone}`}>{t.pill}</span>}
              {t.field === "bodyFatPct" && bfGoal && <span className="scale-tile-goal">goal {bfGoal.pct}%</span>}
            </div>
          ))}
          {(() => {
            // D3: muscle index from the 7-day weight, body fat and height (engine/tests ffmi).
            const fat = rows.find((r) => r.field === "bodyFatPct")?.latest?.value;
            const v = ffmi(weight.latest.value, fat, s.heightIn);
            return (
              <div className="scale-tile" aria-label="Muscle index (FFMI)">
                <span className="scale-tile-label">Muscle index</span>
                <span className="scale-tile-num">{v ?? "–"}<span className="unit"> FFMI</span></span>
                <span className="scale-pill">{v == null ? (s.heightIn ? "needs body fat" : "add height in Settings") : v >= 20 && !weight.stale ? "goal 20+ · reached" : "goal 20+"}</span>
              </div>
            );
          })()}
        </div>
      )}
    </section>
  );
}

const SEVERITY_TEXT = { ok: "OK", mild: "mild", notable: "work on this" } as const;

/**
 * D3 posture card (page review, Dec 17): the latest check of each view as rows with each flagged area's rung, the
 * next check 14 days after the oldest of them, "Check my posture" in amber and "See in 3D" beside it.
 */
function PostureCard({ hasCheck, onCheck }: { hasCheck: boolean; onCheck: () => void }) {
  const { state } = useData();
  const today = localToday();
  const ladder = useLadder(today);
  const [show3d, setShow3d] = useState(false);
  const { rows, nextOn } = postureCard(state.logs, ladder, today, RECHECK_DAYS);
  const can3d = state.logs.some((l) => l.kind === "posture" && l.posture?.world);
  return (
    <article className="card posture-entry posture-card" aria-label="Posture">
      {show3d && <LatestBody3D onClose={() => setShow3d(false)} />}
      <p className="eyebrow">Posture</p>
      {hasCheck ? (
        <ul className="posture-rows">
          {rows.map((r, i) => (
            <li key={`${r.view}-${r.label}-${i}`}>
              <span className="mono muted">{formatDay(r.date, false)} · {r.view}</span>
              <span>{r.label}{r.value ? ` ${r.value}` : ""}{r.severity !== "ok" ? ` ${SEVERITY_TEXT[r.severity]}` : ""}</span>
              {r.area && <span className="muted">{r.area}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p>A photo shows how you stand: level shoulders and hips, head and hips over your feet, and exercises for what sits off.</p>
      )}
      {nextOn && <p className={nextOn <= today ? "posture-next due" : "posture-next muted"}>{nextOn <= today ? `Next check due ${formatDay(nextOn, false)}` : `Next check ${formatDay(nextOn, false)}`}</p>}
      <div className="posture-actions">
        <button className="primary" onClick={onCheck}>Check my posture</button>
        {can3d && <button onClick={() => setShow3d(true)}>See in 3D</button>}
      </div>
    </article>
  );
}
