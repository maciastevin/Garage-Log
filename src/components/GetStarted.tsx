import { useState, useEffect } from "react";
import { useData } from "../data/store";
import { PROGRAMS, planBreaks, starterPlan } from "../engine/planEdit";
import { TargetsCalculator } from "./TargetsCalculator";
import { CheckIcon } from "./Icons";
import "./GetStarted.css";

export const GET_STARTED_KEY = "garage-log:get-started-hidden";
const KEY = GET_STARTED_KEY;
const SHOW_EVENT = "garage-log:show-get-started";

/** Undo "Hide" on the setup checklist. */
export function showGetStarted() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(SHOW_EVENT));
}

/**
 * First-time user: a short checklist on Today until the basics are set. Each step ticks itself off from the
 * data (a plan exists, targets are set, a weigh-in is logged). Hidden for good once done or dismissed.
 */
export function GetStarted({ date }: { date: string }) {
  const { state, actions } = useData();
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(KEY) === "1";
    } catch {
      return false;
    }
  });
  // Settings → About can bring the checklist back after Hide.
  useEffect(() => {
    const show = () => setHidden(false);
    window.addEventListener(SHOW_EVENT, show);
    return () => window.removeEventListener(SHOW_EVENT, show);
  }, []);
  const [program, setProgram] = useState("four");
  const [busy, setBusy] = useState(false);
  const [calc, setCalc] = useState(false);

  const hasPlan = state.items.some((i) => i.kind === "session");
  const hasTargets = state.settings.targets?.kcal != null;
  const hasWeighIn = state.logs.some((l) => l.kind === "weigh-in");
  const hasTraining = state.logs.some((l) => l.kind === "strength" || l.kind === "run");
  const done = [hasPlan, hasTargets, hasWeighIn, hasTraining];
  if (hidden || done.every(Boolean)) return null;

  const hide = () => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* ignore */
    }
    setHidden(true);
  };

  async function createPlan() {
    setBusy(true);
    try {
      const p = PROGRAMS.find((x) => x.id === program)!;
      await actions.changePlan({ creates: starterPlan(program, date, planBreaks(state.items)) }, `Starter plan created: ${p.name}, 4 weeks`, true);
    } finally {
      setBusy(false);
    }
  }

  const Step = ({ ok, title, children }: { ok: boolean; title: string; children?: React.ReactNode }) => (
    <li className={ok ? "gs-step done" : "gs-step"}>
      <span className="gs-tick" aria-hidden="true">{ok ? <CheckIcon /> : null}</span>
      <div>
        <p className="gs-title">{title}</p>
        {!ok && children}
      </div>
    </li>
  );

  return (
    <article className="card get-started">
      <div className="row-between">
        <p className="eyebrow">Get started · {done.filter(Boolean).length} of 4</p>
        <button className="link-btn" onClick={hide}>Hide</button>
      </div>
      <h2 className="gs-head">Set up Garage Log</h2>
      <p className="gs-intro">Garage Log plans your strength and running week, adjusts each session to how you feel, and tracks food and body weight toward race day. Four steps, about five minutes.</p>
      <ol className="gs-steps">
        <Step ok={hasPlan} title="Pick how many days you train">
          <div className="coach-chips">
            {PROGRAMS.map((p) => (
              <button key={p.id} className={program === p.id ? "chip on" : "chip"} aria-pressed={program === p.id} onClick={() => setProgram(p.id)}>{p.name}</button>
            ))}
          </div>
          <p className="muted small-text">{PROGRAMS.find((p) => p.id === program)?.detail} You get a 4-week starter block; change any session later in Plan.</p>
          <button className="primary" disabled={busy} onClick={createPlan}>{busy ? "Creating…" : "Create my plan"}</button>
        </Step>
        <Step ok={hasTargets} title="Set your calories and protein">
          <button onClick={() => setCalc(true)}>Work out my targets</button>
        </Step>
        <Step ok={hasWeighIn} title="Log a first weigh-in">
          <p className="muted small-text">Use the Weigh-in tile below. Same scale, morning, before food.</p>
        </Step>
        <Step ok={hasTraining} title="Do your first session">
          <p className="muted small-text">Week 1 tests your numbers: the app sets your working sets from them.</p>
        </Step>
      </ol>
      {calc && <TargetsCalculator onClose={() => setCalc(false)} />}
    </article>
  );
}
