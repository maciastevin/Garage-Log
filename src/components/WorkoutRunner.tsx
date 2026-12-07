import { DialogKeys } from "./DialogKeys";
import { WhatsThis } from "./WhatsThis";
import { useEffect, useMemo, useRef, useState } from "react";
import { useData } from "../data/store";
import { exerciseRecords, liftResult, nextUp, nudgeWeightKg, previousSets, progressOf, sectionOf, type Workout, type WorkoutBlock, type WorkoutLift, type WorkoutSet } from "../engine/workout";
import { beep, unlockAudio } from "../lib/sound";
import { kgToLiftUnit, liftToKg } from "../lib/units";
import { HowLink } from "./HowLink";
import { CheckIcon, CloseIcon } from "./Icons";
import { GarminAttach } from "./GarminAttach";
import { EffortPicker } from "./Coach";
import { deloadRest, painDuringLift, setOneWentBadly } from "../engine/readiness";
import { stallFor } from "../engine/stalls";
import { platesPerSide, platesText } from "../engine/plates";
import { logError } from "../lib/errors";
import { blockCount, upNext, weekLine, weeksOnPlan, weekTally, whenLabel } from "../engine/habit";
import { weekStart } from "../engine/dates";
import "./WorkoutRunner.css";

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
  const [w, setW] = useState<Workout>(initial);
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
  const [effort, setEffort] = useState<number | undefined>(initial.effort);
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

  function editSet(i: number, si: number, patch: Partial<WorkoutSet>) {
    const b = w.blocks[i] as WorkoutLift;
    setBlock(i, { ...b, sets: b.sets.map((x, j) => (j === si ? { ...x, ...patch } : x)) });
  }

  function addSet(i: number) {
    const b = w.blocks[i] as WorkoutLift;
    const last = [...b.sets].reverse().find((s) => s.tag !== "warmup" && s.tag !== "ramp") ?? b.sets[b.sets.length - 1];
    setBlock(i, { ...b, sets: [...b.sets, { tag: "extra", targetReps: last?.reps ?? last?.targetReps, weightKg: last?.doneWeightKg ?? last?.weightKg, done: false }] });
  }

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
          <article className="card">
            <EffortPicker value={effort} onPick={(v) => { setEffort(v); actions.rateWorkout(w.id, v).catch((e) => logError("effort rating", e)); }} label="How hard was the whole session?" />
          </article>
          <GarminAttach workout={{ ...w, status: "finished" }} />
          <button className="primary big" onClick={onClose}>Done</button>
        </div>
      </div>
    );
  }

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
                  onClick={() => update({ ...w, blocks: w.blocks.map((b) => (sectionOf(b) === sec && b.type === "step" ? { ...b, done: true } : b)) })}
                >
                  Mark all done
                </button>
              )}
            </div>
            {w.blocks.map((b, i) => {
              if (sectionOf(b) !== sec) return null;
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
                  {w.blocks.find((x) => x.type === "lift" && x.method === b.method) === b && <WhatsThis term={b.method === "two-set" ? "twoSet" : "bodyweight"} />}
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
                  {setOneWentBadly(b, !!state.exercises.find((e) => e.id === b.exerciseId)?.isPullup) && (
                    <div className="deload-prompt" role="status">
                      <p>Set 1 went badly. Deload the rest of this lift (about {unit === "lb" ? "17 lb" : "7.5 kg"} lighter, stop about 5 reps short), then give it 3 days.</p>
                      <button onClick={() => setBlock(i, deloadRest(b, !!state.exercises.find((e) => e.id === b.exerciseId)?.isPullup))}>Deload the rest</button>
                    </div>
                  )}
                  <div className="lift-foot">
                    {b.kind !== "test" && <button className="link-btn" onClick={() => addSet(i)}>+ Add set</button>}
                    {b.method === "two-set" && b.kind === "work" && !b.light && b.sets.some((x) => x.done) && b.sets.some((x) => !x.done && (x.tag === "work" || x.tag === "extra")) && (
                      <button className="link-btn pain-btn" onClick={() => setBlock(i, painDuringLift(b))}>Pain? Go lighter</button>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        ))}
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
          ? `${b.name}${b.target ? ` · ${b.target}` : ""}`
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
