import { Tags } from "../components/Brand";
import { UnlinkedGarmin } from "../components/GarminAttach";
import { logQualities } from "../engine/qualities";
import { useMemo, useState } from "react";
import { dotSize, groupByDay, weekGrid } from "../engine/history";
import "./LogHistory.css";
import { RunForm, WeighInForm } from "../components/Forms";
import { StrengthCard } from "../components/StrengthCard";
import { canRerun } from "../engine/plan";
import { localToday } from "../engine/dates";
import { editedLiftKg, kgToLiftUnit } from "../lib/units";
import type { LogEntry, LogKind } from "../data/model";
import { useData } from "../data/store";
import { formatDay } from "../engine/dates";
import { scalesUsed } from "../engine/body";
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
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const today = localToday();
  const grid = useMemo(() => weekGrid(state.logs, state.workouts, today, 8), [state.logs, state.workouts, today]);
  const groups = useMemo(
    () => groupByDay(state.logs.filter((l) => (filter === "all" || l.kind === filter) && (!day || l.date === day))),
    [state.logs, filter, day]
  );

  return (
    <section className="log">
      <div className="row-between">
        <h1>Log</h1>
        <button className="add-btn" onClick={() => setAdding(!adding)} aria-expanded={adding} aria-label="Add an entry">+</button>
      </div>
      {adding && <AddEntry onDone={() => setAdding(false)} />}
      <UnlinkedGarmin />

      <article className="card week-grid" aria-label="Training by week">
        <div className="grid-row grid-head" aria-hidden="true">
          <span />
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} className="mono muted">{d}</span>)}
          <span />
        </div>
        {grid.map((w) => (
          <div key={w.start} className="grid-row">
            <span className="mono muted grid-week">{w.start === grid[0].start ? "This wk" : formatDay(w.start, false)}</span>
            {w.days.map((d) => (
              <button
                key={d.date}
                className={`grid-cell${day === d.date ? " selected" : ""}${d.date === today ? " today" : ""}`}
                disabled={d.future}
                onClick={() => setDay(day === d.date ? null : d.date)}
                aria-label={`${formatDay(d.date)}${d.minutes ? ` · ${d.minutes} min training` : " · rest"}`}
                aria-pressed={day === d.date}
              >
                <span className={`grid-dot s${dotSize(d.minutes)}`} />
              </button>
            ))}
            <span className="mono grid-total">{w.minutes ? hm(w.minutes) : "–"}</span>
          </div>
        ))}
        <p className="mono muted grid-note">Dot size = training minutes. Tap a day to see it.</p>
      </article>

      <div className="chips-row">
        {FILTERS.map((f) => (
          <button key={f.id} className={filter === f.id ? "chip on" : "chip"} onClick={() => setFilter(f.id)}>{f.label}</button>
        ))}
        {day && (
          <button className="chip on" onClick={() => setDay(null)} aria-label="Show all days">{formatDay(day)} ✕</button>
        )}
      </div>
      {groups.length === 0 && <p className="muted">{day ? "Nothing logged that day." : "Nothing logged yet. Sessions, runs, meals and weigh-ins show up here as you log them."}</p>}
      {groups.map((g) => (
        <div key={g.date} className="day-group">
          <h3 className="day-head">{g.date === today ? "Today" : formatDay(g.date)}</h3>
          <ul className="history">
            {(filter === "all" ? g.logs.filter((l) => !COMPACT.has(l.kind)) : g.logs).map((l) => (
              <li key={l.id} className="card entry-card">
                <div className="card-head">
                  <span className="tags">
                    <Tags qualities={logQualities(l, state.exercises, state.items)} area={l.kind === "weigh-in" || l.kind === "photo-set" || l.kind === "posture" ? "Body" : l.kind === "meal" ? "Fuel" : l.kind} />
                    {l.source && l.source !== "app" && <span className="tag plain">{l.source === "garmin" ? "Garmin" : "Claude"}</span>}
                  </span>
                </div>
                <h2 className="entry-title">{l.exerciseName ?? l.title ?? l.kind}</h2>
                <p>{describe(l, state.settings)}</p>
                {l.outcome && <p className="muted">{l.outcome}</p>}
                {l.note && <p className="note-text">{l.note}</p>}
                {editing === l.id && <EditEntry log={l} onDone={() => setEditing(null)} />}
                <div className="card-foot">
                  {editing !== l.id && l.kind !== "photo-set" ? <button className="link-btn" onClick={() => setEditing(l.id)}>Edit</button> : <span />}
                  {editing !== l.id ? null : confirm === l.id ? (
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
          {filter === "all" && <DaySummary logs={g.logs} unit={state.settings.weightUnit} onOpen={(k) => { setFilter(k); setDay(g.date); }} />}
        </div>
      ))}
    </section>
  );
}

/** In "All", body and fuel entries fold into one quiet ledger per day so training stays readable. */
const COMPACT = new Set<LogKind>(["meal", "readiness", "checkin", "weigh-in"]);

function DaySummary({ logs, unit, onOpen }: { logs: LogEntry[]; unit: "lb" | "kg"; onOpen: (k: "meal" | "weigh-in") => void }) {
  const meals = logs.filter((l) => l.kind === "meal");
  const weigh = logs.find((l) => l.kind === "weigh-in" && l.weightLb);
  const other = logs.filter((l) => l.kind === "readiness" || l.kind === "checkin");
  if (!meals.length && !weigh && !other.length) return null;
  const kcal = meals.reduce((t, m) => t + (m.kcal ?? 0), 0);
  const protein = meals.reduce((t, m) => t + (m.proteinG ?? 0), 0);
  const weight = weigh?.weightLb != null ? (unit === "kg" ? `${(weigh.weightLb * 0.4536).toFixed(1)} kg` : `${weigh.weightLb} lb`) : "";
  return (
    <div className="day-summary">
      {weigh && (
        <button className="day-summary-row" onClick={() => onOpen("weigh-in")}>
          <span>Weigh-in</span>
          <span className="mono muted">{weight}{weigh.bodyFatPct != null ? ` · ${weigh.bodyFatPct}% fat` : ""}</span>
          <span className="chev" aria-hidden="true">›</span>
        </button>
      )}
      {meals.length > 0 && (
        <button className="day-summary-row" onClick={() => onOpen("meal")}>
          <span>{meals.length} {meals.length === 1 ? "meal" : "meals"}</span>
          <span className="mono muted">{kcal.toLocaleString("en-US")} kcal · {Math.round(protein)} g protein</span>
          <span className="chev" aria-hidden="true">›</span>
        </button>
      )}
      {other.map((l) => (
        <p key={l.id} className="day-summary-line muted">{l.title ?? l.kind}</p>
      ))}
    </div>
  );
}

const hm = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);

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
        l.scale ? `on ${l.scale}` : "",
      ].filter(Boolean).join(" · ");
    default:
      return "Done";
  }
}

/** LG-3: edit an entry. Lift sets re-run the progression only on the lift's latest entry; older ones keep date and note. */
function EditEntry({ log, onDone }: { log: LogEntry; onDone: () => void }) {
  const { state, actions } = useData();
  const unit = state.settings.weightUnit;
  const ex = state.exercises.find((e) => e.id === log.exerciseId);
  const rerun = canRerun(log, ex, state.logs);
  const [date, setDate] = useState(log.date);
  const [note, setNote] = useState(log.note ?? "");
  const [f, setF] = useState<Record<string, string>>(() => ({
    distanceMi: log.distanceMi != null ? String(log.distanceMi) : "",
    durationMin: log.durationMin != null ? String(log.durationMin) : "",
    avgHr: log.avgHr != null ? String(log.avgHr) : "",
    weightLb: log.weightLb != null ? String(log.weightLb) : "",
    bodyFatPct: log.bodyFatPct != null ? String(log.bodyFatPct) : "",
    waterPct: log.waterPct != null ? String(log.waterPct) : "",
    muscleMassLb: log.muscleMassLb != null ? String(log.muscleMassLb) : "",
    scale: log.scale ?? "",
    title: log.title ?? "",
    kcal: log.kcal != null ? String(log.kcal) : "",
    proteinG: log.proteinG != null ? String(log.proteinG) : "",
    time: log.time ?? "",
  }));
  const [reps, setReps] = useState<string[]>((log.sets ?? []).map((x) => String(x.reps)));
  const shownWts = (log.sets ?? []).map((x) => (x.weightKg != null ? String(kgToLiftUnit(x.weightKg, unit)) : ""));
  const [wts, setWts] = useState<string[]>(shownWts);
  const [msg, setMsg] = useState<string | null>(null);
  const num = (k: string) => {
    const v = parseFloat(f[k]);
    return f[k].trim() && Number.isFinite(v) ? v : undefined;
  };
  const field = (k: string, label: string, mode: "decimal" | "text" = "decimal") => (
    <label className="set" key={k}>
      <span>{label}</span>
      <input inputMode={mode} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );

  async function save() {
    const base: Partial<LogEntry> = { date, note: note.trim() || undefined };
    if (log.kind === "run") Object.assign(base, { distanceMi: num("distanceMi"), durationMin: num("durationMin"), avgHr: num("avgHr") });
    if (log.kind === "weigh-in") Object.assign(base, { weightLb: num("weightLb"), bodyFatPct: num("bodyFatPct"), waterPct: num("waterPct"), muscleMassLb: num("muscleMassLb"), scale: f.scale.trim() || undefined });
    if (log.kind === "meal") Object.assign(base, { title: f.title.trim() || log.title, kcal: num("kcal") ?? 0, proteinG: num("proteinG") ?? 0, time: f.time || undefined });
    await actions.updateLog(log.id, base);
    if (log.kind === "strength" && rerun && log.sets) {
      const sets = log.sets.map((x, i) => ({
        ...x,
        reps: Math.max(0, parseInt(reps[i] ?? "", 10) || 0),
        weightKg: x.weightKg != null ? editedLiftKg(x.weightKg, shownWts[i], wts[i] ?? "", unit) : undefined,
      }));
      const changed = sets.some((x, i) => x.reps !== log.sets![i].reps || x.weightKg !== log.sets![i].weightKg);
      if (changed) {
        const out = await actions.editStrengthSets(log, sets);
        setMsg(out);
        return;
      }
    }
    onDone();
  }

  return (
    <div className="edit-entry">
      <div className="grid-form">
        <label className="set">
          <span>Date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {log.kind === "run" && [field("distanceMi", "Distance (mi)"), field("durationMin", "Minutes"), field("avgHr", "Avg HR")]}
        {log.kind === "weigh-in" && [field("weightLb", "Weight (lb)"), field("bodyFatPct", "Body fat %"), field("waterPct", "Water %"), field("muscleMassLb", "Muscle (lb)"), field("scale", "Scale", "text")]}
        {log.kind === "meal" && [field("title", "Meal", "text"), field("kcal", "Calories"), field("proteinG", "Protein (g)"), field("time", "Time (HH:MM)", "text")]}
        {log.kind === "strength" &&
          (rerun ? (
            (log.sets ?? []).map((x, i) => (
              <div className="set" key={i}>
                <span>Set {i + 1}</span>
                {x.weightKg != null && (
                  <input aria-label={`Set ${i + 1} weight (${unit})`} inputMode="decimal" value={wts[i] ?? ""} onChange={(e) => setWts(wts.map((v, j) => (j === i ? e.target.value : v)))} />
                )}
                <input aria-label={`Set ${i + 1} reps`} inputMode="numeric" value={reps[i] ?? ""} onChange={(e) => setReps(reps.map((v, j) => (j === i ? e.target.value : v)))} />
              </div>
            ))
          ) : (
            <p className="muted span">Later sessions already built on these sets, so only the date and note can change here.</p>
          ))}
        <input className="note span" placeholder="Note" value={note} onChange={(e) => setNote(e.target.value)} />
        {log.kind === "strength" && rerun && <p className="muted span">Changing sets re-runs the progression for {log.exerciseName}.</p>}
        {msg && <p className="saved span">✓ {msg}</p>}
        <div className="actions span">
          {msg ? <button onClick={onDone}>Close</button> : <button className="primary" onClick={save}>Save</button>}
          {!msg && <button className="link-btn" onClick={onDone}>Cancel</button>}
        </div>
      </div>
    </div>
  );
}

/** LG-3 "+": add any entry for any date. */
function AddEntry({ onDone }: { onDone: () => void }) {
  const { state, actions } = useData();
  const [date, setDate] = useState(localToday());
  const [kind, setKind] = useState<"run" | "weigh-in" | "meal" | "mobility" | "strength">("run");
  const [exId, setExId] = useState(state.exercises[0]?.id ?? "");
  const [meal, setMeal] = useState({ title: "", kcal: "", proteinG: "" });
  const [mob, setMob] = useState("Mobility");
  const ex = state.exercises.find((e) => e.id === exId);
  const kinds = [
    ["run", "Run"],
    ["weigh-in", "Weigh-in"],
    ["meal", "Meal"],
    ["mobility", "Mobility"],
    ["strength", "Lift"],
  ] as const;
  return (
    <article className="card">
      <div className="row-between">
        <h2 style={{ fontSize: "var(--fs-xl)" }}>Add an entry</h2>
        <input type="date" value={date} max={localToday()} onChange={(e) => e.target.value && setDate(e.target.value > localToday() ? localToday() : e.target.value)} aria-label="Date" style={{ width: "auto" }} />
      </div>
      <div className="chips-row">
        {kinds.map(([k, label]) => (
          <button key={k} className={kind === k ? "chip on" : "chip"} onClick={() => setKind(k)}>{label}</button>
        ))}
      </div>
      {kind === "run" && <RunForm settings={state.settings} onSave={async (r) => { await actions.addLog({ date, kind: "run", title: "Run", ...r, note: r.note || undefined }); onDone(); }} />}
      {kind === "weigh-in" && <WeighInForm settings={state.settings} scales={scalesUsed(state.logs)} onSave={async (w) => { await actions.addLog({ date, kind: "weigh-in", title: "Weigh-in", ...w, note: w.note || undefined }); onDone(); }} />}
      {kind === "meal" && (
        <div className="grid-form">
          <label className="set span"><span>Meal</span><input value={meal.title} onChange={(e) => setMeal({ ...meal, title: e.target.value })} /></label>
          <label className="set"><span>Calories</span><input inputMode="numeric" value={meal.kcal} onChange={(e) => setMeal({ ...meal, kcal: e.target.value })} /></label>
          <label className="set"><span>Protein (g)</span><input inputMode="numeric" value={meal.proteinG} onChange={(e) => setMeal({ ...meal, proteinG: e.target.value })} /></label>
          <div className="actions span">
            <button
              className="primary"
              disabled={!meal.title.trim() || !(parseFloat(meal.kcal) >= 0)}
              onClick={async () => {
                await actions.logMeal({ date, title: meal.title.trim(), kcal: Math.round(parseFloat(meal.kcal)), proteinG: Math.round(parseFloat(meal.proteinG) || 0) });
                onDone();
              }}
            >
              Save meal
            </button>
          </div>
        </div>
      )}
      {kind === "mobility" && (
        <div className="actions">
          <input value={mob} onChange={(e) => setMob(e.target.value)} aria-label="What you did" />
          <button className="primary" onClick={async () => { await actions.addLog({ date, kind: "mobility", title: mob.trim() || "Mobility" }); onDone(); }}>Save</button>
        </div>
      )}
      {kind === "strength" && (
        <>
          <label className="set">
            <span>Exercise</span>
            <select value={exId} onChange={(e) => setExId(e.target.value)}>
              {state.exercises.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </label>
          {ex && (
            <StrengthCard
              key={ex.id}
              exercise={ex}
              forceTest={false}
              unit={state.settings.weightUnit}
              loggedToday={null}
              onSave={(k, sets, note) => actions.logStrength({ exercise: ex, kind: k, sets, date, note })}
            />
          )}
        </>
      )}
    </article>
  );
}
