import { Confirm } from "../components/Confirm";
import { useEffect, useMemo, useState } from "react";
import { CameraIcon, ChevronLeft, ChevronRight } from "../components/Icons";
import { ClaudeLabel } from "../components/Brand";
import { CameraSheet } from "../components/Camera";
import { TargetsCalculator } from "../components/TargetsCalculator";
import { MEAL_PROMPT, mealTextPrompt, parseMealEstimate, type MealEstimate } from "../engine/photos";
import { shrinkImage } from "../lib/photos";
import type { LogEntry } from "../data/model";
import { useData } from "../data/store";
import { dailyReadings, isStale, latestAverage, scalesUsed, weekChange } from "../engine/body";
import { WeighInForm } from "../components/Forms";
import { addDays, formatDay, localToday } from "../engine/dates";
import { averageIntake, calorieConflicts, dayTotals, fuelNextStep, mealSlot, likelyDuplicates, macroGoalCheck, mealAtPortion, mealFields, mealsBySlot, mealsOn, PORTIONS, portionLabel, rankFoods, scaleMeal, yesterdaysSlots } from "../engine/fuel";

const nowIsoString = () => new Date().toISOString();
import { showWeight, formatNum, signed } from "../lib/units";
import { checkMeal } from "../engine/inputs";
import { burnLine } from "../engine/recovery";
import "./Fuel.css";
import { fuelWhy } from "../engine/targets";
import { bodyFatGoal } from "../engine/goals";

const nowTime = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** Calories or protein against target (FU-1). Without a target, just the total. */
export function IntakeBar({ label, value, target, unit }: { label: string; value: number; target?: number; unit: string }) {
  const pct = target ? Math.min(100, (value / target) * 100) : 0;
  const left = target ? target - value : null;
  return (
    <div className="meter">
      <div className="meter-head">
        <span>{label}</span>
        <span className="meter-num">
          {formatNum(value)}
          {target ? ` / ${formatNum(target)}` : ""} {unit}
        </span>
      </div>
      {target ? (
        <div className="meter-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={target} aria-valuenow={value}>
          <div className={value > target * 1.05 ? "meter-fill over" : "meter-fill"} style={{ width: `${pct}%` }} />
        </div>
      ) : null}
      {left != null && <p className="mono muted" style={{ margin: "4px 0 0" }}>{left >= 0 ? `${formatNum(left)} ${unit} left` : `${formatNum(-left)} ${unit} over`}</p>}
    </div>
  );
}

export default function Fuel({ startPhoto = false, onPhotoStarted }: { startPhoto?: boolean; onPhotoStarted?: () => void }) {
  const { state, actions, runtime } = useData();
  const today = localToday();
  const [date, setDate] = useState(today);
  const targets = state.settings.targets ?? {};
  const totals = useMemo(() => dayTotals(state.logs, date), [state.logs, date]);
  const meals = useMemo(() => mealsOn(state.logs, date), [state.logs, date]);
  const yesterday = useMemo(() => yesterdaysSlots(state.logs, date), [state.logs, date]);
  const foods = useMemo(() => rankFoods(state.foods).slice(0, 12), [state.foods]);
  const avg = useMemo(() => averageIntake(state.logs, today), [state.logs, today]);
  const weights = useMemo(() => dailyReadings(state.logs, "weightLb"), [state.logs]);
  const wNow = latestAverage(weights);
  const wDelta = weekChange(weights, today);
  const [adding, setAdding] = useState(false);
  const [prefill, setPrefill] = useState<MealEstimate | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [estimate, setEstimate] = useState<MealEstimate | null>(null);
  // How much of the estimated serving was eaten; a new estimate starts at one serving.
  const [portion, setPortion] = useState(1);
  useEffect(() => setPortion(1), [estimate]);
  const [estimating, setEstimating] = useState(false);
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  const [shooting, setShooting] = useState(false);
  const [typed, setTyped] = useState("");
  const [recentOpen, setRecentOpen] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [weighing, setWeighing] = useState(false);
  const [formTime, setFormTime] = useState<string | undefined>(undefined);
  const slots = useMemo(() => mealsBySlot(meals), [meals]);
  const sample = runtime?.sample ?? null;

  // Today's camera button opens Fuel straight into the camera.
  useEffect(() => {
    if (startPhoto && sample) {
      setShooting(true);
      onPhotoStarted?.();
    }
  }, [startPhoto, sample, onPhotoStarted]);

  /** FU-4: Claude estimates the meal from a photo; you confirm or edit. */
  async function estimateFrom(file: Blob | undefined) {
    if (!file || !sample) return;
    setPhotoErr(null);
    setEstimate(null);
    setEstimating(true);
    try {
      const img = await shrinkImage(file, 1024);
      const v = await sample.json(MEAL_PROMPT, { images: [img], modelTier: "default", cache: false });
      const est = parseMealEstimate(v);
      if (!est) setPhotoErr("Claude couldn't read a meal in that photo. Add it by hand.");
      else setEstimate(est);
    } catch (e) {
      const code = (e as { code?: string })?.code;
      setPhotoErr(code === "rate_limited" ? "Claude is busy. Try again in a minute, or add it by hand." : code === "not_granted" ? "Allow Claude for Garage Log to estimate meals from photos." : "Couldn't get an estimate. Add it by hand.");
    } finally {
      setEstimating(false);
    }
  }

  /** Same as the photo estimate, from a typed description. */
  async function estimateFromText(text: string) {
    if (!text.trim() || !sample) return;
    setPhotoErr(null);
    setEstimate(null);
    setEstimating(true);
    try {
      const est = parseMealEstimate(await sample.json(mealTextPrompt(text.trim()), { modelTier: "default", cache: false }));
      if (!est) setPhotoErr("Claude couldn't tell what that meal was. Add it by hand.");
      else {
        setEstimate(est);
        setTyped("");
      }
    } catch (e) {
      const code = (e as { code?: string })?.code;
      setPhotoErr(code === "rate_limited" ? "Claude is busy. Try again in a minute, or add it by hand." : code === "not_granted" ? "Allow Claude for Garage Log to estimate meals." : "Couldn't get an estimate. Add it by hand.");
    } finally {
      setEstimating(false);
    }
  }

  const openForm = (time?: string) => {
    setPrefill(null);
    setEstimate(null);
    setFormTime(time);
    setAdding(true);
  };

  async function quick(key: string, fn: () => Promise<void>) {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  }

  const kcalLeft = targets.kcal != null ? targets.kcal - totals.kcal : null;
  const kcalPct = targets.kcal ? Math.min(100, (totals.kcal / targets.kcal) * 100) : 0;
  const proPct = targets.proteinG ? Math.min(100, (totals.proteinG / targets.proteinG) * 100) : 0;

  return (
    <section className="fuel">
      <h1>Fuel</h1>
      <div className="date-arrows">
        <button className="icon-btn" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day"><ChevronLeft /></button>
        <span className="date-arrows-label">{date === today ? "Today" : formatDay(date)}</span>
        <button className="icon-btn" onClick={() => setDate(addDays(date, 1))} aria-label="Next day" disabled={date >= today}><ChevronRight /></button>
        {date !== today && <button className="link-btn" onClick={() => setDate(today)}>Back to today</button>}
      </div>

      {/* Design C: the number left is the page's hero; macros get their own card below. */}
      <section className="fuel-hero" aria-label="Calories">
        <p className="eyebrow">
          {targets.kcal ? `Eaten ${formatNum(totals.kcal)} of ${formatNum(targets.kcal)} kcal` : "Eaten today"}
        </p>
        <div className="fuel-big">
          <span className="fuel-num">{formatNum(kcalLeft == null ? totals.kcal : Math.abs(kcalLeft))}</span>
          <span className="fuel-word">{kcalLeft == null ? "kcal" : kcalLeft >= 0 ? "left" : "over"}</span>
        </div>
        {targets.kcal ? (
          <div className="meter-track" role="progressbar" aria-label="Calories" aria-valuemin={0} aria-valuemax={targets.kcal} aria-valuenow={totals.kcal}>
            <div className={kcalLeft != null && kcalLeft < -targets.kcal * 0.05 ? "meter-fill over" : "meter-fill"} style={{ width: `${kcalPct}%` }} />
          </div>
        ) : null}
        {(() => {
          const g = state.recovery.find((r) => r.date === date);
          const line = burnLine(totals.kcal, g?.totalKcal, g?.activeKcal, date === today, g?.asOf);
          return line ? <p className="muted fuel-garmin">{line}</p> : null;
        })()}
      </section>
      {date === today && (() => {
        // One amber next step, above the tab bar (page review, Dec 19), for the slot it is now.
        const slot = mealSlot(nowTime());
        const g = slots.find((x) => x.slot === slot);
        const y = yesterday.find((x) => x.slot === slot);
        const step = fuelNextStep({ weighedIn: weights.length > 0, hasTargets: !!targets.kcal, slotEmpty: !g?.meals.length, sameYesterday: !!y, canPhoto: !!sample });
        const go =
          step === "weigh-in" ? () => setWeighing(true)
          : step === "targets" ? () => setCalcOpen(true)
          : step === "same" && y ? () => quick(`same-${slot}`, async () => { for (const m of y.meals) await actions.logMeal({ date, ...mealFields(m), time: m.time }); })
          : step === "photo" ? () => setShooting(true)
          : () => openForm(nowTime());
        const label = step === "weigh-in" ? "Log a weigh-in" : step === "targets" ? "Work out my targets" : step === "same" ? `${slot}: same as yesterday` : step === "photo" ? `Photo of ${slot.toLowerCase()}` : `Add ${slot.toLowerCase()}`;
        return weighing ? (
          <article className="card fuel-weigh">
            <WeighInForm settings={state.settings} scales={scalesUsed(state.logs)} compact onSave={async (w) => { await actions.addLog({ date, kind: "weigh-in", title: "Weigh-in", ...w }); setWeighing(false); }} />
            <button className="link-btn" onClick={() => setWeighing(false)}>Cancel</button>
          </article>
        ) : (
          <button className="primary fuel-next" disabled={busy === `same-${slot}`} onClick={go}>{label}</button>
        );
      })()}
      <article className="card fuel-macros">
        <div className="macro-row">
          <span className="macro-label">Protein</span>
          {targets.proteinG ? (
            <div className="meter-track small" role="progressbar" aria-label="Protein" aria-valuemin={0} aria-valuemax={targets.proteinG} aria-valuenow={totals.proteinG}>
              <div className="meter-fill protein" style={{ width: `${proPct}%` }} />
            </div>
          ) : <span />}
          <span className="macro-num">{totals.proteinG}{targets.proteinG ? ` / ${targets.proteinG}` : ""} g</span>
        </div>
        {([["Carbs", totals.carbsG, targets.carbsG, "carbs"], ["Fat", totals.fatG, targets.fatG, "fat"]] as const).map(([label, eaten, goal, cls]) => (
          <div className="macro-row" key={label}>
            <span className="macro-label">{label}</span>
            {goal ? (
              <div className="meter-track small" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={eaten}>
                <div className={`meter-fill ${cls}`} style={{ width: `${Math.min(100, (eaten / goal) * 100)}%` }} />
              </div>
            ) : <span />}
            <span className="macro-num">{eaten}{goal ? ` / ${goal}` : ""} g</span>
          </div>
        ))}
        {(() => {
          // The macro goals have to fit inside the calorie goal, or one of them can't be hit (audit, Dec 2026).
          const c = macroGoalCheck(targets);
          return c?.over ? (
            <p className="muted macro-warn">
              Your protein, carb and fat goals add up to {formatNum(c.kcal)} kcal, more than the {formatNum(targets.kcal!)} kcal goal.{" "}
              <button className="link-btn" onClick={() => setCalcOpen(true)}>Rework targets</button>
            </p>
          ) : null;
        })()}
        {targets.kcal != null && (() => {
          const why = fuelWhy(targets, state.logs, today, bodyFatGoal(state.goals, state.settings.targets));
          return why.length ? (
            <details className="fuel-why">
              <summary>Why these numbers</summary>
              {why.map((x) => <p key={x} className="muted">{x}</p>)}
            </details>
          ) : null;
        })()}
        {!targets.kcal && (
          <>
            <p className="muted">No targets yet. Work them out from your body fat goal, or Claude sets them at your weekly review.</p>
            <button onClick={() => setCalcOpen(true)}>Work out my targets</button>
          </>
        )}
        {calcOpen && <TargetsCalculator onClose={() => setCalcOpen(false)} />}
      </article>

      {sample && (
        <form
          className="type-meal"
          onSubmit={(e) => {
            e.preventDefault();
            void estimateFromText(typed);
          }}
        >
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type what you ate, e.g. 2 eggs, toast, coffee" aria-label="Type what you ate" disabled={estimating} />
          <button type="submit" className={typed.trim() ? "primary" : ""} disabled={!typed.trim() || estimating}>{estimating ? "…" : "Estimate"}</button>
        </form>
      )}

      <div className="entry-tiles">
        {sample && (
          <button className="entry" onClick={() => setShooting(true)} disabled={estimating}>
            <CameraIcon />
            <span>Photo</span>
          </button>
        )}
        <button className={`entry${recentOpen ? " open" : ""}`} onClick={() => setRecentOpen(!recentOpen)} aria-expanded={recentOpen}>
          <span className="entry-glyph" aria-hidden="true">↺</span>
          <span>Recent</span>
        </button>
        <button className="entry" onClick={() => openForm()}>
          <span className="entry-glyph" aria-hidden="true">+</span>
          <span>Quick add</span>
        </button>
      </div>
      {estimating && <p className="mono muted">Claude is estimating…</p>}
      {shooting && (
        <CameraSheet
          eyebrow="Fuel"
          title="Photo of your meal"
          onClose={() => setShooting(false)}
          onPhoto={(blob) => {
            setShooting(false);
            void estimateFrom(blob);
          }}
        />
      )}
      {photoErr && <p className="error">{photoErr}</p>}

      {estimate && (
        <article className="card claude">
          <ClaudeLabel>Claude estimate</ClaudeLabel>
          <h2 style={{ fontSize: "var(--fs-xl)", marginTop: 8 }}>{estimate.name}</h2>
          {(() => {
            const m = scaleMeal(estimate, 1, portion);
            return (
              <p className="mono">
                {formatNum(m.kcal)} kcal · {m.proteinG} g protein
                {m.carbsG != null ? ` · ${m.carbsG} g carbs` : ""}
                {m.fatG != null ? ` · ${m.fatG} g fat` : ""}
              </p>
            );
          })()}
          <PortionPicker value={portion} onChange={setPortion} />
          {estimate.confidence && <p className="muted">Confidence: {estimate.confidence}. Photos miss oil, sauces and portion depth; edit if you know better.</p>}
          <div className="actions">
            <button
              className="primary"
              onClick={async () => {
                await actions.logMeal({ date, title: estimate.name, ...scaleMeal(estimate, 1, portion), time: date === today ? nowTime() : undefined, estimate: { by: "claude", status: "confirmed" }, ...(portion !== 1 ? { portion, serving: { kcal: estimate.kcal, proteinG: estimate.proteinG, carbsG: estimate.carbsG, fatG: estimate.fatG } } : {}) });
                setEstimate(null);
              }}
            >
              Confirm
            </button>
            <button onClick={() => { setPrefill({ ...estimate, ...scaleMeal(estimate, 1, portion) }); setEstimate(null); setAdding(true); }}>Edit</button>
            <button className="link-btn" onClick={() => setEstimate(null)}>Discard</button>
          </div>
        </article>
      )}

      {adding && (
        <MealForm
          prefill={prefill}
          defaultTime={formTime}
          onCancel={() => setAdding(false)}
          onSave={async (m, saveAs) => {
            await actions.logMeal({ date, ...m, estimate: prefill ? { by: "claude", status: "confirmed" } : undefined }, { saveAs });
            setAdding(false);
            setPrefill(null);
            setFormTime(undefined);
          }}
        />
      )}

      {recentOpen && yesterday.length === 0 && foods.length === 0 && (
        <p className="muted">Nothing recent yet. Meals you save show up here for one-tap logging.</p>
      )}
      {recentOpen && yesterday.length > 0 && (
        <article className="card">
          <h3 className="sub" style={{ marginTop: 0 }}>Repeat from {formatDay(addDays(date, -1), false)}</h3>
          <div className="repeat-list">
            {yesterday.map((g) => (
              <button
                key={g.slot}
                className="repeat"
                disabled={busy === g.slot}
                onClick={() =>
                  quick(g.slot, async () => {
                    for (const m of g.meals) await actions.logMeal({ date, ...mealFields(m), time: m.time });
                  })
                }
              >
                <span className="repeat-name">{g.slot}</span>
                <span className="muted">{g.meals.map((m) => m.title).join(", ")}</span>
                <span className="mono">{formatNum(g.kcal)} kcal · {g.proteinG} g</span>
              </button>
            ))}
          </div>
        </article>
      )}

      {recentOpen && foods.length > 0 && (
        <article className="card">
          <h3 className="sub" style={{ marginTop: 0 }}>Saved foods · one tap</h3>
          <div className="chips-row">
            {foods.map((f) => (
              <button
                key={f.id}
                className="chip food-chip"
                disabled={busy === f.id}
                onClick={() => quick(f.id, () => actions.logMeal({ date, ...mealFields(f), time: date === today ? nowTime() : undefined }, { fromFoodId: f.id }))}
              >
                {f.name} <span className="mono muted">{f.kcal}</span>
              </button>
            ))}
          </div>
        </article>
      )}

      {calorieConflicts(state.logs, state.foods, today).map(({ food, others }) => (
        <article key={food.id} className="card dup-card" role="alert">
          <p>
            <strong>Same food, different calories?</strong> Your saved {food.name} is {formatNum(food.kcal)} kcal; on {formatDay(others[0].date, false)} it was logged at {formatNum(others[0].kcal)} kcal.
          </p>
          <div className="actions">
            <button onClick={() => actions.updateFood(food.id, { kcal: food.kcal, confirmedAt: nowIsoString() })}>Keep {formatNum(food.kcal)} kcal</button>
            <button
              onClick={() => {
                const m = others[0].meal;
                return actions.updateFood(food.id, { kcal: m.kcal ?? food.kcal, proteinG: m.proteinG ?? food.proteinG, carbsG: m.carbsG, fatG: m.fatG, confirmedAt: nowIsoString() });
              }}
            >
              Use {formatNum(others[0].kcal)} kcal
            </button>
          </div>
        </article>
      ))}

      {likelyDuplicates(state.logs)
        .filter((d) => d.meal.date === date || d.matches.date === date)
        .map((d) => (
          <article key={d.meal.id} className="card dup-card" role="alert">
            <p>
              <strong>Logged twice?</strong> {d.meal.title} at {d.meal.time} on {formatDay(d.meal.date, false)} matches {formatDay(d.matches.date, false)} exactly.
            </p>
            <div className="actions">
              <button className="danger" onClick={() => actions.removeLog(d.meal.id)}>Delete the {formatDay(d.meal.date, false)} copy</button>
              <button onClick={() => actions.updateLog(d.meal.id, { dupOk: true })}>Both are right</button>
            </div>
          </article>
        ))}

      <div className="slots">
        {slots.map((g) => (
          <article key={g.slot} className={`card slot${g.meals.length ? "" : " empty"}`}>
            <div className="slot-head">
              <div>
                <h3 className="slot-name">{g.slot}</h3>
                <span className="mono muted">{g.meals.length ? `${formatNum(g.kcal)} kcal · ${g.proteinG} g protein` : "Nothing yet"}</span>
              </div>
              <button className="icon-btn slot-add" onClick={() => openForm(g.time)} aria-label={`Add to ${g.slot}`}>+</button>
            </div>
            {g.meals.length === 0 && (() => {
              // P1: one tap to eat what you had in this slot yesterday.
              const y = yesterday.find((x) => x.slot === g.slot);
              if (!y) return null;
              return (
                <button
                  className="same-as"
                  disabled={busy === `same-${g.slot}`}
                  onClick={() => quick(`same-${g.slot}`, async () => {
                    for (const m of y.meals) await actions.logMeal({ date, ...mealFields(m), time: m.time });
                  })}
                >
                  <span>Same as yesterday</span>
                  <span className="muted">{y.meals.map((m) => m.title).join(", ")} · {formatNum(y.kcal)} kcal</span>
                </button>
              );
            })()}
            {g.meals.length > 0 && (
              <ul className="meals">
                {g.meals.map((m) => (
                  <MealRow key={m.id} meal={m} onDelete={() => actions.removeLog(m.id)} onPortion={(p) => actions.updateLog(m.id, mealAtPortion(m, p))} />
                ))}
              </ul>
            )}
          </article>
        ))}
      </div>

      <article className="card">
        <h3 className="sub" style={{ marginTop: 0 }}>Last 7 days</h3>
        {!avg && !wNow ? (
          <p className="muted">Your 7-day eating and weight averages show here once you've logged meals and a weigh-in.</p>
        ) : (
        <>
        <div className="tiles two">
          <div className="tile">
            <span className="tile-num">{avg ? formatNum(avg.kcal) : "–"}</span>
            <span className="tile-label"><span className="unit">kcal</span> / day · avg{avg && avg.daysLogged < 7 ? ` of ${avg.daysLogged} logged` : ""}</span>
          </div>
          <div className="tile">
            <span className="tile-num">{avg ? avg.proteinG : "–"}</span>
            <span className="tile-label"><span className="unit">g</span> protein / day</span>
          </div>
          <div className="tile">
            <span className="tile-num">{wNow ? showWeight(wNow.value, state.settings) : "–"}</span>
            <span className="tile-label">{isStale(wNow, today) ? `weight · last ${formatDay(wNow!.date, false)}` : "weight · 7-day avg"}</span>
          </div>
          <div className="tile">
            <span className="tile-num">
              {wDelta != null ? signed(wDelta, (a) => showWeight(a, state.settings)) : "–"}
            </span>
            <span className="tile-label">vs a week ago</span>
          </div>
        </div>
        <p className="muted">Eating and the weight trend side by side: if the average isn't moving the way you want after two weeks, adjust calories.</p>
        </>
        )}
      </article>
    </section>
  );
}

/** How much of the serving was eaten: ¼ to 2 servings. Used on Claude's estimate and on logged meals. */
function PortionPicker({ value, onChange }: { value: number; onChange: (p: number) => void }) {
  return (
    <div className="portion-picker" role="group" aria-label="How much did you eat?">
      <span className="muted">How much did you eat?</span>
      <div className="chips-row">
        {PORTIONS.map((p) => (
          <button key={p.value} type="button" className={p.value === value ? "chip on" : "chip"} aria-pressed={p.value === value} aria-label={`${p.label} serving${p.value > 1 ? "s" : ""}`} onClick={() => onChange(p.value)}>
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function MealRow({ meal, onDelete, onPortion }: { meal: LogEntry; onDelete: () => void; onPortion: (p: number) => void }) {
  const [confirm, setConfirm] = useState(false);
  const [amount, setAmount] = useState(false);
  const portion = portionLabel(meal.portion);
  return (
    <li className="meal">
      <span className="mono muted meal-time">{meal.time ?? ""}</span>
      <span className="meal-main">
        <span className="meal-name">{meal.title}</span>
        <span className="mono muted meal-macros">{formatNum(meal.kcal ?? 0)} kcal · {meal.proteinG ?? 0} g protein{portion ? ` · ${portion}` : ""}</span>
      </span>
      {confirm ? (
        <Confirm compact question={`Delete ${meal.title}?`} action="Delete" onConfirm={onDelete} onKeep={() => setConfirm(false)} />
      ) : (
        <span className="meal-actions">
          <button className="link-btn" onClick={() => setAmount(!amount)} aria-expanded={amount} aria-label={`Change how much of ${meal.title} you ate`}>Amount</button>
          <button className="link-btn danger-link meal-delete" onClick={() => setConfirm(true)} aria-label={`Delete ${meal.title}`}>Delete</button>
        </span>
      )}
      {amount && (
        <div className="meal-amount">
          <PortionPicker value={meal.portion ?? 1} onChange={(p) => { onPortion(p); setAmount(false); }} />
        </div>
      )}
    </li>
  );
}

/** FU-2: name, calories, protein (carbs and fat optional), time. */
function MealForm({
  onSave,
  onCancel,
  prefill,
  defaultTime,
}: {
  prefill?: MealEstimate | null;
  defaultTime?: string;
  onSave: (m: { title: string; kcal: number; proteinG: number; carbsG?: number; fatG?: number; time?: string }, saveAs: boolean) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(prefill?.name ?? "");
  const [kcal, setKcal] = useState(prefill ? String(prefill.kcal) : "");
  const [protein, setProtein] = useState(prefill ? String(prefill.proteinG) : "");
  const [carbs, setCarbs] = useState(prefill?.carbsG != null ? String(prefill.carbsG) : "");
  const [fat, setFat] = useState(prefill?.fatG != null ? String(prefill.fatG) : "");
  const [time, setTime] = useState(defaultTime ?? nowTime());
  // Off by default: a one-off (or a typo) shouldn't become a one-tap food.
  const [save, setSave] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ask, setAsk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const n = (v: string) => {
    const x = parseFloat(v);
    return !v.trim() ? undefined : Number.isFinite(x) ? Math.round(x) : NaN;
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const k = n(kcal);
    if (!name.trim()) return setErr("Name the meal.");
    const m = { kcal: k, proteinG: n(protein), carbsG: n(carbs), fatG: n(fat) };
    if (Object.values(m).some((v) => Number.isNaN(v))) return setErr("Calories and grams are numbers.");
    const c = checkMeal(m);
    if (c.error) return setErr(c.error);
    if (c.confirm && ask !== c.confirm) return setAsk(c.confirm);
    setErr(null);
    setBusy(true);
    try {
      await onSave({ title: name.trim(), kcal: k ?? 0, proteinG: m.proteinG ?? 0, carbsG: m.carbsG, fatG: m.fatG, time: time || undefined }, save);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2 style={{ fontSize: "var(--fs-xl)" }}>Add meal</h2>
      <div className="grid-form meal-form">
        <label className="set span">
          <span>What you ate</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Chicken rice bowl" autoFocus />
        </label>
        <label className="set">
          <span>Calories</span>
          <input inputMode="numeric" value={kcal} onChange={(e) => { setKcal(e.target.value); setErr(null); setAsk(null); }} />
        </label>
        <label className="set">
          <span>Protein (g)</span>
          <input inputMode="numeric" value={protein} onChange={(e) => { setProtein(e.target.value); setErr(null); setAsk(null); }} />
        </label>
        <label className="set">
          <span>Time</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <label className="set">
          <span>Carbs (g)</span>
          <input inputMode="numeric" value={carbs} onChange={(e) => { setCarbs(e.target.value); setErr(null); setAsk(null); }} placeholder="optional" />
        </label>
        <label className="set">
          <span>Fat (g)</span>
          <input inputMode="numeric" value={fat} onChange={(e) => { setFat(e.target.value); setErr(null); setAsk(null); }} placeholder="optional" />
        </label>
        <label className="toggle span">
          <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} /> Save to my foods for one-tap logging
        </label>
        {err && <p className="error span" role="alert">{err}</p>}
        {ask && !err && <p className="warn span" role="alert">{ask}</p>}
        <div className="actions span">
          <button type="submit" className="primary" disabled={busy}>{ask ? "Save anyway" : "Save meal"}</button>
          <button type="button" className="link-btn" onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </form>
  );
}
