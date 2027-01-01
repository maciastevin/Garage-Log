import { KG_PER_LB } from "../data/model";
import { WhatsThis } from "./WhatsThis";
import { useState } from "react";
import type { Settings } from "../data/model";
import { useData } from "../data/store";
import { BENCHMARKS, benchmarkResults, clockText, parseClock } from "../engine/benchmarks";
import { bodyFatCheck } from "../engine/body";
import { checkinDue, weeklyCheckIn } from "../engine/checkin";
import { addDays, formatDay } from "../engine/dates";
import { afterPainCarry } from "../engine/foundation";
import { latestIfThen, weekOnPlan, weekTally } from "../engine/habit";
import { loadCheck } from "../engine/load";
import { useLadder } from "./Foundation";
import { painFreeDays } from "../engine/tests";
import { adviceFor, easyModeLine, easyModeOn, painPattern, readinessOn, type Feel, type Pain, type Readiness } from "../engine/readiness";
import { mileageRamp } from "../engine/runs";
import { recoveryNote, sleepChip } from "../engine/recovery";
import { missedSessions, shiftFromMissed } from "../engine/week";
import { kgToLiftUnit, liftToKg, showDistance, formatNum } from "../lib/units";
import { rebalanceMacros } from "../engine/fuel";
import "./Coach.css";

/** Coaching cards (audit R2–R6, R10): readiness, easy mode, back on track, weekly check-in, load, benchmarks. */

const SLEEP: [number, string][] = [[5, "≤5 h"], [6, "6 h"], [7, "7 h"], [8, "8+ h"]];
const FEEL: [Feel, string][] = [["good", "Good"], ["off", "Slightly off"], ["fatigued", "Wiped"]];
const SORE: [NonNullable<Readiness["sore"]>, string][] = [["no", "Not sore"], ["some", "A bit sore"], ["very", "Very sore"]];
const PAIN: [Pain, string][] = [["none", "None"], ["niggle", "Niggle"], ["warmup-off", "Felt off warming up"], ["bad", "Bad"]];

export function Chips<T extends string | number>({ label, options, value, onPick }: { label: string; options: [T, string][]; value: T | undefined; onPick: (v: T) => void }) {
  return (
    <div className="coach-q" role="group" aria-label={label}>
      <span className="eyebrow">{label}</span>
      <div className="coach-chips">
        {options.map(([v, l]) => (
          <button key={String(v)} type="button" className={value === v ? "chip on" : "chip"} aria-pressed={value === v} onClick={() => onPick(v)}>{l}</button>
        ))}
      </div>
    </div>
  );
}

/** R4: the 20-second morning check. Today only; once saved it shows the advice and the rules that fired. */
/** What readiness changes today: lift weights, how hard to push a max test, or a run's effort. */
export type ReadinessFocus = "weights" | "test" | "run";
const FOCUS_LINE: Record<ReadinessFocus, string> = {
  weights: "Sleep, energy and pain set today's weights.",
  test: "Sleep, energy and pain decide whether today's max test goes ahead.",
  run: "Sleep, energy and pain set today's run effort.",
};

export function ReadinessCard({ date, focus = "weights" }: { date: string; focus?: ReadinessFocus }) {
  const { state, actions } = useData();
  const saved = readinessOn(state.logs, date);
  // Garmin sleep/HRV/resting HR, when the connector sends them: prefills sleep and adds a line.
  const garmin = recoveryNote(state.recovery, date);
  // Pain given at the last finish (page review, Dec 17): the next session that loads it opens lighter.
  const carried = afterPainCarry(state.workouts, state.exercises, date).map(
    (c) => `Pain ${c.score}/10 at ${c.where} after ${c.title} on ${formatDay(c.date, false)}: the next session that loads it opens lighter.`,
  );
  const carriedLines = carried.map((x) => <p key={x} className="coach-why warn-text after-pain">{x}</p>);
  const [r, setR] = useState<Partial<Readiness>>({ pain: "none", sleepH: sleepChip(garmin?.day.sleepH) });
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [easy, setEasy] = useState(false);
  // Collapsed until tapped, so the day's session (and Start workout) stays near the top of Today.
  const [open, setOpen] = useState(false);

  if (saved && !editing) {
    const a = adviceFor(saved.readiness);
    return (
      <article className={a.intensity === 100 && !a.kgOff ? "card coach ready" : "card coach caution"}>
        <div className="card-head">
          <p className="eyebrow">Readiness · {a.intensity === 100 ? "full" : a.intensity === 85 ? "lighter" : "easy"}</p>
          <button className="link-btn" onClick={() => { setR(saved.readiness); setEditing(true); }}>Change</button>
        </div>
        <h3 className="coach-title">{a.headline}</h3>
        {a.reasons.map((x) => <p key={x} className="coach-why">{x}</p>)}
        {garmin && <GarminLine note={garmin} />}
        {carriedLines}
        {(() => {
          const p = painPattern(state.logs, date);
          return p ? <p className="coach-why warn-text">{p}</p> : null;
        })()}
        {a.intensity < 100 && !easyModeOn(state.settings, date) && (
          <button className="link-btn" onClick={() => setEasy(true)}>Lighter sessions for a few days?</button>
        )}
        {easy && <EasyModeSheet date={date} onClose={() => setEasy(false)} />}
      </article>
    );
  }

  async function save() {
    if (!r.feel) return;
    setBusy(true);
    try {
      const readiness: Readiness = { feel: r.feel, pain: r.pain ?? "none", sleepH: r.sleepH, painWhere: r.pain !== "none" ? r.painWhere?.trim() || undefined : undefined };
      const a = adviceFor(readiness);
      // Say what the check decided ("full session"), not a bare percentage.
      const plan = a.intensity === 100 && !a.kgOff ? "full session" : a.intensity === 60 ? "easy day (deload)" : a.intensity === 85 ? "a bit lighter (about 10% off the weights)" : "a bit lighter";
      const title = `Readiness: ${plan}${readiness.sleepH ? ` · ${readiness.sleepH} h sleep` : ""}${readiness.pain !== "none" ? ` · pain: ${readiness.pain}` : ""}`;
      if (saved) await actions.updateLog(saved.id, { readiness, title });
      else await actions.addLog({ date, kind: "readiness", title, readiness });
      setEditing(false);
    } finally {
      setBusy(false);
    }
  }

  if (!open && !editing) {
    return (
      <article className="card coach readiness-closed">
        <div>
          <p className="eyebrow">Readiness · <span className="unit">20 s</span></p>
          <p className="coach-why">{FOCUS_LINE[focus]}</p>
          {garmin && <p className="mono muted garmin-mini">{garmin.line}</p>}
          {carriedLines}
          <WhatsThis term="readiness" />
        </div>
        <button onClick={() => setOpen(true)}>Rate readiness</button>
      </article>
    );
  }

  return (
    <article className="card coach">
      <p className="eyebrow">Readiness</p>
      <h3 className="coach-title">How are you today?</h3>
      {garmin && <GarminLine note={garmin} />}
      {carriedLines}
      <Chips label={garmin?.day.sleepH != null && r.sleepH === sleepChip(garmin.day.sleepH) ? "Sleep · filled from Garmin" : "Sleep"} options={SLEEP} value={r.sleepH} onPick={(v) => setR({ ...r, sleepH: v })} />
      <Chips label="Energy" options={FEEL} value={r.feel} onPick={(v) => setR({ ...r, feel: v })} />
      <Chips label="Soreness" options={SORE} value={r.sore} onPick={(v) => setR({ ...r, sore: v })} />
      <Chips label="Pain or a weird feeling" options={PAIN} value={r.pain} onPick={(v) => setR({ ...r, pain: v })} />
      {r.pain && r.pain !== "none" && (
        <input className="note" aria-label="Where does it hurt?" placeholder="Where? (e.g. left elbow)" value={r.painWhere ?? ""} onChange={(e) => setR({ ...r, painWhere: e.target.value })} />
      )}
      <div className="actions">
        <button disabled={!r.feel || busy} onClick={save}>{busy ? "Saving…" : "Save readiness"}</button>
        <button className="link-btn" onClick={() => { setEditing(false); setOpen(false); }}>Cancel</button>
      </div>
    </article>
  );
}

function GarminLine({ note }: { note: NonNullable<ReturnType<typeof recoveryNote>> }) {
  return (
    <div className="garmin-line">
      <p className={note.flags.length ? "garmin-verdict warn-text" : "garmin-verdict"}>{note.verdict}</p>
      <p className="mono muted">{note.line}</p>
      {note.flags.map((f) => <p key={f} className="coach-why warn-text">{f}</p>)}
    </div>
  );
}

const EASY_REASONS: [NonNullable<Settings["easyMode"]>["reason"], string][] = [["run-down", "Run down"], ["sick", "Sick"], ["medical", "Labs or doctor"], ["injury", "Niggle or injury"], ["busy", "Busy stretch"]];
const EASY_DAYS: [number, string][] = [[1, "Today"], [3, "3 days"], [7, "1 week"], [14, "2 weeks"]];

/** R10: lighter sessions and no max tests for today or up to 14 days. */
export function EasyModeSheet({ date, onClose, defaultDays = 3 }: { date: string; onClose: () => void; defaultDays?: number }) {
  const { actions } = useData();
  const [reason, setReason] = useState<NonNullable<Settings["easyMode"]>["reason"]>("run-down");
  const [days, setDays] = useState(defaultDays);
  const [busy, setBusy] = useState(false);
  async function start() {
    setBusy(true);
    try {
      await actions.saveSettings({ easyMode: { from: date, until: addDays(date, days - 1), reason } });
      onClose();
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="coach-sheet" role="group" aria-label="Lighter sessions">
      <p className="coach-why">Sessions stay on the plan but run lighter (2-Set lifts become deloads), max tests wait, runs stay easy. Train lighter; don't skip.</p>
      <Chips label="Why" options={EASY_REASONS} value={reason} onPick={setReason} />
      <Chips label="For" options={EASY_DAYS} value={days} onPick={setDays} />
      <div className="actions">
        <button disabled={busy} onClick={start}>Start lighter sessions</button>
        <button className="link-btn" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}

/** Today: the active stretch with End now, or (today only) a quiet way to start one. */
export function EasyModeBanner({ date, today }: { date: string; today?: string }) {
  const { state, actions } = useData();
  const [open, setOpen] = useState(false);
  const m = easyModeOn(state.settings, date);
  if (!m) {
    if (date !== today) return null;
    return open ? (
      <EasyModeSheet date={date} defaultDays={1} onClose={() => setOpen(false)} />
    ) : (
      <button className="link-btn easy-start" onClick={() => setOpen(true)}>Take it easy today</button>
    );
  }
  return (
    <div className="coach-banner" role="status">
      <span>{easyModeLine(m, date, formatDay(m.until, false))}</span>
      <button className="link-btn" onClick={() => actions.saveSettings({ easyMode: undefined })}>End now</button>
    </div>
  );
}

/** R10: 3+ sessions missed in the last week → pick up where you left off (the program: move it, don't skip it). */
export function BackOnTrackCard({ today }: { today: string }) {
  const { state, actions } = useData();
  const [hidden, setHidden] = useState(false);
  const [easy, setEasy] = useState(false);
  const [busy, setBusy] = useState(false);
  const missed = missedSessions(state.items, today);
  if (hidden || missed.length === 0 || easyModeOn(state.settings, today)) return null;
  const moves = shiftFromMissed(state.items, today);
  // One miss goes to the first day without another workout (today if it's free).
  const target = missed.length === 1 ? moves[0]?.patch.start ?? today : today;
  const when = target === today ? "today" : formatDay(target, false);
  const days = Math.round((Date.parse(today) - Date.parse(missed[0].start)) / 86_400_000);
  async function pickUp() {
    setBusy(true);
    try {
      const what = moves.length === 1 ? `moved ${missed[0].title} to ${when}` : `moved ${moves.length} sessions ${days} day${days === 1 ? "" : "s"} later so ${missed[0].title} is today`;
      await actions.changePlan({ updates: moves }, `Back on track: ${what}`, true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className={missed.length === 1 ? "card coach" : "card coach caution"}>
      <p className="eyebrow">Back on track</p>
      {/* Never miss twice: one open session is normal and gets a calm nudge the next morning, not a warning after three. */}
      <h3 className="coach-title">{missed.length === 1 ? `${missed[0].title} from ${days === 1 ? "yesterday" : formatDay(missed[0].start)} is still open` : `${missed.length} sessions missed this week`}</h3>
      <p className="coach-why">
        {missed.length === 1
          ? target === today
            ? "One missed day changes nothing. Do it today; the rest of the plan stays where it is."
            : `One missed day changes nothing. Today already has a workout, so it goes on ${when}, the next free day; the rest of the plan stays where it is.`
          : `Pick up where you left off: ${missed[0].title} moves to today and the rest of the plan shifts ${days} day${days === 1 ? "" : "s"}, spacing kept. Races and benchmark days stay put.`}
      </p>
      <div className="actions">
        <button disabled={busy} onClick={pickUp}>{busy ? "Moving…" : missed.length === 1 ? (target === today ? "Do it today" : `Do it ${when}`) : "Pick up from today"}</button>
        {missed.length === 1 && (
          <button className="link-btn" disabled={busy} onClick={() => actions.updateItem(missed[0].id, { status: "done", doneAt: `${missed[0].start}T18:00:00.000Z` })}>I did it, just didn't log it</button>
        )}
        <button className="link-btn" onClick={() => setEasy(true)}>Not feeling 100%</button>
        <button className="link-btn" onClick={() => setHidden(true)}>Hide</button>
      </div>
      {easy && <EasyModeSheet date={today} onClose={() => setEasy(false)} />}
    </article>
  );
}

const sign = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `\u2212${Math.abs(n)}` : "0");

/** R5: Sunday check-in with an adaptive calorie proposal: Accept / Keep / Ask Claude. */
export function CheckInCard({ today }: { today: string }) {
  const { state, actions } = useData();
  const [busy, setBusy] = useState(false);
  const [ifThen, setIfThen] = useState("");
  const ladderNow = useLadder(today);
  const due = checkinDue(state.logs, today);
  if (!due) return null;
  const weekOf: string = due;
  const c = weeklyCheckIn(state.logs, state.settings, today, weekOf);
  const unit = state.settings.weightUnit;
  const conv = (lb: number) => (unit === "kg" ? Math.round(lb * KG_PER_LB * 10) / 10 : lb);
  const w = (lb: number) => `${conv(lb)} ${unit}`;
  const sw = (lb: number) => `${sign(conv(lb))} ${unit}`;
  const tally = weekTally(state.items, state.logs, weekOf);
  const pf = painFreeDays(state.logs, addDays(weekOf, 6), 7);
  const summary = [
    pf.checked ? `${pf.free}/${pf.checked} pain-free days` : null,
    tally.planned ? `${tally.done}/${tally.planned} sessions` : null,
    c.weightChange != null ? `weight ${sw(c.weightChange)} (goal ${c.goalChange != null ? sw(c.goalChange) : "–"})` : "no weight trend",
    c.intakeAvg != null ? `${formatNum(c.intakeAvg)} kcal avg over ${c.intakeDays} days` : "no meals logged",
  ].filter(Boolean).join(", ");

  async function decide(decision: "accept" | "keep" | "claude") {
    setBusy(true);
    try {
      if (decision === "accept" && c.proposedKcal != null) {
        // Carbs (or fat) move by the same calories, so the macro goals still add up to the new calorie goal.
        const t = state.settings.targets ?? {};
        await actions.saveSettings({ targets: { ...t, ...rebalanceMacros(t, c.proposedKcal), kcal: c.proposedKcal } });
      }
      if (decision === "claude") {
        await actions.addRequest(`Weekly check-in (week of ${weekOf}): ${summary}. ${c.reason} Please look at my logs and set next week's calories and training.`);
      }
      // Answering the check-in is the weekly review: tick the plan's Review session for it too, so Today doesn't ask twice.
      const reviews = state.items.filter((i) => i.kind === "session" && i.area === "Review" && i.status !== "done" && i.start >= weekOf && i.start <= addDays(weekOf, 7));
      for (const r of reviews) await actions.updateItem(r.id, { status: "done", doneAt: new Date().toISOString() });
      await actions.addLog({
        date: today,
        kind: "checkin",
        title: `Check-in: ${decision === "accept" ? `calories → ${c.proposedKcal}` : decision === "claude" ? "asked Claude" : "kept targets"}`,
        checkin: { weekOf, proposedKcal: c.proposedKcal, previousKcal: c.currentKcal ?? undefined, decision, summary, ...(ifThen.trim() ? { ifThen: ifThen.trim() } : {}) },
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="card coach checkin">
      <p className="eyebrow">Weekly check-in · week of {formatDay(weekOf, false)}</p>
      <div className="checkin-stats">
        {tally.planned > 0 && <Stat label="Sessions" value={`${tally.done}/${tally.planned}`} note={weekOnPlan(tally) ? "on plan" : "a light week"} />}
        <Stat label="Weight trend" value={c.weightChange != null ? sw(c.weightChange) : "–"} note={c.goalChange != null ? `goal ${sw(c.goalChange)}` : c.weightNow != null ? w(c.weightNow) : undefined} />
        <Stat label="Avg intake" value={c.intakeAvg != null ? formatNum(c.intakeAvg) : "–"} note={`${c.intakeDays}/7 days logged`} />
        <Stat label="Target" value={c.currentKcal != null ? formatNum(c.currentKcal) : "–"} note={c.proposedKcal != null ? `→ ${formatNum(c.proposedKcal)}` : "no change"} />
        <Stat label="Pain-free days" value={pf.checked ? `${pf.free}/${pf.checked}` : "–"} note={pf.checked ? "days checked" : "no readiness checks"} />
      </div>
      {/* Foundation first: what the ladder says about next week. */}
      {ladderNow.screened && (
        <p className="coach-why">
          {ladderNow.nextRetest && ladderNow.nextRetest <= addDays(today, 7)
            ? `Retest ${ladderNow.areas.filter((a) => a.retestOn === ladderNow.nextRetest).map((a) => a.label.toLowerCase()).join(" and ")} ${formatDay(ladderNow.nextRetest, false)}. Pass and they move up to Build.`
            : ladderNow.areas.some((a) => a.stage === 2)
              ? `Still at Correct: ${ladderNow.areas.filter((a) => a.stage === 2).map((a) => a.label.toLowerCase()).join(" and ")}. Keep the drills in every warm-up.`
              : "Every area is past Correct."}
        </p>
      )}
      <p className="coach-why">{c.reason}</p>
      {/* An if-then plan for the week ahead: the busy day is decided now, not in the moment. */}
      <label className="field checkin-ifthen">
        <span>Your plan for a hard day next week (optional)</span>
        <input value={ifThen} onChange={(e) => setIfThen(e.target.value)} maxLength={140} placeholder="If work runs late, I'll do the short version at 6 pm" />
      </label>
      <div className="actions">
        {c.proposedKcal != null && <button disabled={busy} onClick={() => decide("accept")}>Use {formatNum(c.proposedKcal)} kcal</button>}
        <button disabled={busy} className={c.proposedKcal != null ? "link-btn" : undefined} onClick={() => decide("keep")}>Keep {c.proposedKcal != null ? "current" : "targets"}</button>
        <button disabled={busy} className="link-btn" onClick={() => decide("claude")}>Ask Claude</button>
      </div>
    </article>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="coach-stat">
      <span className="tile-label">{label}</span>
      <span className="coach-stat-num">{value}</span>
      {note && <span className="mono muted">{note}</span>}
    </div>
  );
}

/** R3 + R6: weekly load bars and the mileage ramp. */
export function LoadCard({ today }: { today: string }) {
  const { state } = useData();
  const c = loadCheck(state.logs, state.workouts, today);
  const ramp = mileageRamp(state.logs, today);
  const max = Math.max(1, ...c.history);
  return (
    <article className={c.warn || ramp.warn ? "card coach caution" : "card coach"}>
      <div className="card-head">
        <p className="eyebrow">Training load</p>
        <span className="mono muted">{c.week.toLocaleString("en-US")} last 7 days</span>
      </div>
      <div className="load-bars" role="img" aria-label={`Weekly load, last 5 weeks: ${c.history.join(", ")}`}>
        {c.history.map((v, i) => (
          <div key={i} className="load-col">
            <span className={i === 4 ? (c.warn ? "load-bar now warn" : "load-bar now") : "load-bar"} style={{ height: `${Math.max(4, (v / max) * 100)}%` }} />
            <span className="mono muted">{i === 4 ? "now" : `−${4 - i}w`}</span>
          </div>
        ))}
      </div>
      <p className="coach-why">Effort (0–10) × minutes per session. {c.line}{c.estimated ? ` ${c.estimated} session${c.estimated === 1 ? "" : "s"} this week without an effort rating use a typical one.` : ""}</p>
      {(ramp.thisWeek > 0 || ramp.lastWeek > 0) && (
        <p className={ramp.warn ? "coach-why warn-text" : "coach-why"}>
          Running: {showDistance(ramp.thisWeek, state.settings)} in the last 7 days vs {showDistance(ramp.lastWeek, state.settings)} the 7 before.
          {ramp.warn ? ` That's over the ~10% step (${showDistance(ramp.limit, state.settings)}). Make the next run short and easy.` : ""}
        </p>
      )}
    </article>
  );
}

/** R2: four Spartan benchmarks, tested every 4 weeks. */
export function BenchmarksCard({ today }: { today: string }) {
  const { state, actions } = useData();
  const unit = state.settings.weightUnit;
  const results = benchmarkResults(state.logs);
  const [open, setOpen] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const show = (id: string, v: number) => (BENCHMARKS.find((b) => b.id === id)?.unit === "kg" ? `${kgToLiftUnit(v, unit)} ${unit}/hand` : clockText(v));

  async function save(id: string) {
    const b = BENCHMARKS.find((x) => x.id === id)!;
    let value: number | null;
    if (b.unit === "kg") {
      const n = parseFloat(text);
      value = Number.isFinite(n) && n > 0 ? Math.round(liftToKg(n, unit) * 100) / 100 : null;
    } else value = parseClock(text);
    if (value == null) return setErr(b.unit === "kg" ? `Enter the weight per hand in ${unit}.` : "Enter a time like 1:45, or seconds.");
    setErr(null);
    await actions.addLog({ date: today, kind: "benchmark", benchmarkId: id, value, title: `${b.name}: ${show(id, value)}` });
    setOpen(null);
    setText("");
  }

  return (
    <article className="card coach">
      <p className="eyebrow">Spartan benchmarks · every 4 weeks</p>
      <ul className="bench-list">
        {results.map((r) => (
          <li key={r.benchmark.id}>
            <div className="bench-row">
              <div>
                <span className="bench-name">{r.benchmark.name}</span>
                <span className="mono muted">
                  {r.latest ? `${show(r.benchmark.id, r.latest.value!)} · ${formatDay(r.latest.date, false)}` : "not tested yet"}
                  {r.better != null ? ` · ${r.better > 0 ? "better" : r.better < 0 ? "worse" : "same"} by ${show(r.benchmark.id, Math.abs(r.better))}` : ""}
                </span>
              </div>
              <button className="link-btn" onClick={() => { setOpen(open === r.benchmark.id ? null : r.benchmark.id); setText(""); setErr(null); }}>{open === r.benchmark.id ? "Cancel" : "Log"}</button>
            </div>
            {open === r.benchmark.id && (
              <form className="bench-form" onSubmit={(e) => { e.preventDefault(); save(r.benchmark.id); }}>
                <p className="coach-why">{r.benchmark.how}</p>
                <input autoFocus inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder={r.benchmark.unit === "kg" ? `${unit} per hand` : "1:45"} aria-label={`${r.benchmark.name} result`} />
                <button type="submit">Save</button>
                {err && <p className="error">{err}</p>}
              </form>
            )}
          </li>
        ))}
      </ul>
    </article>
  );
}

/** R3: 0–10 effort picker (session RPE). */
export function EffortPicker({ value, onPick, label = "How hard was it?" }: { value: number | undefined; onPick: (v: number) => void; label?: string }) {
  return (
    <div className="coach-q effort" role="group" aria-label={label}>
      <span className="eyebrow">{label} 0–10</span>
      <div className="effort-row">
        {Array.from({ length: 11 }, (_, i) => (
          <button key={i} type="button" className={value === i ? "chip on" : "chip"} aria-pressed={value === i} onClick={() => onPick(i)}>{i}</button>
        ))}
      </div>
      <span className="mono muted effort-scale"><span>rest</span><span>moderate</span><span>max</span></span>
    </div>
  );
}

/** R8: is the scale's body-fat number believable? Same-scale jump check plus a tape (Navy) cross-check. */
export function BodyFatCheckCard({ today }: { today: string }) {
  const { state, actions } = useData();
  const s = state.settings;
  const cm = s.weightUnit === "kg";
  const c = bodyFatCheck(state.logs, s.heightIn);
  const [open, setOpen] = useState(false);
  const [height, setHeight] = useState(s.heightIn ? String(cm ? Math.round(s.heightIn * 2.54) : s.heightIn) : "");
  const [waist, setWaist] = useState("");
  const [neck, setNeck] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const toIn = (t: string) => {
    const n = parseFloat(t);
    return Number.isFinite(n) && n > 0 ? Math.round((cm ? n / 2.54 : n) * 10) / 10 : undefined;
  };

  async function save() {
    const h = toIn(height);
    const wa = toIn(waist);
    const ne = toIn(neck);
    if (!h || !wa || !ne) return setErr("Enter height, waist and neck.");
    if (wa <= ne) return setErr("Waist should be bigger than neck. Check the numbers.");
    setErr(null);
    if (h !== s.heightIn) await actions.saveSettings({ heightIn: h });
    const todays = state.logs.filter((l) => l.kind === "weigh-in" && l.date === today && l.weightLb).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    if (todays) await actions.updateLog(todays.id, { waistIn: wa, neckIn: ne });
    else await actions.addLog({ date: today, kind: "weigh-in", title: "Tape measure", waistIn: wa, neckIn: ne });
    setOpen(false);
    setWaist("");
    setNeck("");
  }

  const u = cm ? "cm" : "in";
  return (
    <article className={c?.warn ? "card coach caution" : "card coach"}>
      <p className="eyebrow">Body fat check</p>
      <p className="coach-why">{c ? c.line : "Log a weigh-in with body fat, or a tape measurement, to check your number."}</p>
      {c?.navy != null && <p className="mono muted">Tape estimate (US Navy): {c.navy}%</p>}
      {!open ? (
        <button className="link-btn" onClick={() => setOpen(true)}>Measure waist and neck</button>
      ) : (
        <form className="grid-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <label className="set"><span>Height ({u})</span><input inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} /></label>
          <label className="set"><span>Waist ({u})</span><input inputMode="decimal" value={waist} onChange={(e) => setWaist(e.target.value)} placeholder="at the navel" /></label>
          <label className="set"><span>Neck ({u})</span><input inputMode="decimal" value={neck} onChange={(e) => setNeck(e.target.value)} placeholder="below the Adam's apple" /></label>
          <p className="muted span">Relaxed, tape level, morning before eating. Same spot each time.</p>
          {err && <p className="error span">{err}</p>}
          <div className="actions span">
            <button type="submit">Save</button>
            <button type="button" className="link-btn" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
    </article>
  );
}

/** The if-then plan from the last check-in, shown quietly on Today through the week it was made for. */
export function IfThenLine({ today }: { today: string }) {
  const { state } = useData();
  const plan = latestIfThen(state.logs, today);
  if (!plan) return null;
  return <p className="if-then-line"><span className="tile-label">Your plan this week</span> {plan}</p>;
}
