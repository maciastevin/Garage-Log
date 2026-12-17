import { formatNum } from "../lib/units";
import { DialogKeys } from "./DialogKeys";
import { useMemo, useState } from "react";
import { CloseIcon } from "./Icons";
import { KG_PER_LB } from "../data/model";
import { useData } from "../data/store";
import { bodyFatCheck, dailyReadings, latestAverage } from "../engine/body";
import { addDays, formatDay, localToday, weekStart } from "../engine/dates";
import { JOBS, PACES, measuredTdee, planTargets, type DayJob, type Pace } from "../engine/targets";
import { bodyFatGoal } from "../engine/goals";
import "./TargetsCalculator.css";

const PACE_LABEL: Record<Pace, string> = { gentle: "Gentle", steady: "Steady", fast: "Fast" };
const PACE_RATE: Record<Pace, string> = { gentle: "0.5%/wk", steady: "0.75%/wk", fast: "1%/wk" };
const JOB_LABEL: Record<DayJob, string> = { desk: "Desk", mixed: "Mixed", "on-feet": "On my feet" };

/** Work out calories and protein for a body fat goal, then save them as targets. */
export function TargetsCalculator({ onClose }: { onClose: () => void }) {
  const { state, actions } = useData();
  const s = state.settings;
  const kg = s.weightUnit === "kg";
  const today = localToday();
  const saved = s.targets?.calc;

  const weightAvg = latestAverage(dailyReadings(state.logs, "weightLb"));
  const fatAvg = latestAverage(dailyReadings(state.logs, "bodyFatPct"));
  const plannedDays = useMemo(() => {
    const mon = weekStart(today);
    const days = new Set(
      state.items
        .filter((i) => i.kind === "session" && i.start === i.end && i.start >= mon && i.start <= addDays(mon, 6) && i.area !== "Mobility" && i.status !== "skipped")
        .map((i) => i.start)
    );
    return days.size;
  }, [state.items, today]);
  const measured = useMemo(() => measuredTdee(state.logs, today), [state.logs, today]);

  const show = (lb: number) => (kg ? Math.round(lb * KG_PER_LB * 10) / 10 : Math.round(lb * 10) / 10);
  const [weight, setWeight] = useState(weightAvg ? String(show(weightAvg.value)) : "");
  const fatCheck = bodyFatCheck(state.logs, s.heightIn);
  const [fat, setFat] = useState(fatAvg ? String(Math.round(fatAvg.value * 10) / 10) : "");
  // Page review (Dec 17), Fuel fix 1: the goal comes from Goals and races; a dated goal sets the pace by default.
  const bfGoal = bodyFatGoal(state.goals, s.targets);
  const [goal, setGoal] = useState(String(bfGoal?.pct ?? saved?.goalBodyFatPct ?? 10));
  const [pace, setPace] = useState<Pace>(saved?.pace ?? "steady");
  const [byGoalDate, setByGoalDate] = useState(!!bfGoal?.date && bfGoal.date > today);
  const byDate = byGoalDate && bfGoal?.date && bfGoal.date > today ? bfGoal.date : undefined;
  const [job, setJob] = useState<DayJob>(saved?.job ?? "desk");
  const [days, setDays] = useState(saved?.trainingDays ?? (plannedDays || 5));
  const [useLogs, setUseLogs] = useState(true);
  const [done, setDone] = useState(false);

  const wNum = parseFloat(weight);
  const fNum = parseFloat(fat);
  const gNum = parseFloat(goal);
  const ok = wNum > 0 && fNum > 2 && fNum < 60 && gNum > 2 && gNum < 60;
  const weightLb = ok ? (kg ? wNum / KG_PER_LB : wNum) : 0;
  const plan = ok
    ? planTargets({ weightLb, bodyFatPct: fNum, goalBodyFatPct: gNum, pace: byDate ? "steady" : pace, trainingDays: days, job, today, measuredTdee: useLogs ? measured?.tdee ?? null : null, byDate })
    : null;

  async function save() {
    if (!plan) return;
    await actions.saveSettings({
      targets: {
        ...(s.targets ?? {}),
        kcal: plan.kcal,
        proteinG: plan.proteinG,
        carbsG: plan.carbsG,
        fatG: plan.fatG,
        bodyFatPct: gNum,
        weightLb: plan.goalWeightLb,
        calc: { goalBodyFatPct: gNum, pace: byDate ? "steady" : pace, job, trainingDays: days, setOn: today },
      },
    });
    setDone(true);
    // Show the "Saved" line for a moment, then get out of the way.
    window.setTimeout(onClose, 1200);
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Work out my targets">
        <DialogKeys onClose={onClose} />
      <header className="overlay-head">
        <div>
          <p className="eyebrow">Targets</p>
          <h2>Calories and protein</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="overlay-body scroll calc">
        <div className="grid-form">
          <label className="set">
            <span>Weight ({s.weightUnit}){weightAvg ? " · 7-day avg" : ""}</span>
            <input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
          </label>
          <label className="set">
            <span>Body fat (%){fatAvg ? " · 7-day avg" : ""}</span>
            <input inputMode="decimal" value={fat} onChange={(e) => setFat(e.target.value)} />
            {fatCheck?.warn && (
              <span className="calc-warn">
                {fatCheck.line}
                {fatCheck.navy != null && (
                  <button type="button" className="link-btn" onClick={() => setFat(String(fatCheck.navy))}>Use tape {fatCheck.navy}%</button>
                )}
              </span>
            )}
          </label>
          <label className="set">
            <span>Goal body fat (%)</span>
            <input inputMode="decimal" value={goal} onChange={(e) => setGoal(e.target.value)} />
          </label>
          <label className="set">
            <span>Training days / week</span>
            <input inputMode="numeric" value={days} onChange={(e) => setDays(Math.max(0, Math.min(7, parseInt(e.target.value) || 0)))} />
          </label>
        </div>

        <div className="calc-choice" role="group" aria-label="Pace">
          <span className="muted">Pace</span>
          <div className="seg">
            {bfGoal?.date && bfGoal.date > today && (
              <button className={byDate ? "on" : ""} aria-pressed={!!byDate} onClick={() => setByGoalDate(true)}>
                By {formatDay(bfGoal.date, false)}
                <small>your goal</small>
              </button>
            )}
            {(Object.keys(PACES) as Pace[]).map((p) => (
              <button key={p} className={!byDate && pace === p ? "on" : ""} aria-pressed={!byDate && pace === p} onClick={() => { setPace(p); setByGoalDate(false); }}>
                {PACE_LABEL[p]}
                <small>{PACE_RATE[p]}</small>
              </button>
            ))}
          </div>
        </div>
        <div className="calc-choice" role="group" aria-label="Day job">
          <span className="muted">Day job</span>
          <div className="seg">
            {(Object.keys(JOBS) as DayJob[]).map((j) => (
              <button key={j} className={job === j ? "on" : ""} aria-pressed={job === j} onClick={() => setJob(j)}>{JOB_LABEL[j]}</button>
            ))}
          </div>
        </div>

        {measured && (
          <label className="calc-logs">
            <input type="checkbox" checked={useLogs} onChange={(e) => setUseLogs(e.target.checked)} />
            <span>
              Use my logs: you maintain about <strong>{formatNum(measured.tdee)} kcal</strong> ({measured.intakeDays} days of meals, weight trend over {measured.spanDays} days).
            </span>
          </label>
        )}

        {!ok ? (
          <p className="muted">Enter your weight and body fat. A weigh-in on a body fat scale fills these in.</p>
        ) : plan && (
          <article className="card calc-result" aria-live="polite">
            <div className="calc-big">
              <div>
                <span className="eyebrow">Calories / day</span>
                <span className="calc-num">{formatNum(plan.kcal)}</span>
              </div>
              <div>
                <span className="eyebrow">Protein / day</span>
                <span className="calc-num">{plan.proteinG} g</span>
              </div>
            </div>
            <p className="mono muted">Carbs {plan.carbsG} g · fat {plan.fatG} g</p>
            {plan.toLoseLb > 0 ? (
              <ul className="calc-facts">
                <li>
                  {gNum}% body fat is about <strong>{show(plan.goalWeightLb)} {s.weightUnit}</strong>, keeping your {show(plan.leanLb)} {s.weightUnit} of lean mass. That's {show(plan.toLoseLb)} {s.weightUnit} of fat to lose.
                </li>
                <li>
                  At {show(plan.lbPerWeek)} {s.weightUnit} a week, that's about <strong>{plan.weeks} weeks</strong>{plan.date ? `, around ${formatDay(plan.date, false)}` : ""}.
                </li>
                <li>
                  Maintenance is about {formatNum(plan.tdee)} kcal ({plan.source === "logs" ? "from your logs" : `formula from lean mass, ${JOB_LABEL[job].toLowerCase()} job, ${days} training days`}).
                  {plan.trimmed ? " The cut is capped at 25% below maintenance so training doesn't suffer." : ""}
                </li>
              </ul>
            ) : (
              <p>You're at or under {gNum}%. These are maintenance numbers.</p>
            )}
            <p className="muted small">
              These are starting estimates. Body fat scales can be off by a few points, so judge by the 7-day weight trend: if it isn't moving after 2–3 weeks, come back here and recalculate, or let Claude adjust at the weekly review.
            </p>
            {done ? (
              <p className="saved">Saved as your targets. Fuel and Body use them now.</p>
            ) : (
              <button className="primary big" onClick={save}>Use these targets</button>
            )}
          </article>
        )}
      </div>
    </div>
  );
}
