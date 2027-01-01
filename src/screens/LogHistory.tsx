import { Confirm } from "../components/Confirm";
import { Tags } from "../components/Brand";
import { UnlinkedGarmin } from "../components/GarminAttach";
import { logQualities } from "../engine/qualities";
import { useMemo, useState } from "react";
import { dotSize, groupByDay, weekGrid } from "../engine/history";
import "./LogHistory.css";
import { RunForm, WeighInForm } from "../components/Forms";
import { StrengthCard } from "../components/StrengthCard";
import { canRerun, removeNote } from "../engine/plan";
import { benchmark, clockText } from "../engine/benchmarks";
import { localToday } from "../engine/dates";
import { editedLiftKg, editedNumber, kgToLiftUnit, shownNumber, formatNum } from "../lib/units";
import { checkMeal, checkRun, checkWeighIn, type Check } from "../engine/inputs";
import { KG_PER_LB, KM_PER_MI, type LogEntry, type LogKind } from "../data/model";
import { useData } from "../data/store";
import { formatDay } from "../engine/dates";
import { scalesUsed } from "../engine/body";
import { afterPainLine, screenSummary } from "../engine/foundation";
import { CONDITIONS, needsCountChoice, testById, testLogLine, withCountConditions } from "../engine/tests";
import { readinessLine, type Feel, type Pain, type Readiness } from "../engine/readiness";
import { liftLabel, minutesLabel, paceLabel, showDistance, showWeight } from "../lib/units";

const FILTERS: { id: LogKind | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "strength", label: "Strength" },
  { id: "run", label: "Runs" },
  { id: "weigh-in", label: "Weigh-ins" },
  { id: "mobility", label: "Mobility" },
  { id: "meal", label: "Meals" },
  { id: "benchmark", label: "Tests" },
  { id: "readiness", label: "Readiness" },
];
/** The Tests chip shows benchmarks, posture checks and foundation screens together. */
const inFilter = (kind: LogKind, f: LogKind | "all") => f === "all" || kind === f || (f === "benchmark" && (kind === "posture" || kind === "screen"));

export default function LogHistory() {
  const { state, actions } = useData();
  const [filter, setFilter] = useState<LogKind | "all">("all");
  const [confirm, setConfirm] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const today = localToday();
  const painShown = new Set<string>();
  const grid = useMemo(() => weekGrid(state.logs, state.workouts, today, 8), [state.logs, state.workouts, today]);
  const groups = useMemo(
    () => groupByDay(state.logs.filter((l) => inFilter(l.kind, filter) && (!day || l.date === day))),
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

      <div className="chips-row scroll">
        {FILTERS.map((f) => (
          <button key={f.id} aria-pressed={filter === f.id} className={filter === f.id ? "chip on" : "chip"} onClick={() => setFilter(f.id)}>{f.label}</button>
        ))}
        {day && (
          <button className="chip on" onClick={() => setDay(null)} aria-label={`${formatDay(day)}, show all days`}>{formatDay(day)} ✕</button>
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
                <p>{describe(l, state.settings, state.logs)}</p>
                {l.outcome && <p className="muted">{l.outcome}</p>}
                {(() => {
                  // The finish's "Any pain now?" shows once, on the session's first row.
                  if (!l.workoutId || painShown.has(l.workoutId)) return null;
                  painShown.add(l.workoutId);
                  const w = state.workouts.find((x) => x.id === l.workoutId);
                  const line = w && afterPainLine(w);
                  return line ? <p className="mono warn-text after-pain">{line}</p> : null;
                })()}
                {l.note && <p className="note-text">{l.note}</p>}
                {editing === l.id && <EditEntry log={l} onDone={() => setEditing(null)} />}
                <div className="card-foot">
                  {editing !== l.id && l.kind !== "photo-set" ? <button className="link-btn" onClick={() => setEditing(l.id)}>Edit</button> : <span />}
                  {/* Delete sits on the entry itself (not only inside Edit), photo sets included. */}
                  {confirm === l.id ? (
                    <Confirm
                      compact
                      question={l.kind === "photo-set" ? "Delete this photo set from the log? The photos stay in your Drive." : `Delete this entry for good?${removeNote(l, state.exercises.find((e) => e.id === l.exerciseId), state.logs)}`}
                      action="Delete for good"
                      onConfirm={() => actions.removeLog(l.id).then(() => setConfirm(null))}
                      onKeep={() => setConfirm(null)}
                    />
                  ) : (
                    <button className="link-btn danger-link" onClick={() => setConfirm(l.id)}>Delete</button>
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

function DaySummary({ logs, unit, onOpen }: { logs: LogEntry[]; unit: "lb" | "kg"; onOpen: (k: "meal" | "weigh-in" | "readiness") => void }) {
  const meals = logs.filter((l) => l.kind === "meal");
  const weigh = logs.find((l) => l.kind === "weigh-in" && l.weightLb);
  const other = logs.filter((l) => l.kind === "readiness" || l.kind === "checkin");
  if (!meals.length && !weigh && !other.length) return null;
  const kcal = meals.reduce((t, m) => t + (m.kcal ?? 0), 0);
  const protein = meals.reduce((t, m) => t + (m.proteinG ?? 0), 0);
  const weight = weigh?.weightLb != null ? (unit === "kg" ? `${formatNum(weigh.weightLb * KG_PER_LB, 1)} kg` : `${formatNum(weigh.weightLb, 1)} lb`) : "";
  return (
    <div className="day-summary">
      {weigh && (
        <button className="day-summary-row" onClick={() => onOpen("weigh-in")}>
          <span>Weigh-in</span>
          <span className="mono muted">{weight}{weigh.bodyFatPct != null ? ` · ${formatNum(weigh.bodyFatPct, 1)}% body fat` : ""}</span>
          <span className="chev" aria-hidden="true">›</span>
        </button>
      )}
      {meals.length > 0 && (
        <button className="day-summary-row" onClick={() => onOpen("meal")}>
          <span>{meals.length} {meals.length === 1 ? "meal" : "meals"}</span>
          <span className="mono muted">{formatNum(kcal)} kcal · {Math.round(protein)} g protein</span>
          <span className="chev" aria-hidden="true">›</span>
        </button>
      )}
      {other.map((l) =>
        l.kind === "readiness" && l.readiness ? (
          // What the morning check said, and a way to change it (page review, Dec 19).
          <button key={l.id} className="day-summary-row" onClick={() => onOpen("readiness")}>
            <span>Readiness</span>
            <span className="mono muted">{readinessLine(l.readiness)}</span>
            <span className="chev" aria-hidden="true">›</span>
          </button>
        ) : (
          <p key={l.id} className="day-summary-line muted">{l.title ?? l.kind}</p>
        )
      )}
    </div>
  );
}

const hm = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);

function describe(l: LogEntry, s: Parameters<typeof showDistance>[1], logs: LogEntry[]): string {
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
      return [`${formatNum(l.kcal ?? 0)} kcal`, `${l.proteinG ?? 0} g protein`, l.carbsG != null ? `${l.carbsG} g carbs` : "", l.fatG != null ? `${l.fatG} g fat` : "", l.time ?? ""]
        .filter(Boolean)
        .join(" · ");
    case "weigh-in":
      return [
        l.weightLb ? showWeight(l.weightLb, s) : "",
        l.bodyFatPct ? `${formatNum(l.bodyFatPct, 1)}% body fat` : "",
        l.waterPct ? `${formatNum(l.waterPct, 1)}% water` : "",
        l.muscleMassLb ? `${showWeight(l.muscleMassLb, s)} muscle` : "",
        l.scale ? `on ${l.scale}` : "",
      ].filter(Boolean).join(" · ");
    case "benchmark": {
      const b = benchmark(l.benchmarkId ?? "");
      if (!b) return testLogLine(logs, l) ?? "Done";
      if (l.value == null) return "Done";
      return b.unit === "kg" ? `${kgToLiftUnit(l.value, s.weightUnit)} ${s.weightUnit} per hand` : clockText(l.value);
    }
    case "posture": {
      const p = l.posture;
      if (!p) return "Done";
      const n = p.findings.filter((x) => x.severity !== "ok").length;
      const view = p.view.charAt(0).toUpperCase() + p.view.slice(1);
      return `${view} · ${n === 0 ? "all within limits" : `${n} finding${n === 1 ? "" : "s"}`}`;
    }
    case "readiness":
      return l.readiness ? readinessLine(l.readiness) : "Done";
    case "checkin":
      return l.checkin?.summary ?? "Weekly check-in";
    case "screen":
      return l.screen ? screenSummary(l.screen) : "Foundation screen";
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
  // Every number shows in the user's unit; untouched fields keep the stored value exactly.
  const st = state.settings;
  const km = st.distanceUnit === "km", kg = st.weightUnit === "kg";
  const toShownMi = (mi: number) => (km ? mi * KM_PER_MI : mi);
  const toMi = (v: number) => (km ? v / KM_PER_MI : v);
  const toShownLb = (lb: number) => (kg ? lb * KG_PER_LB : lb);
  const toLb = (v: number) => (kg ? v / KG_PER_LB : v);
  const shown: Record<string, string> = {
    distanceMi: shownNumber(log.distanceMi, toShownMi),
    durationMin: shownNumber(log.durationMin),
    avgHr: shownNumber(log.avgHr),
    weightLb: shownNumber(log.weightLb, toShownLb),
    bodyFatPct: shownNumber(log.bodyFatPct),
    waterPct: shownNumber(log.waterPct),
    muscleMassLb: shownNumber(log.muscleMassLb, toShownLb),
    kcal: shownNumber(log.kcal),
    proteinG: shownNumber(log.proteinG),
    carbsG: shownNumber(log.carbsG),
    fatG: shownNumber(log.fatG),
  };
  const [f, setF] = useState<Record<string, string>>(() => ({ ...shown, scale: log.scale ?? "", title: log.title ?? "", time: log.time ?? "" }));
  const [reps, setReps] = useState<string[]>((log.sets ?? []).map((x) => String(x.reps)));
  const shownWts = (log.sets ?? []).map((x) => (x.weightKg != null ? String(kgToLiftUnit(x.weightKg, unit)) : ""));
  const [wts, setWts] = useState<string[]>(shownWts);
  // A quality test is fixed where it's listed (page review, Dec 18): its result and conditions.
  const qualityTest = log.kind === "benchmark" && !!testById(log.benchmarkId ?? "");
  const [testValue, setTestValue] = useState(log.value != null ? String(log.value) : "");
  const [conds, setConds] = useState<string[]>(log.test?.conditions ?? []);
  const [askCount, setAskCount] = useState(false);
  const [ready, setReady] = useState<Readiness | null>(log.readiness ?? null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [askBig, setAskBig] = useState<string | null>(null);
  const num = (k: string, toStored?: (n: number) => number) => editedNumber((log as unknown as Record<string, number | undefined>)[k], shown[k] ?? "", f[k] ?? "", toStored);
  const field = (k: string, label: string, mode: "decimal" | "text" | "time" = "decimal") => (
    <label className="set" key={k}>
      <span>{label}</span>
      {mode === "time" ? (
        <input type="time" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
      ) : (
        <input inputMode={mode} value={f[k]} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setErr(null); setAskBig(null); }} />
      )}
    </label>
  );

  /** `countAs`: the conditions chosen at "Count this result?" (page review, Dec 19). */
  async function save(countAs?: string[]) {
    const base: Partial<LogEntry> = { date, note: note.trim() || undefined };
    let check: Check = {};
    if (log.kind === "run") {
      const r = { distanceMi: num("distanceMi", toMi), durationMin: num("durationMin"), avgHr: num("avgHr") };
      check = checkRun(r);
      Object.assign(base, r);
    }
    if (log.kind === "weigh-in") {
      const w = { weightLb: num("weightLb", toLb), bodyFatPct: num("bodyFatPct"), waterPct: num("waterPct"), muscleMassLb: num("muscleMassLb", toLb) };
      check = checkWeighIn(w);
      Object.assign(base, w, { scale: f.scale.trim() || undefined });
    }
    if (log.kind === "meal") {
      const m = { kcal: num("kcal"), proteinG: num("proteinG") ?? 0, carbsG: num("carbsG"), fatG: num("fatG") };
      check = checkMeal(m);
      Object.assign(base, m, { title: f.title.trim() || log.title, time: f.time || undefined });
    }
    if (qualityTest) {
      const v = Number(testValue);
      if (!(v > 0)) return setErr("Enter the result you got.");
      // Edit follows the count rule: without both ticked, ask first (never store an uncounted result silently).
      if (!countAs && needsCountChoice(conds)) return setAskCount(true);
      Object.assign(base, { value: v, test: { ...(log.test ?? {}), conditions: countAs ?? conds } });
    }
    if (log.kind === "readiness" && ready) {
      const h = parseFloat(String(ready.sleepH ?? ""));
      Object.assign(base, { readiness: { ...ready, sleepH: Number.isFinite(h) && h > 0 ? h : undefined, painWhere: ready.pain === "none" ? undefined : ready.painWhere?.trim() || undefined } });
    }
    if (Object.values(base).some((v) => typeof v === "number" && Number.isNaN(v))) return setErr("That isn't a number. Check the fields.");
    if (check.error) return setErr(check.error);
    if (check.confirm && askBig !== check.confirm) return setAskBig(check.confirm);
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
        {log.kind === "run" && [field("distanceMi", `Distance (${st.distanceUnit})`), field("durationMin", "Minutes"), field("avgHr", "Avg HR")]}
        {log.kind === "weigh-in" && [field("weightLb", `Weight (${st.weightUnit})`), field("bodyFatPct", "Body fat %"), field("waterPct", "Water %"), field("muscleMassLb", `Muscle (${st.weightUnit})`), field("scale", "Scale", "text")]}
        {qualityTest && (
          <>
            <label className="set">
              <span>Result</span>
              <input aria-label="Result" inputMode="decimal" value={testValue} onChange={(e) => { setTestValue(e.target.value); setErr(null); }} />
            </label>
            <div className="td-conds span" role="group" aria-label="Conditions">
              {CONDITIONS.map((c) => (
                <label key={c.id} className="td-cond">
                  <input type="checkbox" checked={conds.includes(c.id)} onChange={(e) => setConds((x) => (e.target.checked ? [...x, c.id] : x.filter((y) => y !== c.id)))} />
                  <span>{c.label}</span>
                </label>
              ))}
            </div>
          </>
        )}
        {log.kind === "readiness" && ready && (
          <>
            <label className="set">
              <span>Feel</span>
              <select aria-label="Feel" value={ready.feel} onChange={(e) => setReady({ ...ready, feel: e.target.value as Feel })}>
                <option value="good">Good</option>
                <option value="off">Slightly off</option>
                <option value="fatigued">Fatigued</option>
              </select>
            </label>
            <label className="set">
              <span>Sleep (h)</span>
              <input aria-label="Sleep hours" inputMode="decimal" value={ready.sleepH ?? ""} onChange={(e) => setReady({ ...ready, sleepH: e.target.value as unknown as number })} />
            </label>
            <label className="set">
              <span>Soreness</span>
              <select aria-label="Soreness" value={ready.sore ?? "no"} onChange={(e) => setReady({ ...ready, sore: e.target.value as Readiness["sore"] })}>
                <option value="no">None</option>
                <option value="some">Some</option>
                <option value="very">Very sore</option>
              </select>
            </label>
            <label className="set">
              <span>Pain</span>
              <select aria-label="Pain" value={ready.pain} onChange={(e) => setReady({ ...ready, pain: e.target.value as Pain })}>
                <option value="none">None</option>
                <option value="niggle">Niggle</option>
                <option value="warmup-off">Warm-up felt off</option>
                <option value="bad">Bad</option>
              </select>
            </label>
            {ready.pain !== "none" && (
              <label className="set span">
                <span>Where</span>
                <input aria-label="Where it hurts" value={ready.painWhere ?? ""} onChange={(e) => setReady({ ...ready, painWhere: e.target.value })} />
              </label>
            )}
          </>
        )}
        {log.kind === "meal" && [field("title", "Meal", "text"), field("kcal", "Calories"), field("proteinG", "Protein (g)"), field("carbsG", "Carbs (g)"), field("fatG", "Fat (g)"), field("time", "Time", "time")]}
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
        <label className="set span"><span>Note</span><input className="note" value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {log.kind === "strength" && rerun && <p className="muted span">Changing sets re-runs the progression for {log.exerciseName}.</p>}
        {msg && <p className="saved span">✓ {msg}</p>}
        {err && <p className="error span" role="alert">{err}</p>}
        {askBig && <p className="warn span" role="alert">{askBig}</p>}
        {askCount ? (
          <div className="td-count span" role="group" aria-label="Count this result?">
            <p className="fd-title">Count this result?</p>
            <p className="muted">It counts only when you were rested and did the same warm-up, so tests compare like with like.</p>
            <button className="primary go" onClick={() => save(withCountConditions(conds))}>Yes, rested and warmed up</button>
            <button onClick={() => save(conds)}>Log it, don't count</button>
          </div>
        ) : (
          <div className="actions span">
            {msg ? <button onClick={onDone}>Close</button> : <button className="primary" onClick={() => save()}>{askBig ? "Save anyway" : "Save"}</button>}
            {!msg && <button className="link-btn" onClick={onDone}>Cancel</button>}
          </div>
        )}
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
  const [meal, setMeal] = useState({ title: "", kcal: "", proteinG: "", time: "" });
  const [mealErr, setMealErr] = useState<string | null>(null);
  const [mealAsk, setMealAsk] = useState<string | null>(null);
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
          <button key={k} aria-pressed={kind === k} className={kind === k ? "chip on" : "chip"} onClick={() => setKind(k)}>{label}</button>
        ))}
      </div>
      {kind === "run" && <RunForm settings={state.settings} onSave={async (r) => { await actions.addLog({ date, kind: "run", title: "Run", ...r, note: r.note || undefined }); onDone(); }} />}
      {kind === "weigh-in" && <WeighInForm settings={state.settings} scales={scalesUsed(state.logs)} onSave={async (w) => { await actions.addLog({ date, kind: "weigh-in", title: "Weigh-in", ...w, note: w.note || undefined }); onDone(); }} />}
      {kind === "meal" && (
        <div className="grid-form">
          <label className="set span"><span>Meal</span><input value={meal.title} onChange={(e) => setMeal({ ...meal, title: e.target.value })} /></label>
          <label className="set"><span>Calories</span><input inputMode="numeric" value={meal.kcal} onChange={(e) => setMeal({ ...meal, kcal: e.target.value })} /></label>
          <label className="set"><span>Protein (g)</span><input inputMode="numeric" value={meal.proteinG} onChange={(e) => { setMeal({ ...meal, proteinG: e.target.value }); setMealErr(null); }} /></label>
          <label className="set"><span>Time</span><input type="time" value={meal.time} onChange={(e) => setMeal({ ...meal, time: e.target.value })} /></label>
          {mealErr && <p className="error span" role="alert">{mealErr}</p>}
          {mealAsk && <p className="warn span" role="alert">{mealAsk}</p>}
          <div className="actions span">
            <button
              className="primary"
              disabled={!meal.title.trim() || !meal.kcal.trim()}
              onClick={async () => {
                const kcal = Math.round(parseFloat(meal.kcal));
                const proteinG = meal.proteinG.trim() ? Math.round(parseFloat(meal.proteinG)) : 0;
                const c = Number.isNaN(kcal) || Number.isNaN(proteinG) ? { error: "Calories and protein are numbers." } : checkMeal({ kcal, proteinG });
                if (c.error) return setMealErr(c.error);
                if (c.confirm && mealAsk !== c.confirm) return setMealAsk(c.confirm);
                await actions.logMeal({ date, title: meal.title.trim(), kcal, proteinG, time: meal.time || undefined });
                onDone();
              }}
            >
              {mealAsk ? "Save anyway" : "Save meal"}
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
