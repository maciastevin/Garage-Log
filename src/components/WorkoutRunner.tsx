import { DialogKeys } from "./DialogKeys";
import { WhatsThis } from "./WhatsThis";
import { useEffect, useMemo, useRef, useState } from "react";
import { useData } from "../data/store";
import { exerciseRecords, liftResult, nextUp, nudgeWeightKg, previousSets, progressOf, sectionOf, withStepSets, type StepSet, type Workout, type WorkoutBlock, type WorkoutLift, type WorkoutSet, type WorkoutStepEntry } from "../engine/workout";
import { beep, unlockAudio } from "../lib/sound";
import { kgToLiftUnit, liftToKg } from "../lib/units";
import { HowLink } from "./HowLink";
import { CheckIcon, CloseIcon } from "./Icons";
import { GarminAttach } from "./GarminAttach";
import { EffortPicker } from "./Coach";
import { deloadRest, painDuringLift, setOneWentBadly } from "../engine/readiness";
import { liftPain, PAIN_SITES, PAIN_STOP } from "../engine/foundation";
import { stallFor } from "../engine/stalls";
import { platesPerSide, platesText } from "../engine/plates";
import { logError } from "../lib/errors";
import { blockCount, upNext, weekLine, weeksOnPlan, weekTally, whenLabel } from "../engine/habit";
import { weekStart } from "../engine/dates";
import { useLadder } from "./Foundation";
import { upperGates } from "../engine/foundation";
import { formatDay } from "../engine/dates";
import { AddExerciseSheet } from "./AddExercise";
import { canRemove, insertAfterLifts, liftIds, planWithLift, planWithQuickStep, preparedLift, quickStepBlock } from "../engine/addExercise";
import { adviceForDay } from "../engine/readiness";
import { exercisesForSession } from "../engine/session";
import type { Exercise } from "../engine/types";
import "./WorkoutRunner.css";
import { exerciseInfo, STYLE_CUE } from "../data/exerciseLibrary";

const SECTION_LABEL = { warmup: "Warm up", main: "Main", finish: "Finisher" } as const;
const TAG_LABEL: Record<WorkoutSet["tag"], string> = { warmup: "W", ramp: "R", work: "", find: "LOG", test: "MAX", extra: "+" };

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;

/**
 * Start workout (item 3): the whole session on one screen. Tick each set or step as you go; the rest
 * timer starts by itself. Everything saves as you go, so closing the app keeps the workout.
 */
export function WorkoutRunner({ initial, onClose }: { initial: Workout; onClose: () => void }) {
  const { state, actions } = useData();
  const unit = state.settings.weightUnit;
  // Workouts started before finisher sets existed get their set rows here.
  const [w, setW] = useState<Workout>(() => withStepSets(initial));
  // Kept on this device per workout, so Close → Resume picks the rest timer back up.
  const restKey = `garage-log:rest:${w.id}`;
  const [rest, setRestState] = useState<{ endAt: number; total: number; label: string; at?: { block: number; set: number } } | null>(() => {
    try {
      const r = JSON.parse(localStorage.getItem(restKey) ?? "null");
      return r && r.endAt > Date.now() - 3000 ? r : null;
    } catch {
      return null;
    }
  });
  const setRest = (r: typeof rest) => {
    setRestState(r);
    try {
      if (r) localStorage.setItem(restKey, JSON.stringify(r));
      else localStorage.removeItem(restKey);
    } catch {
      /* storage off: the timer still runs while open */
    }
  };
  const [now, setNow] = useState(Date.now());
  const [summary, setSummary] = useState<{ lift: string; outcome: string; bests: string[] }[] | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [needReps, setNeedReps] = useState<string | null>(null);
  /** Block index whose "Pain during this set" chips are open. */
  const [painAt, setPainAt] = useState<number | null>(null);
  const [effort, setEffort] = useState<number | undefined>(initial.effort);
  const [adding, setAdding] = useState(false);
  const addLadder = useLadder(initial.date);
  // D4: a failed save shows on screen and retries, instead of failing silently.
  const [unsaved, setUnsaved] = useState(false);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep the screen on during a workout where supported.
  useEffect(() => {
    let lock: { release(): Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request(t: "screen"): Promise<{ release(): Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => {
      clearInterval(t);
      lock?.release().catch(() => {});
    };
  }, []);

  // Save as you go (debounced).
  const update = (next: Workout) => {
    setW(next);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => persist(next), 600);
  };
  const latest = useRef(initial);
  latest.current = w;
  // Once finished (or discarded), a pending save or retry must not write the workout back as active.
  const closed = useRef(false);
  function persist(next: Workout) {
    if (closed.current) return;
    actions
      .saveWorkout(next)
      .then(() => setUnsaved(false))
      .catch((e) => {
        logError("workout save", e);
        setUnsaved(true);
        if (retryTimer.current) clearTimeout(retryTimer.current);
        retryTimer.current = setTimeout(() => persist(latest.current), 10_000);
      });
  }
  useEffect(() => () => {
    // Closing within the debounce flushes the last change instead of dropping it.
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
      persist(latest.current);
    }
    if (retryTimer.current) clearTimeout(retryTimer.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const restLeft = rest ? Math.ceil((rest.endAt - now) / 1000) : 0;
  useEffect(() => {
    if (rest && restLeft <= 0 && !fired.current) {
      fired.current = true;
      if (state.settings.restSound) beep();
      navigator.vibrate?.([200, 100, 200]);
    }
    // "Go" shows for 3 s, then the timer gets out of the way of Up next.
    if (rest && restLeft <= -3) setRest(null);
  }, [rest, restLeft, state.settings.restSound]);

  const prog = progressOf(w);
  const lifts = w.blocks.filter((b): b is WorkoutLift => b.type === "lift");
  // A routine with lifts where none would save a result: say so before finishing.
  const logsNothing = lifts.length > 0 && lifts.every((b) => liftResult(b) == null);
  const up = nextUp(w);
  const upKey = up ? `${up.block}:${up.set ?? "s"}` : "";
  const activeRef = useRef<HTMLDivElement | null>(null);
  // After each set or step, bring the next one into view.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [upKey]);
  const elapsed = Math.floor((now - Date.parse(w.startedAt)) / 1000);
  const records = useMemo(() => Object.fromEntries(w.blocks.filter((b): b is WorkoutLift => b.type === "lift").map((b) => [b.exerciseId, exerciseRecords(state.logs, b.exerciseId)])), [state.logs, w.blocks]);

  const setBlock = (i: number, b: WorkoutBlock) => update({ ...w, blocks: w.blocks.map((x, j) => (j === i ? b : x)) });

  function toggleSet(i: number, si: number) {
    const b = w.blocks[i] as WorkoutLift;
    const s = b.sets[si];
    const done = !s.done;
    const reps = done && s.reps == null ? s.targetReps : s.reps;
    // A max test has no target: ticking it without reps would save nothing, so ask for the number first.
    if (done && reps == null && s.tag === "test") {
      setNeedReps(`${i}:${si}`);
      return;
    }
    setNeedReps(null);
    const sets = b.sets.map((x, j) => (j === si ? { ...x, done, reps } : x));
    setBlock(i, { ...b, sets });
    if (done && (reps ?? 0) > 0) {
      if (state.settings.restSound) unlockAudio();
      const secs = s.tag === "warmup" || s.tag === "ramp" ? 90 : b.restMinutes[0] * 60;
      const nextSet = sets.find((x) => !x.done);
      fired.current = false;
      setRest({ endAt: Date.now() + secs * 1000, total: secs, at: { block: i, set: si }, label: nextSet ? `Next: ${b.name}${nextSet.targetReps ? ` × ${nextSet.targetReps}` : ""}` : `${b.name} done` });
    }
  }

  /** Finisher with sets: tick a set (amount defaults to the target), then rest like a lift. */
  function toggleStepSet(i: number, si: number) {
    const b = w.blocks[i] as WorkoutStepEntry;
    const s = b.sets![si];
    const done = !s.done;
    const sets = b.sets!.map((x, j) =>
      j === si
        ? { ...x, done, amount: done && x.amount == null ? x.target : x.amount }
        : // the next set starts at the weight you just used
          done && j === si + 1 && x.weightKg == null && s.weightKg != null ? { ...x, weightKg: s.weightKg } : x,
    );
    setBlock(i, { ...b, sets, done: sets.every((x) => x.done) });
    if (done && sets.some((x) => !x.done)) {
      if (state.settings.restSound) unlockAudio();
      const secs = b.restSec ?? 60;
      fired.current = false;
      setRest({ endAt: Date.now() + secs * 1000, total: secs, at: { block: i, set: si }, label: `Next: ${b.name}` });
    }
  }

  function editStepSet(i: number, si: number, patch: Partial<StepSet>) {
    const b = w.blocks[i] as WorkoutStepEntry;
    setBlock(i, { ...b, sets: b.sets!.map((x, j) => (j === si ? { ...x, ...patch } : x)) });
  }

  function editSet(i: number, si: number, patch: Partial<WorkoutSet>) {
    const b = w.blocks[i] as WorkoutLift;
    setBlock(i, { ...b, sets: b.sets.map((x, j) => (j === si ? { ...x, ...patch } : x)) });
  }

  function addSet(i: number) {
    const b = w.blocks[i] as WorkoutLift;
    const last = [...b.sets].reverse().find((s) => s.tag !== "warmup" && s.tag !== "ramp") ?? b.sets[b.sets.length - 1];
    setBlock(i, { ...b, sets: [...b.sets, { tag: "extra", targetReps: last?.reps ?? last?.targetReps, weightKg: last?.doneWeightKg ?? last?.weightKg, done: false }] });
  }

  // Add an exercise mid-workout: it goes in after the last lift. "Keep" also puts it in the session's plan.
  const planItem = state.items.find((i) => i.id === w.itemId && i.id !== "free");
  async function addLift(ex: Exercise, created: boolean, keep: boolean) {
    if (created) await actions.saveExercise(ex);
    update(insertAfterLifts(latest.current, preparedLift(latest.current, ex, addLadder, adviceForDay(state.logs, state.settings, w.date), unit)));
    if (keep && planItem) {
      const current = exercisesForSession(planItem.title, state.exercises, planItem.exercises).map((e) => e.id);
      await actions.changePlan({ updates: [{ id: planItem.id, patch: planWithLift(current, ex.id) }] }, `Added ${ex.name} to ${planItem.title}`, true);
    }
  }
  async function addQuick(name: string, sets: number, reps: number, keep: boolean) {
    const id = `q${Math.random().toString(36).slice(2, 8)}`;
    update(insertAfterLifts(latest.current, quickStepBlock(name, sets, reps, id)));
    if (keep && planItem) {
      await actions.changePlan({ updates: [{ id: planItem.id, patch: planWithQuickStep(planItem, name, sets, reps, id) }] }, `Added ${name.trim()} (${sets} × ${reps}) to ${planItem.title}`, true);
    }
  }
  const removeBlock = (i: number) => update({ ...w, blocks: w.blocks.filter((_, j) => j !== i) });

  async function finish() {
    setFinishing(true);
    try {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = null;
      if (retryTimer.current) clearTimeout(retryTimer.current);
      setSummary(await actions.finishWorkout(w));
      closed.current = true;
      setRest(null);
    } catch (e) {
      // Finish didn't complete: keep the sets saved (the retry path), so Finish can be tapped again safely.
      logError("finish workout", e);
      persist(latest.current);
    } finally {
      setFinishing(false);
    }
  }

  async function discard() {
    if (!confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    closed.current = true;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (retryTimer.current) clearTimeout(retryTimer.current);
    await actions.discardWorkout(w.id);
    onClose();
  }

  if (summary) {
    const mins = Math.max(1, Math.round(elapsed / 60));
    const bests = summary.filter((x) => x.bests.length > 0).length;
    // The finish moment closes the loop: what this session did for the week, and when the next one is.
    const tally = weekTally(state.items, state.logs, weekStart(w.date));
    const streak = weeksOnPlan(state.items, state.logs, w.date);
    const next = upNext(state.items, w.date);
    const block = blockCount(state.items, w.date);
    return (
      <div className="overlay" role="dialog" aria-modal="true" aria-label="Workout summary">
        <DialogKeys onClose={onClose} />
        <header className="overlay-head">
          <div>
            <p className="eyebrow">Workout done</p>
            <h2>{w.title}</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
        </header>
        <div className="overlay-body scroll">
          <section className="finish-hero" aria-label="Session summary">
            <span className="finish-tick" aria-hidden="true"><CheckIcon /></span>
            <dl className="finish-stats">
              <div><dt>Minutes</dt><dd>{mins}</dd></div>
              <div><dt>{prog.total === 1 ? "Step" : "Sets and steps"}</dt><dd>{prog.done}/{prog.total}</dd></div>
              {bests > 0 && <div><dt>New bests</dt><dd>{bests}</dd></div>}
            </dl>
            {tally.planned > 0 && <p className="finish-week">{weekLine(tally, streak)}</p>}
            {block && block.done > 0 && <p className="finish-block">Session {block.done} of {block.planned} in the {block.name}.</p>}
            {next && <p className="finish-next">Up next · {whenLabel(next.date, next.inDays)}: {next.title}</p>}
          </section>
          {summary.length === 0 && <p className="muted">{lifts.length ? "No lifts logged. Session marked done." : "Routine logged. Session marked done."}</p>}
          {summary.map((s) => (
            <article key={s.lift} className="card">
              <div className="row-between">
                <h3 className="lift-name">{s.lift}</h3>
                {s.bests.length > 0 && <span className="tag pr">New best</span>}
              </div>
              <p>{s.outcome}</p>
            </article>
          ))}
          <FinishLadder w={w} />
          <article className="card">
            <EffortPicker value={effort} onPick={(v) => { setEffort(v); actions.rateWorkout(w.id, v).catch((e) => logError("effort rating", e)); }} label="How hard was the whole session?" />
          </article>
          <GarminAttach workout={{ ...w, status: "finished" }} />
          <button className="primary big" onClick={onClose}>Done</button>
        </div>
      </div>
    );
  }

  // Something added by mistake comes out again while none of its sets is done.
  const withRemove = (b: WorkoutBlock, i: number, el: React.ReactNode) =>
    el && canRemove(b) ? (
      <div key={b.type === "lift" ? `${b.exerciseId}-${i}` : b.id} className="added-block">
        {el}
        <button className="link-btn danger-link" onClick={() => removeBlock(i)}>Remove {b.name}</button>
      </div>
    ) : el;

  const sections = (["warmup", "main", "finish"] as const).filter((sec) => w.blocks.some((b) => sectionOf(b) === sec));

  return (
    <div className="overlay workout" role="dialog" aria-modal="true" aria-label={`${w.title} workout`}>
        <DialogKeys onClose={onClose} />
      <header className="overlay-head wk-head">
        <div className="wk-head-main">
          <span className="wk-clock" aria-label={`Elapsed ${clock(elapsed)}`}>{clock(elapsed)}</span>
          <span className="wk-title">{w.title} · {prog.done}/{prog.total}</span>
          {unsaved && <span className="unsaved-chip" role="status">Not saved · retrying</span>}
        </div>
        <button className="wk-finish" disabled={finishing || prog.done === 0} onClick={() => (prog.done < prog.total || logsNothing ? setConfirmFinish(true) : finish())}>Finish</button>
        <button className="icon-btn" onClick={onClose} aria-label="Close (keeps your progress)"><CloseIcon /></button>
      </header>
      <div className="overlay-body scroll workout-body">
        <div className="wk-progress" aria-hidden="true"><span style={{ width: `${prog.total ? (prog.done / prog.total) * 100 : 0}%` }} /></div>
        {sections.map((sec) => (
          <section key={sec}>
            <div className="section-head">
              <h3 className="sub">{SECTION_LABEL[sec]}</h3>
              {w.blocks.some((b) => sectionOf(b) === sec && b.type === "step" && !b.done) && (
                <button
                  className="link-btn"
                  onClick={() => update({ ...w, blocks: w.blocks.map((b) => (sectionOf(b) === sec && b.type === "step" ? { ...b, done: true, ...(b.sets ? { sets: b.sets.map((x) => ({ ...x, done: true, amount: x.amount ?? x.target })) } : {}) } : b)) })}
                >
                  Mark all done
                </button>
              )}
            </div>
            {w.blocks.map((b, i) => withRemove(b, i, (() => {
              if (sectionOf(b) !== sec) return null;
              if (b.type === "step" && b.sets?.length)
                return (
                  <StepSetsCard
                    key={b.id}
                    step={b}
                    unit={unit}
                    activeSet={up?.block === i ? up.set : undefined}
                    innerRef={up?.block === i ? activeRef : undefined}
                    resting={rest && restLeft > 0 && rest.at?.block === i ? { set: rest.at.set!, left: restLeft } : null}
                    onToggle={(si) => toggleStepSet(i, si)}
                    onEdit={(si, patch) => editStepSet(i, si, patch)}
                  />
                );
              if (b.type === "step")
                return <StepRow key={b.id} step={b} active={up?.block === i} innerRef={up?.block === i ? activeRef : undefined} onToggle={() => setBlock(i, { ...b, done: !b.done })} onTimer={(secs) => { fired.current = false; setRest({ endAt: Date.now() + secs * 1000, total: secs, label: b.name }); }} />;
              const rec = records[b.exerciseId];
              const prev = previousSets(state.logs, b.exerciseId, w.date);
              const prevWork = prev.filter((p) => !("tag" in p) || (p as { tag?: string }).tag !== "warmup");
              let workIdx = 0;
              return (
                <article key={b.exerciseId} className="card lift-card">
                  <div className="row-between">
                    <div>
                      <p className="method">{b.method === "two-set" ? "2-Set Method" : "Bodyweight Method"} · {b.kind === "find" ? "find your weight" : b.kind === "test" ? "max test" : `rest ${b.restMinutes[0]}–${b.restMinutes[1]} min`}</p>
                      <h3 className="lift-name">{b.name}</h3>
                    </div>
                    <HowLink exerciseId={b.exerciseId} />
                  </div>
                  {/* How every set is done (library style: explosive / controlled / isolation / strict). */}
                  {(() => {
                    const lib = exerciseInfo(b.exerciseId);
                    return lib && b.kind !== "test" ? <p className="lift-style">{STYLE_CUE[lib.style]}</p> : null;
                  })()}
                  {w.blocks.find((x) => x.type === "lift" && x.method === b.method) === b && <WhatsThis term={b.method === "two-set" ? "twoSet" : "bodyweight"} />}
                  {b.kind === "test" && !b.light && (
                    // The testing rules (page review, Dec 18): a max test counts only rested and after the same warm-up.
                    <div className="td-conds test-conds" role="group" aria-label="Before this max test">
                      {[
                        { id: "rested", label: "Rested 48 h for this area (72 h for legs)" },
                        { id: "warmup", label: "Same warm-up as last test" },
                      ].map((c) => (
                        <label key={c.id} className="td-cond">
                          <input
                            type="checkbox"
                            checked={(b.conditions ?? []).includes(c.id)}
                            onChange={(e) => setBlock(i, { ...b, conditions: e.target.checked ? [...(b.conditions ?? []), c.id] : (b.conditions ?? []).filter((x) => x !== c.id) })}
                          />
                          <span>{c.label}</span>
                        </label>
                      ))}
                      <p className="muted">Without both, the result is kept but not counted.</p>
                    </div>
                  )}
                  {(rec?.heaviest || rec?.mostReps) && (
                    <p className="mono muted">
                      Best: {rec.heaviest ? `${kgToLiftUnit(rec.heaviest.weightKg, unit)} ${unit} × ${rec.heaviest.reps}` : `${rec.mostReps!.reps} reps`}
                    </p>
                  )}
                  {b.kind !== "work" && <p className="muted small-text">{b.instruction}</p>}
                  {b.light && <p className="lift-why">{b.light.why}</p>}
                  {!b.light && b.kind === "work" && (() => {
                    const ex = state.exercises.find((e) => e.id === b.exerciseId);
                    const st = ex ? stallFor(state.logs.filter((l) => l.date < w.date), ex) : null;
                    return st ? <p className="lift-why stall">{st.line}</p> : null;
                  })()}
                  {/* Design C: one square per set, so where you are in the lift reads at a glance. */}
                  <div className="set-squares" aria-hidden="true">
                    {(() => {
                      let n = 0;
                      return b.sets.map((s, si) => {
                        const lab = s.tag === "work" || s.tag === "extra" ? String(++n) : TAG_LABEL[s.tag];
                        const now = up?.block === i && up.set === si;
                        return <span key={si} className={s.done ? "sq done" : now ? "sq now" : "sq"}>{lab}</span>;
                      });
                    })()}
                  </div>
                  <div className={b.method === "two-set" ? "set-table weighted" : "set-table"} role="group" aria-label={`${b.name} sets`}>
                    <div className="set-row head" aria-hidden="true">
                      <span>Set</span>
                      <span>Previous</span>
                      {b.method === "two-set" && <span>{unit}</span>}
                      <span>Reps</span>
                      <span aria-hidden="true" />
                    </div>
                    {b.sets.map((s, si) => {
                      const isWork = s.tag === "work" || s.tag === "find" || s.tag === "test" || s.tag === "extra";
                      const label = s.tag === "work" || s.tag === "extra" ? String(++workIdx) : TAG_LABEL[s.tag];
                      const pv = isWork ? prevWork[workIdx - 1] : undefined;
                      const weight = s.doneWeightKg ?? s.weightKg;
                      const lastWork = b.method === "bodyweight" && s.tag === "work" && si === b.sets.map((x) => x.tag).lastIndexOf("work");
                      const isActive = up?.block === i && up.set === si;
                      const resting = rest && restLeft > 0 && rest.at?.block === i && rest.at.set === si;
                      if (isActive) {
                        return (
                          <div key={si} ref={activeRef} className="active-set" role="group" aria-label={`Set ${label}, current`}>
                            <div className="active-head">
                              <span className={`set-label t-${s.tag}`}>{label}</span>
                              <span className="mono muted">
                                {s.tag === "warmup" ? "Warm-up" : s.tag === "ramp" ? "Ramp up" : s.tag === "test" ? "Max set" : s.tag === "find" ? "Find your weight" : "Working set"}
                                {s.targetReps != null ? ` · target ${s.targetReps}` : ""}
                                {pv ? ` · last ${pv.weightKg ? `${kgToLiftUnit(pv.weightKg, unit)}×` : ""}${pv.reps}` : ""}
                              </span>
                            </div>
                            <div className="steppers">
                              {b.method === "two-set" && (
                                <Stepper
                                  label={unit}
                                  value={weight != null ? kgToLiftUnit(weight, unit) : undefined}
                                  placeholder={s.tag === "ramp" ? "light" : "–"}
                                  onMinus={() => editSet(i, si, { doneWeightKg: nudgeWeightKg(weight, unit, -1) || undefined })}
                                  onPlus={() => editSet(i, si, { doneWeightKg: nudgeWeightKg(weight, unit, 1) })}
                                  onType={(v) => editSet(i, si, { doneWeightKg: v != null && v > 0 ? Math.round(liftToKg(v, unit) * 100) / 100 : undefined })}
                                  decimal
                                />
                              )}
                              <Stepper
                                label="reps"
                                value={s.reps ?? s.targetReps}
                                placeholder={s.tag === "test" ? "max" : "–"}
                                onMinus={() => editSet(i, si, { reps: Math.max(0, (s.reps ?? s.targetReps ?? 0) - 1) })}
                                onPlus={() => editSet(i, si, { reps: (s.reps ?? s.targetReps ?? 0) + 1 })}
                                onType={(v) => editSet(i, si, { reps: v != null ? Math.round(v) : undefined })}
                              />
                            </div>
                            {b.method === "two-set" && weight != null && <PlateLine exerciseId={b.exerciseId} weight={kgToLiftUnit(weight, unit)} unit={unit} />}
                            <button className="primary big done-set" onClick={() => toggleSet(i, si)}>
                              <CheckIcon /> Done set
                            </button>
                            {needReps === `${i}:${si}` && <p className="need-reps" role="alert">Type your reps first: a max test needs the number you got.</p>}
                          </div>
                        );
                      }
                      return (
                        <div key={si} className="set-row-wrap">
                        <div className={s.done ? "set-row done" : "set-row"} role="group" aria-label={`Set ${label}`}>
                          <span className={`set-label t-${s.tag}`}>{label}</span>
                          <span className="mono muted">{pv ? `${pv.weightKg ? `${kgToLiftUnit(pv.weightKg, unit)}×` : ""}${pv.reps}` : "–"}</span>
                          {b.method === "two-set" && (
                            <input
                              aria-label={`Set ${label} weight (${unit})`}
                              inputMode="decimal"
                              value={weight != null ? String(kgToLiftUnit(weight, unit)) : ""}
                              placeholder={s.tag === "ramp" ? "light" : ""}
                              onChange={(e) => {
                                const v = parseFloat(e.target.value);
                                editSet(i, si, { doneWeightKg: Number.isFinite(v) && v > 0 ? Math.round(liftToKg(v, unit) * 100) / 100 : undefined });
                              }}
                            />
                          )}
                          <input
                            aria-label={`Set ${label} reps`}
                            inputMode="numeric"
                            value={s.reps != null ? String(s.reps) : ""}
                            placeholder={s.targetReps != null ? String(s.targetReps) : s.tag === "test" ? "max" : ""}
                            onChange={(e) => editSet(i, si, { reps: parseInt(e.target.value.replace(/\D/g, ""), 10) || undefined })}
                          />
                          <button className={s.done ? "check on" : "check"} aria-pressed={s.done} aria-label={`Set ${label} done`} onClick={() => toggleSet(i, si)}>
                            <CheckIcon />
                          </button>
                          {((lastWork && b.method === "bodyweight") || (s.done && (lastWork || (b.method === "two-set" && (s.tag === "work" || s.tag === "extra"))))) && (
                            <div className="rir-chips" role="group" aria-label={`Set ${label}: reps left in the tank`}>
                              <span className="mono muted">{lastWork && b.method === "bodyweight" && s.rir == null ? "Left in tank (2+ adds a rep)" : "Left in tank"}</span>
                              {[0, 1, 2, 3].map((n) => (
                                <button key={n} className={s.rir === n || (n === 3 && (s.rir ?? 0) > 3) ? "chip on" : "chip"} aria-pressed={s.rir === n} onClick={() => editSet(i, si, { rir: n })}>
                                  {n === 3 ? "3+" : n}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        {needReps === `${i}:${si}` && <p className="need-reps" role="alert">Type your reps first: a max test needs the number you got.</p>}
                        {resting && (
                          <div className="rest-inline" role="status">
                            <span>Rest</span>
                            <span className="mono">{clock(restLeft)}</span>
                          </div>
                        )}
                        </div>
                      );
                    })}
                  </div>
                  {setOneWentBadly(b, !!state.exercises.find((e) => e.id === b.exerciseId)?.isPullup, state.exercises.find((e) => e.id === b.exerciseId)?.targets) && (
                    <div className="deload-prompt" role="status">
                      <p>Set 1 went badly. Deload the rest of this lift (about {unit === "lb" ? "17 lb" : "7.5 kg"} lighter, stop about 5 reps short), then give it 3 days.</p>
                      <button onClick={() => setBlock(i, deloadRest(b, !!state.exercises.find((e) => e.id === b.exerciseId)?.isPullup, state.exercises.find((e) => e.id === b.exerciseId)?.targets))}>Deload the rest</button>
                    </div>
                  )}
                  <div className="lift-foot">
                    {b.kind !== "test" && <button className="link-btn" onClick={() => addSet(i)}>+ Add set</button>}
                    {b.kind !== "test" && b.pain == null && b.sets.some((x) => x.done) && painAt !== i && (
                      <button className="link-btn pain-btn" onClick={() => setPainAt(i)}>Pain during this set?</button>
                    )}
                  </div>
                  {painAt === i && (
                    <div className="coach-q pain-q" role="group" aria-label="How much pain, 0 to 10">
                      <span className="eyebrow">How much pain, 0–10?</span>
                      <div className="chips-row">
                        {[1, 2, 3, 4, 5, 6, 8].map((v) => (
                          <button key={v} className="chip" onClick={() => {
                            // Up to 3/10: carry on lighter (2-Set: 10 kg off). Above 3: stop the lift; its area drops back to Correct.
                            const lighter = v <= PAIN_STOP && b.method === "two-set" && !b.light ? painDuringLift(b) : b;
                            setBlock(i, liftPain(lighter, v));
                            setPainAt(null);
                          }}>{v === 8 ? "7+" : v}</button>
                        ))}
                      </div>
                      <button className="link-btn" onClick={() => setPainAt(null)}>Cancel</button>
                    </div>
                  )}
                  {b.pain != null && <p className={b.pain > PAIN_STOP ? "callout danger" : "callout caution"}>Pain {b.pain}/10 noted{b.pain > PAIN_STOP ? ": stop this lift and move on." : ". Stop if it goes above 3/10."}</p>}
                </article>
              );
            })()))}
            {(sec === "main" || (sec === sections[sections.length - 1] && !sections.includes("main"))) && (
              <button className="add-exercise-btn" onClick={() => setAdding(true)}>+ Add exercise</button>
            )}
          </section>
        ))}
        {sections.length === 0 && <button className="add-exercise-btn" onClick={() => setAdding(true)}>+ Add exercise</button>}
        {adding && (
          <AddExerciseSheet
            context={`${w.title} · during the workout`}
            exclude={liftIds(w)}
            keepLabel={planItem ? `Also add it to ${planItem.title} in my plan` : undefined}
            onLift={addLift}
            onQuick={addQuick}
            onClose={() => setAdding(false)}
          />
        )}
        <textarea className="note" rows={2} aria-label="Note for this workout (optional)" placeholder="Note for this workout (optional)" value={w.note ?? ""} onChange={(e) => update({ ...w, note: e.target.value })} />
        {/* One Finish at a time: the header button is always there; this big one appears once everything is ticked. */}
        {prog.total > 0 && prog.done === prog.total && (
          <button className="primary big" disabled={finishing} onClick={() => (logsNothing ? setConfirmFinish(true) : finish())}>
            {finishing ? "Saving…" : "Finish workout"}
          </button>
        )}
        {confirmDiscard ? (
          <div className="confirm-inline" role="alertdialog" aria-label="Discard workout?">
            <p>Discard this workout? Nothing from it is saved.</p>
            <div className="actions">
              <button className="danger" onClick={discard}>Discard</button>
              <button onClick={() => setConfirmDiscard(false)}>Keep</button>
            </div>
          </div>
        ) : (
          <button className="link-btn danger-link" onClick={discard}>Discard workout</button>
        )}
      </div>

      {confirmFinish && (prog.done < prog.total || logsNothing) && (
        <div className="confirm-sheet" role="alertdialog" aria-label="Finish workout?">
          <p>{logsNothing ? "No lifts will be logged: no set has reps yet. Finish anyway, or keep it open and tick a set." : finishWarning(w, prog.total - prog.done)}</p>
          <div className="actions">
            <button className="primary" disabled={finishing} onClick={finish}>{finishing ? "Saving…" : "Finish anyway"}</button>
            <button onClick={() => setConfirmFinish(false)}>Keep going</button>
          </div>
        </div>
      )}
      {!confirmFinish && !rest && up && (() => {
        const b = w.blocks[up.block];
        const s = b.type === "lift" && up.set != null ? b.sets[up.set] : undefined;
        const wt = s ? s.doneWeightKg ?? s.weightKg : undefined;
        const what = b.type === "step"
          ? b.sets?.length && up.set != null
            ? `${b.name} · set ${up.set + 1} of ${b.sets.length}`
            : `${b.name}${b.target ? ` · ${b.target}` : ""}`
          : `${b.name}${wt != null ? ` · ${kgToLiftUnit(wt, unit)} ${unit}` : ""}${s?.reps ?? s?.targetReps ? ` × ${s?.reps ?? s?.targetReps}` : ""}`;
        return (
          // One Done per set: the bar only says what's next and jumps to it (the set's own card has Done set).
          <button type="button" className="up-next-bar" onClick={() => activeRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })}>
            <span className="up-next-text">
              <span className="eyebrow">Up next</span>
              <span className="up-next-what">{what}</span>
            </span>
            <span className="chev" aria-hidden="true">›</span>
          </button>
        );
      })()}
      {rest && (
        <div className={restLeft <= 0 ? "rest-bar ready" : "rest-bar"} role="status">
          <div className="rest-bar-fill" style={{ width: `${Math.min(100, ((rest.total - Math.max(0, restLeft)) / rest.total) * 100)}%` }} />
          <span className="rest-bar-clock">{restLeft > 0 ? clock(restLeft) : "Go"}</span>
          <span className="rest-bar-label">{rest.label}</span>
          <button onClick={() => setRest({ ...rest, endAt: Math.max(Date.now(), rest.endAt - 30_000), total: Math.max(30, rest.total - 30) })} aria-label="30 seconds less">−30 s</button>
          <button onClick={() => setRest({ ...rest, endAt: rest.endAt + 30_000, total: rest.total + 30 })} aria-label="30 seconds more">+30 s</button>
          <button onClick={() => setRest(null)} aria-label="Hide rest timer"><CloseIcon /></button>
        </div>
      )}
    </div>
  );
}

/** P2: plates per side for the set's weight. Bar on/off is remembered per exercise on this phone. */
function PlateLine({ exerciseId, weight, unit }: { exerciseId: string; weight: number; unit: "lb" | "kg" }) {
  const key = `garage-log:bar:${exerciseId}`;
  const [bar, setBar] = useState<boolean>(() => {
    try {
      return localStorage.getItem(key) === "1";
    } catch {
      return false;
    }
  });
  const barWeight = unit === "lb" ? 45 : 20;
  const r = platesPerSide(weight, unit, bar ? barWeight : 0);
  if (!r) return null;
  const toggle = () => {
    const next = !bar;
    setBar(next);
    try {
      localStorage.setItem(key, next ? "1" : "0");
    } catch {
      /* private mode: just this session */
    }
  };
  return (
    <div className="plate-line">
      <span className="mono muted">Per side</span>
      <span className="plate-list">{r.plates.length ? platesText(r.plates) : "bar only"}{r.left ? ` · ${r.left} ${unit} short of the total (no smaller plate)` : ""}</span>
      <button className="link-btn" onClick={toggle} aria-pressed={bar}>{bar ? `with ${barWeight} ${unit} bar` : "no bar"}</button>
    </div>
  );
}

/**
 * A finisher with sets (calf raises 3 × 15, farmer carry 4 × 40 m): the same big −/+ controls as a lift for the
 * current set — weight (optional) and reps or metres — then Done set and a rest. Kept in the workout only.
 */
function StepSetsCard({ step, unit, activeSet, innerRef, resting, onToggle, onEdit }: {
  step: WorkoutStepEntry;
  unit: "lb" | "kg";
  activeSet?: number;
  innerRef?: React.Ref<HTMLDivElement>;
  resting: { set: number; left: number } | null;
  onToggle: (si: number) => void;
  onEdit: (si: number, patch: Partial<StepSet>) => void;
}) {
  const sets = step.sets!;
  const what = step.unit === "m" ? "m" : "reps";
  return (
    <article className="card lift-card step-sets">
      <p className="method">{step.section === "finish" ? "Finisher" : "Added"} · not part of your progression</p>
      <h3 className="lift-name">{step.name}</h3>
      <p className="mono muted">{step.target}</p>
      <div className="set-squares" aria-hidden="true">
        {sets.map((x, si) => <span key={si} className={x.done ? "sq done" : activeSet === si ? "sq now" : "sq"}>{si + 1}</span>)}
      </div>
      <div className="set-table weighted" role="group" aria-label={`${step.name} sets`}>
        {sets.map((x, si) => {
          if (activeSet === si) {
            return (
              <div key={si} ref={innerRef} className="active-set" role="group" aria-label={`Set ${si + 1}, current`}>
                <div className="active-head">
                  <span className="set-label t-work">{si + 1}</span>
                  <span className="mono muted">Set {si + 1} of {sets.length}{x.target != null ? ` · target ${x.target}${step.unit === "m" ? " m" : ""}` : ""}</span>
                </div>
                <div className="steppers">
                  <Stepper
                    label={unit}
                    value={x.weightKg != null ? kgToLiftUnit(x.weightKg, unit) : undefined}
                    placeholder="–"
                    onMinus={() => onEdit(si, { weightKg: nudgeWeightKg(x.weightKg, unit, -1) || undefined })}
                    onPlus={() => onEdit(si, { weightKg: nudgeWeightKg(x.weightKg, unit, 1) })}
                    onType={(v) => onEdit(si, { weightKg: v != null && v > 0 ? Math.round(liftToKg(v, unit) * 100) / 100 : undefined })}
                    decimal
                  />
                  <Stepper
                    label={what}
                    value={x.amount ?? x.target}
                    placeholder="–"
                    onMinus={() => onEdit(si, { amount: Math.max(0, (x.amount ?? x.target ?? 0) - (step.unit === "m" ? 5 : 1)) })}
                    onPlus={() => onEdit(si, { amount: (x.amount ?? x.target ?? 0) + (step.unit === "m" ? 5 : 1) })}
                    onType={(v) => onEdit(si, { amount: v != null ? Math.round(v) : undefined })}
                  />
                </div>
                <button className="primary big done-set" onClick={() => onToggle(si)}>
                  <CheckIcon /> Done set
                </button>
              </div>
            );
          }
          // Later sets carry the weight you used, so you only change it when it changes.
          const wt = x.weightKg ?? (x.done ? undefined : [...sets.slice(0, si)].reverse().find((p) => p.weightKg != null)?.weightKg);
          return (
            <div key={si} className="set-row-wrap">
              <div className={x.done ? "set-row done step-set-row" : "set-row step-set-row"} role="group" aria-label={`Set ${si + 1}`}>
                <span className="set-label t-work">{si + 1}</span>
                <span className="mono">{wt != null ? `${kgToLiftUnit(wt, unit)} ${unit}` : "–"}</span>
                <span className="mono">{x.amount ?? x.target ?? "–"}{step.unit === "m" ? " m" : ""}</span>
                <button className={x.done ? "check on" : "check"} aria-pressed={x.done} aria-label={`${step.name} set ${si + 1} done`} onClick={() => onToggle(si)}>
                  <CheckIcon />
                </button>
              </div>
              {resting?.set === si && (
                <div className="rest-inline" role="status">
                  <span>Rest</span>
                  <span className="mono">{clock(resting.left)}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </article>
  );
}

function StepRow({ step, active, innerRef, onToggle, onTimer }: { step: Extract<WorkoutBlock, { type: "step" }>; active?: boolean; innerRef?: React.Ref<HTMLDivElement>; onToggle: () => void; onTimer: (secs: number) => void }) {
  return (
    <div ref={innerRef} className={`step-row${step.done ? " done" : ""}${active ? " active" : ""}`}>
      <button className={step.done ? "check on" : "check"} aria-pressed={step.done} aria-label={step.done ? `Undo ${step.name}` : `Done: ${step.name}`} onClick={onToggle}>
        <CheckIcon />
      </button>
      <span className="step-name">
        {step.name}
        {step.target && <span className="mono muted"> · {step.target}</span>}
      </span>
      {step.seconds ? <button className="timer-btn" onClick={() => onTimer(step.seconds!)}>{clock(step.seconds)}</button> : null}
      {step.libraryId && <HowLink exerciseId={step.libraryId} />}
    </div>
  );
}

/** Big −/+ control with a typeable middle value (Bevel-style weight and reps pills). */
function Stepper({ label, value, placeholder, onMinus, onPlus, onType, decimal }: {
  label: string;
  value: number | undefined;
  placeholder: string;
  onMinus: () => void;
  onPlus: () => void;
  onType: (v: number | undefined) => void;
  decimal?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="stepper">
      <button className="step-btn" onClick={onMinus} aria-label={`Less ${label}`}>−</button>
      <label className="step-value">
        <input
          inputMode={decimal ? "decimal" : "numeric"}
          value={draft ?? (value != null ? String(value) : "")}
          placeholder={placeholder}
          aria-label={label}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            if (draft != null) {
              const v = parseFloat(draft);
              onType(Number.isFinite(v) ? v : undefined);
            }
            setDraft(null);
          }}
        />
        <span className="mono muted">{label}</span>
      </label>
      <button className="step-btn" onClick={onPlus} aria-label={`More ${label}`}>+</button>
    </div>
  );
}

/** What finishing early leaves behind: lift sets count as missed, warm-up and finish steps don't. */
function finishWarning(w: { blocks: WorkoutBlock[] }, open: number): string {
  const sets = w.blocks.reduce((t, b) => (b.type === "lift" ? t + b.sets.filter((s) => !s.done).length : t), 0);
  const steps = Math.max(0, open - sets);
  const parts = [sets ? `${sets} ${sets === 1 ? "set" : "sets"} not ticked (they count as missed)` : "", steps ? `${steps} warm-up or finish ${steps === 1 ? "step" : "steps"} not ticked` : ""].filter(Boolean);
  return `${parts.join(" and ")}.`.replace(/^./, (c) => c.toUpperCase());
}

/** G1: any pain now, and what the ladder says after this session. */
function FinishLadder({ w }: { w: Workout }) {
  const { state, actions } = useData();
  const l = useLadder(w.date);
  const [after, setAfter] = useState<Workout["afterPain"]>(w.afterPain);
  const [site, setSite] = useState<string | undefined>(w.afterPainSite);
  const [score, setScore] = useState<number | undefined>(w.afterPainScore);
  const g = upperGates(state.exercises);
  const lines: string[] = [];
  if (l.screened) {
    for (const a of l.areas) {
      if (a.stage === 2) lines.push(`${a.label}: at Correct${a.retestOn ? `, retest ${formatDay(a.retestOn, false)}` : ""}.`);
    }
    const upper = l.areas.find((a) => a.area === "upper")!;
    if (upper.stage === 3 && g.pullups != null) lines.push(`Upper body: ${g.pullups} of 15 pull-ups toward the weighted method.`);
  }
  const save = (v: NonNullable<Workout["afterPain"]>, s?: string, n?: number) => {
    setAfter(v);
    setSite(s);
    setScore(n);
    actions.painAfterWorkout(w.id, v, s, n).catch((e) => logError("pain after workout", e));
  };
  const pick = (v: NonNullable<Workout["afterPain"]>) => (v === "none" ? save(v) : save(v, site, score));
  const siteLabel = PAIN_SITES.find((p) => p.id === site)?.label.toLowerCase();
  const carries = after !== "none" && site && score != null && score > PAIN_STOP;
  return (
    <article className="card">
      <div className="coach-q" role="group" aria-label="Any pain now?">
        <span className="eyebrow">Any pain now?</span>
        <div className="coach-chips">
          {([["none", "No pain"], ["niggle", "Niggle"], ["pain", "Pain"]] as const).map(([v, t]) => (
            <button key={v} className={after === v ? "chip on" : "chip"} aria-pressed={after === v} onClick={() => pick(v)}>{t}</button>
          ))}
        </div>
      </div>
      {(after === "niggle" || after === "pain") && (
        <>
          <div className="coach-q" role="group" aria-label="Where?">
            <span className="eyebrow">Where?</span>
            <div className="coach-chips">
              {PAIN_SITES.map((p) => (
                <button key={p.id} className={site === p.id ? "chip on" : "chip"} aria-pressed={site === p.id} onClick={() => save(after, p.id, score)}>{p.label}</button>
              ))}
            </div>
          </div>
          <div className="coach-q" role="group" aria-label="How bad, 0 to 10?">
            <span className="eyebrow">How bad, 0–10?</span>
            <div className="coach-chips pain-scale">
              {Array.from({ length: 11 }, (_, n) => (
                <button key={n} className={score === n ? "chip on" : "chip"} aria-pressed={score === n} aria-label={`${n} out of 10`} onClick={() => save(after, site, n)}>{n}</button>
              ))}
            </div>
          </div>
          {carries && <p className="callout caution">Pain {score}/10 at {siteLabel}: the next session that loads it opens lighter, and tomorrow's readiness shows it.</p>}
          {after === "pain" && <p className="muted">Sharp pain, or pain that lasts past 2 weeks, is one for a physical therapist.</p>}
        </>
      )}
      {lines.length > 0 && (
        <>
          <p className="eyebrow">Your ladder</p>
          {lines.map((x) => <p key={x} className="muted">{x}</p>)}
        </>
      )}
    </article>
  );
}
