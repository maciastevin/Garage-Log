import { screenSessionsDue } from "../engine/block";
import { useMemo, useState } from "react";
import { useData } from "../data/store";
import { DialogKeys } from "./DialogKeys";
import { CloseIcon } from "./Icons";
import { Confirm } from "./Confirm";
import { formatDay } from "../engine/dates";
import { bodyFatGoal } from "../engine/goals";
import {
  AREAS, AREA_LABEL, currentScreen, fullPainMap, trainingPain, screenItems, PAIN_OK, PAIN_SITES, SCORE_TEXT, STAGE_LABEL, feetFlagged, ladder, retestItems, retestScope,
  screenTotals, type AreaResult, type Ladder, type ScreenData, type ScreenItem, type ScreenScore,
} from "../engine/foundation";
import "./Foundation.css";

/** The ladder for today from the store (screen logs, exercises, latest feet check). */
export function useLadder(today: string): Ladder {
  const { state } = useData();
  return useMemo(() => {
    const since = currentScreen(state.logs, today).lastOn;
    return ladder(state.logs, today, {
      exercises: state.exercises,
      feetFlag: feetFlagged(state.logs, today),
      trainingPain: since ? trainingPain(state.workouts, state.exercises, since, today) : undefined,
    });
  }, [state.logs, state.exercises, state.workouts, today]);
}

const GOALS = [
  { title: "Pain free", detail: `Train only where pain stays at ${PAIN_OK}/10 or less` },
  { title: "Healthy", detail: "Sleep, heart, joints, a body you can keep" },
  { title: "Aesthetic", detail: "Lean and balanced" },
  { title: "Strong and fast", detail: "Every quality keeps rising" },
];

/** A1: why the screen comes first, the goals in order, and the way in. */
export function StartTrue({ onStart, onClose }: { onStart: () => void; onClose: () => void }) {
  const { state } = useData();
  const bf = bodyFatGoal(state.goals, state.settings.targets)?.pct;
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="st-h">
      <DialogKeys onClose={onClose} />
      <header className="overlay-head">
        <div>
          <p className="eyebrow">Get started</p>
          <h2 id="st-h">Start true</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="overlay-body scroll fd">
        <p className="fd-lead">Before any plan, we check your foundation. What we find decides where you start, so nothing heavy lands on a weak spot.</p>
        <p className="eyebrow">Your goals, in this order</p>
        <ol className="fd-list">
          {GOALS.map((g, i) => (
            <li key={g.title}>
              <span className="fd-num">{i + 1}</span>
              <div>
                <p className="fd-title">{g.title}</p>
                <p className="muted">{g.title === "Aesthetic" && bf ? `Lean and balanced · goal ${bf}% body fat` : g.detail}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="muted">When they conflict, the earlier one wins.</p>
        <p className="eyebrow">How we start</p>
        <ol className="fd-list">
          <li><span className="fd-num">1</span><div><p className="fd-title">Foundation screen</p><p className="muted">Pain map, 8 mobility checks, 5 movements · 30 min</p></div></li>
          <li><span className="fd-num">2</span><div><p className="fd-title">Baseline tests</p><p className="muted">One test per quality, over 3 days</p></div></li>
          <li><span className="fd-num">3</span><div><p className="fd-title">Your first block</p><p className="muted">Built from what the screen finds</p></div></li>
        </ol>
        <button className="primary go" onClick={onStart}>Start the foundation screen</button>
        <button className="link-btn" onClick={onClose}>Not now</button>
        <p className="muted">Until the screen is saved, workouts run as planned, without the ladder's lighter days and drills, and test days wait for it.</p>
      </div>
    </div>
  );
}

const PAIN_STEPS = [0, 1, 2, 3, 4, 5, 6];

/**
 * A2–A3: the guided screen. Step 0 is the pain map, then one item per step, then the results.
 * `retest` = only the items below 3 in areas at Correct (scores carry over for the rest).
 */
export function ScreenFlow({ today, retest, onClose, onSaved }: { today: string; retest?: boolean; onClose: () => void; onSaved?: () => void | Promise<void> }) {
  const { actions, state } = useData();
  const current = useLadder(today);
  const marks = state.settings.passMarks;
  const items: ScreenItem[] = useMemo(() => (retest ? retestItems(current, marks) : screenItems(marks)), [retest, current, marks]);
  const [step, setStep] = useState(0); // 0 = pain map, 1..n = items, n+1 = results
  // A retest's pain map starts from the current ratings, so what you see is what stands until you change it.
  const [pain, setPain] = useState<Record<string, number>>(() => (retest ? fullPainMap(currentScreen(state.logs, today).pain) : {}));
  const [scores, setScores] = useState<Record<string, ScreenScore>>({});
  const [video, setVideo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const n = items.length;
  const item = step >= 1 && step <= n ? items[step - 1] : null;
  const dirty = Object.keys(scores).length > 0;
  const close = () => (dirty ? setLeaving(true) : onClose());

  const minutesLeft = Math.max(1, Math.round((n - Math.max(0, step - 1)) * 2.2));
  const go = (s: number) => {
    if (video) URL.revokeObjectURL(video);
    setVideo(null);
    setStep(s);
  };

  async function save() {
    setBusy(true);
    try {
      // Always the whole map: a site left at 0 clears pain an earlier screen recorded.
      const data: ScreenData = { scores, pain: fullPainMap(pain), ...(retest ? { retest: true } : {}) };
      await actions.addLog({ date: today, kind: "screen", title: retest ? "Foundation retest" : "Foundation screen", screen: data });
      // Any saved screen finishes the day's screen session, wherever it was started from (page review, Dec 19).
      if (!retest) {
        for (const s of screenSessionsDue(state.items, today)) {
          await actions.updateItem(s.id, { status: "done", doneAt: new Date().toISOString(), results: s.results ? `${s.results}\nFoundation screen saved` : "Foundation screen saved" });
        }
      }
      await onSaved?.();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  // Preview of the ladder with this screen's answers, before saving.
  const preview = useMemo(() => {
    const fake = { id: "preview", date: today, kind: "screen" as const, createdAt: "9999", source: "app" as const, screen: { scores, pain: fullPainMap(pain), retest } };
    return { fake };
  }, [scores, pain, retest, today]);
  const after = useMemo(
    () => ladder([...state.logs, preview.fake], today, { exercises: state.exercises, feetFlag: feetFlagged(state.logs, today) }),
    [state.logs, state.exercises, preview, today],
  );

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="sf-h">
      <DialogKeys onClose={close} />
      <header className="overlay-head">
        <div>
          <p className="eyebrow">
            {step === 0 ? (retest ? "Retest · pain map" : "Foundation screen · pain map")
              : item ? `${retest ? "Retest" : "Foundation screen"} · ${step} of ${n} · ~${minutesLeft} min left`
              : `${retest ? "Retest" : "Foundation screen"} · done`}
          </p>
          <h2 id="sf-h">{step === 0 ? "Where does it hurt?" : item ? item.name : "Where you start"}</h2>
        </div>
        <button className="icon-btn" onClick={close} aria-label="Close"><CloseIcon /></button>
      </header>
      {n > 0 && step <= n && <div className="fd-progress" aria-hidden="true"><i style={{ width: `${(step / (n + 1)) * 100}%` }} /></div>}

      <div className="overlay-body scroll fd">
        {step === 0 && (
          <>
            <p className="fd-lead">Rate each spot 0–10, at rest or in the movement that bothers it. Anything above {PAIN_OK} puts that area at Correct.</p>
            <button className="chip" onClick={() => setPain(fullPainMap({}))}>No pain anywhere</button>
            {PAIN_SITES.map((p) => (
              <div key={p.id} className="fd-pain" role="group" aria-label={`${p.label} pain`}>
                <span className="fd-pain-label">{p.label}</span>
                <div className="chips-row scroll">
                  {PAIN_STEPS.map((v) => {
                    const on = (pain[p.id] ?? 0) === v;
                    return (
                      <button key={v} className={on ? "chip on" : "chip"} aria-pressed={on} aria-label={`${v === 6 ? "6 or more" : v} out of 10`}
                        onClick={() => setPain((x) => ({ ...x, [p.id]: v }))}>{v === 6 ? "6+" : v}</button>
                    );
                  })}
                </div>
              </div>
            ))}
            {Math.max(0, ...Object.values(pain)) > 3 && (
              <p className="callout caution">Sharp pain, or pain that lasts past 2 weeks, is one for a physical therapist. Keep going: the screen still finds what you can train.</p>
            )}
            <div className="fd-nav">
              <button onClick={close}>Cancel</button>
              <button className="primary" onClick={() => go(n ? 1 : n + 1)}>Next</button>
            </div>
          </>
        )}

        {item && (
          <>
            <p className="eyebrow">{item.checks}</p>
            <p className="fd-lead">{item.how}</p>
            <div className="well">
              <p className="fd-title">{item.film}</p>
              <p className="muted">Film it, watch it back, then score. The video isn't saved.</p>
              {video ? (
                <video className="fd-video" src={video} controls playsInline />
              ) : (
                <label className="button fd-film">
                  Film it
                  <input type="file" accept="video/*" capture="environment" hidden
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) setVideo(URL.createObjectURL(f)); }} />
                </label>
              )}
            </div>
            <p className="eyebrow">Look for</p>
            <p>{item.pass}</p>
            <p className="eyebrow">How did it go?</p>
            <div className="fd-scores" role="group" aria-label={`${item.name} score`}>
              {([3, 1, 0] as ScreenScore[]).map((v) => {
                const on = scores[item.id] === v;
                return (
                  <button key={v} className={`row-btn fd-score s${v}${on ? " on" : ""}`} aria-pressed={on}
                    onClick={() => setScores((x) => ({ ...x, [item.id]: v }))}>
                    <span className="fd-score-n">{v}</span>
                    <span>
                      <span className="fd-title">{SCORE_TEXT[v].title}</span>
                      <span className="muted">{SCORE_TEXT[v].detail(item)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="fd-nav">
              <button onClick={() => go(step - 1)}>Back</button>
              <button className="primary" disabled={scores[item.id] == null} onClick={() => go(step + 1)}>
                {step === n ? "See results" : "Next check"}
              </button>
            </div>
          </>
        )}

        {step === n + 1 && (
          <>
            <ScreenResults l={after} scores={scores} pain={pain} retest={retest} />
            <div className="fd-nav">
              <button onClick={() => go(n)}>Back</button>
              <button className="primary go" disabled={busy} onClick={save}>{busy ? "Saving…" : retest ? "Save retest" : "Save screen"}</button>
            </div>
          </>
        )}
      </div>
      {leaving && (
        <div className="fd-leave">
          <Confirm question="Discard this screen? Your scores so far won't be saved." action="Discard" danger onConfirm={onClose} onKeep={() => setLeaving(false)} />
        </div>
      )}
    </div>
  );
}

function ScreenResults({ l, scores, pain, retest }: { l: Ladder; scores: Record<string, ScreenScore>; pain: Record<string, number>; retest?: boolean }) {
  const t = screenTotals(scores, pain);
  return (
    <>
      <div className="fd-total">
        <span className="fd-big">{retest ? t.score : l.totals.score}</span>
        <span className="fd-of">/ {retest ? t.scored * 3 : l.totals.max}</span>
      </div>
      <p className="muted">
        {t.maxPain > PAIN_OK ? `Pain up to ${t.maxPain}/10` : `No pain above ${PAIN_OK}/10`} · {t.clean} clean · {t.minor} minor {t.minor === 1 ? "flaw" : "flaws"} · {t.stops} {t.stops === 1 ? "stop" : "stops"}
      </p>
      {l.areas.map((a) => <AreaCard key={a.area} a={a} />)}
      {!retest && (
        <div className="callout">
          <p className="fd-title">Next: baseline tests</p>
          <p className="muted">Three days of tests give each quality its starting number. Tests that load an area at Correct wait until it passes.</p>
        </div>
      )}
    </>
  );
}

function AreaCard({ a }: { a: AreaResult }) {
  return (
    <article className={`card fd-area st${a.stage}`}>
      <div className="card-head">
        <h3>{a.label}</h3>
        <span className={`pill fd-stage st${a.stage}`}>{a.stage} · {STAGE_LABEL[a.stage]}</span>
      </div>
      <ul className="fd-items">
        {a.items.map((x) => (
          <li key={x.item.id}><span>{x.item.name}</span><span className={`fd-sc s${x.score ?? "n"}`}>{x.score ?? "–"}</span></li>
        ))}
        {a.area === "ankles" && <li><span>Arches (posture check)</span><span className={`fd-sc s${a.feetFlag ? 1 : 3}`}>{a.feetFlag ? "flag" : "ok"}</span></li>}
        {a.painful.map((p) => <li key={p.id}><span>{p.label} pain</span><span className="fd-sc s0">{p.value}/10</span></li>)}
      </ul>
      <p className="fd-rule">{a.rule}{a.retestOn ? ` Retest ${formatDay(a.retestOn)}.` : ""}</p>
      {a.drills.length > 0 && (
        <details className="fd-drills">
          <summary>Drills for your warm-up</summary>
          <ul>{a.drills.map((d) => <li key={d}>{d}</li>)}</ul>
        </details>
      )}
    </article>
  );
}

/** B1: the ladder on Today. Before any screen: the way in (Start true). */
export function LadderCard({ today, onOpenPlan, leaveStartToSetup }: { today: string; onOpenPlan?: () => void; leaveStartToSetup?: boolean }) {
  const l = useLadder(today);
  const [open, setOpen] = useState<null | "start" | "screen" | "retest" | "results">(null);
  const due = l.nextRetest && l.nextRetest <= today;

  return (
    <>
      {!l.screened ? (
        // Get started holds "Start true" as its step 1 while it shows: one way in, not two.
        leaveStartToSetup ? null : <article className="card fd-ladder">
          <p className="eyebrow">Your ladder · step 1 of 5</p>
          <h3>Evaluate first</h3>
          <p className="muted">A 30-minute foundation screen decides where each part of you starts, so nothing heavy lands on a weak spot.</p>
          <button className="primary" onClick={() => setOpen("start")}>Start true</button>
        </article>
      ) : (
        <article className="card fd-ladder">
          <div className="card-head">
            <p className="eyebrow">Your ladder</p>
            {onOpenPlan ? <button className="link-btn" onClick={onOpenPlan}>Plan</button> : <button className="link-btn" onClick={() => setOpen("results")}>Details</button>}
          </div>
          <ul className="fd-rungs">
            {AREAS.map((id) => {
              const a = l.areas.find((x) => x.area === id)!;
              return (
                <li key={id}>
                  <span>{AREA_LABEL[id]}</span>
                  <span className={`fd-rung st${a.stage}`}>{a.stage} · {STAGE_LABEL[a.stage]}</span>
                  {a.retestOn && (
                    <span className={a.retestOn <= today ? "fd-retest due" : "fd-retest"}>{a.retestOn <= today ? "Retest due" : "Retest"} {formatDay(a.retestOn)}</span>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="muted">{headline(l)}</p>
          {!l.complete && <button onClick={() => setOpen("screen")}>Finish the screen</button>}
          {l.complete && due && <button className="primary" onClick={() => setOpen("retest")}>Retest now · {retestScope(l)}</button>}
          {l.seePt && <p className="callout caution">Pain above 3/10 on your map. If it's sharp or lasts past 2 weeks, see a physical therapist.</p>}
        </article>
      )}
      {open === "start" && <StartTrue onClose={() => setOpen(null)} onStart={() => setOpen("screen")} />}
      {open === "screen" && <ScreenFlow today={today} onClose={() => setOpen(null)} />}
      {open === "retest" && <ScreenFlow today={today} retest onClose={() => setOpen(null)} />}
      {open === "results" && <LadderSheet l={l} today={today} onClose={() => setOpen(null)} onRescreen={() => setOpen("screen")} />}
    </>
  );
}

/** The one line under the ladder: the rule that matters most right now. */
export function headline(l: Ladder): string {
  const correct = l.areas.filter((a) => a.stage === 2);
  if (!l.complete) return "Some checks are still blank; those areas stay at Evaluate.";
  if (correct.length) {
    const first = correct.find((a) => a.area === "hips") ?? correct[0];
    return first.rule;
  }
  return l.areas[0].rule;
}

function LadderSheet({ l, today, onClose, onRescreen }: { l: Ladder; today: string; onClose: () => void; onRescreen: () => void }) {
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="ls-h">
      <DialogKeys onClose={onClose} />
      <header className="overlay-head">
        <div>
          <p className="eyebrow">{l.lastOn ? `Last checked ${formatDay(l.lastOn)}` : "Foundation"}</p>
          <h2 id="ls-h">Your ladder</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="overlay-body scroll fd">
        <div className="fd-total"><span className="fd-big">{l.totals.score}</span><span className="fd-of">/ {l.totals.max}</span></div>
        <p className="muted">Mobility {l.totals.mobility} / {l.totals.mobilityMax} · {l.totals.clean} clean · {l.totals.minor} minor · {l.totals.stops} stops</p>
        {l.areas.map((a) => <AreaCard key={a.area} a={a} />)}
        <p className="muted">Evaluate → Correct → Build → Intensity → Specialize. Pain above 3/10 in training, a failed check, or results dropping at a retest moves an area back a step.</p>
        <button onClick={onRescreen}>Redo the full screen {l.nextRetest && l.nextRetest > today ? "" : "now"}</button>
      </div>
    </div>
  );
}
