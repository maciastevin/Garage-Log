import { useEffect, useMemo, useState } from "react";
import { CameraIcon, ChevronLeft, ChevronRight, CloseIcon } from "../components/Icons";
import { ClaudeLabel } from "../components/Brand";
import { CameraSheet } from "../components/Camera";
import { MEAL_PROMPT, parseMealEstimate, type MealEstimate } from "../engine/photos";
import { shrinkImage } from "../lib/photos";
import type { LogEntry } from "../data/model";
import { useData } from "../data/store";
import { dailyReadings, latestAverage } from "../engine/body";
import { addDays, formatDay, localToday } from "../engine/dates";
import { averageIntake, dayTotals, mealFields, mealsOn, rankFoods, yesterdaysSlots } from "../engine/fuel";
import { showWeight } from "../lib/units";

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
          {value.toLocaleString()}
          {target ? ` / ${target.toLocaleString()}` : ""} {unit}
        </span>
      </div>
      {target ? (
        <div className="meter-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={target} aria-valuenow={value}>
          <div className={value > target * 1.05 ? "meter-fill over" : "meter-fill"} style={{ width: `${pct}%` }} />
        </div>
      ) : null}
      {left != null && <p className="mono muted" style={{ margin: "4px 0 0" }}>{left >= 0 ? `${left.toLocaleString()} ${unit} left` : `${(-left).toLocaleString()} ${unit} over`}</p>}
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
  const wWeekAgo = latestAverage(weights.filter((r) => r.date <= addDays(today, -7)));
  const [adding, setAdding] = useState(false);
  const [prefill, setPrefill] = useState<MealEstimate | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [estimate, setEstimate] = useState<MealEstimate | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  const [shooting, setShooting] = useState(false);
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

  async function quick(key: string, fn: () => Promise<void>) {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  }

  return (
    <section>
      <p className="eyebrow">{date === today ? formatDay(date) : date < today ? `${formatDay(date)} · past day` : formatDay(date)}</p>
      <h1>Fuel</h1>
      <div className="date-arrows" style={{ marginTop: -4 }}>
        <button className="icon-btn" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day"><ChevronLeft /></button>
        <button className="icon-btn" onClick={() => setDate(addDays(date, 1))} aria-label="Next day" disabled={date >= today}><ChevronRight /></button>
        {date !== today && <button className="link-btn" onClick={() => setDate(today)}>Back to today</button>}
      </div>

      <article className="card">
        <IntakeBar label="Calories" value={totals.kcal} target={targets.kcal} unit="kcal" />
        <IntakeBar label="Protein" value={totals.proteinG} target={targets.proteinG} unit="g" />
        {(totals.carbsG > 0 || totals.fatG > 0) && (
          <p className="mono muted">Carbs {totals.carbsG} g · fat {totals.fatG} g</p>
        )}
        {!targets.kcal && <p className="muted">No targets yet. Claude sets them at your weekly review, or set your own in Settings → Targets.</p>}
        {!adding && !estimate && (
          <div className="actions">
            <button className="primary go" onClick={() => { setPrefill(null); setAdding(true); }}>Add meal</button>
            {sample && (
              <button onClick={() => setShooting(true)} disabled={estimating} aria-label="Estimate a meal from a photo">
                <CameraIcon /> {estimating ? "Claude is looking…" : "Photo"}
              </button>
            )}
          </div>
        )}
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
      </article>

      {estimate && (
        <article className="card claude">
          <ClaudeLabel>Claude estimate</ClaudeLabel>
          <h2 style={{ fontSize: "1.4rem", marginTop: 8 }}>{estimate.name}</h2>
          <p className="mono">
            {estimate.kcal} kcal · {estimate.proteinG} g protein
            {estimate.carbsG != null ? ` · ${estimate.carbsG} g carbs` : ""}
            {estimate.fatG != null ? ` · ${estimate.fatG} g fat` : ""}
          </p>
          {estimate.confidence && <p className="muted">Confidence: {estimate.confidence}. Photos miss oil, sauces and portion depth; edit if you know better.</p>}
          <div className="actions">
            <button
              className="primary"
              onClick={async () => {
                await actions.logMeal({ date, title: estimate.name, kcal: estimate.kcal, proteinG: estimate.proteinG, carbsG: estimate.carbsG, fatG: estimate.fatG, time: date === today ? nowTime() : undefined, estimate: { by: "claude", status: "confirmed" } });
                setEstimate(null);
              }}
            >
              Confirm
            </button>
            <button onClick={() => { setPrefill(estimate); setEstimate(null); setAdding(true); }}>Edit</button>
            <button className="link-btn" onClick={() => setEstimate(null)}>Discard</button>
          </div>
        </article>
      )}

      {adding && (
        <MealForm
          prefill={prefill}
          onCancel={() => setAdding(false)}
          onSave={async (m, saveAs) => {
            await actions.logMeal({ date, ...m, estimate: prefill ? { by: "claude", status: "confirmed" } : undefined }, { saveAs });
            setAdding(false);
            setPrefill(null);
          }}
        />
      )}

      {yesterday.length > 0 && (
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
                <span className="mono">{g.kcal} kcal · {g.proteinG} g</span>
              </button>
            ))}
          </div>
        </article>
      )}

      {foods.length > 0 && (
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

      <article className="card">
        <h3 className="sub" style={{ marginTop: 0 }}>{date === today ? "Today's meals" : "Meals"}</h3>
        {meals.length === 0 ? (
          <p className="muted">Nothing logged{date === today ? " yet" : ""}.</p>
        ) : (
          <ul className="meals">
            {meals.map((m) => (
              <MealRow key={m.id} meal={m} onDelete={() => actions.removeLog(m.id)} />
            ))}
          </ul>
        )}
      </article>

      <article className="card">
        <h3 className="sub" style={{ marginTop: 0 }}>Last 7 days</h3>
        <div className="tiles two">
          <div className="tile">
            <span className="tile-num">{avg ? avg.kcal.toLocaleString() : "–"}</span>
            <span className="tile-label">kcal / day · avg{avg && avg.daysLogged < 7 ? ` of ${avg.daysLogged} logged` : ""}</span>
          </div>
          <div className="tile">
            <span className="tile-num">{avg ? avg.proteinG : "–"}</span>
            <span className="tile-label">g protein / day</span>
          </div>
          <div className="tile">
            <span className="tile-num">{wNow ? showWeight(wNow.value, state.settings) : "–"}</span>
            <span className="tile-label">weight · 7-day avg</span>
          </div>
          <div className="tile">
            <span className="tile-num">
              {wNow && wWeekAgo ? `${wNow.value - wWeekAgo.value > 0 ? "+" : ""}${showWeight(Math.round((wNow.value - wWeekAgo.value) * 10) / 10, state.settings)}` : "–"}
            </span>
            <span className="tile-label">vs a week ago</span>
          </div>
        </div>
        <p className="muted">Eating and the weight trend side by side: if the average isn't moving the way you want after two weeks, adjust calories.</p>
      </article>
    </section>
  );
}

function MealRow({ meal, onDelete }: { meal: LogEntry; onDelete: () => void }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <li className="meal">
      <span className="mono muted meal-time">{meal.time ?? ""}</span>
      <span className="meal-main">
        <span className="meal-name">{meal.title}</span>
        <span className="mono muted meal-macros">{meal.kcal ?? 0} kcal · {meal.proteinG ?? 0} g protein</span>
      </span>
      {confirm ? (
        <span className="actions" style={{ margin: 0 }}>
          <button className="danger" onClick={onDelete}>Delete</button>
          <button onClick={() => setConfirm(false)}>Keep</button>
        </span>
      ) : (
        <button className="icon-btn" aria-label={`Delete ${meal.title}`} onClick={() => setConfirm(true)}><CloseIcon /></button>
      )}
    </li>
  );
}

/** FU-2: name, calories, protein (carbs and fat optional), time. */
function MealForm({
  onSave,
  onCancel,
  prefill,
}: {
  prefill?: MealEstimate | null;
  onSave: (m: { title: string; kcal: number; proteinG: number; carbsG?: number; fatG?: number; time?: string }, saveAs: boolean) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(prefill?.name ?? "");
  const [kcal, setKcal] = useState(prefill ? String(prefill.kcal) : "");
  const [protein, setProtein] = useState(prefill ? String(prefill.proteinG) : "");
  const [carbs, setCarbs] = useState(prefill?.carbsG != null ? String(prefill.carbsG) : "");
  const [fat, setFat] = useState(prefill?.fatG != null ? String(prefill.fatG) : "");
  const [time, setTime] = useState(nowTime());
  const [save, setSave] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const n = (v: string) => {
    const x = parseFloat(v);
    return v.trim() && Number.isFinite(x) && x >= 0 ? Math.round(x) : undefined;
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const k = n(kcal);
    if (!name.trim()) return setErr("Name the meal.");
    if (k == null) return setErr("Enter the calories.");
    setErr(null);
    setBusy(true);
    try {
      await onSave({ title: name.trim(), kcal: k, proteinG: n(protein) ?? 0, carbsG: n(carbs), fatG: n(fat), time: time || undefined }, save);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2 style={{ fontSize: "1.4rem" }}>Add meal</h2>
      <div className="grid-form meal-form">
        <label className="set span">
          <span>What you ate</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Chicken rice bowl" autoFocus />
        </label>
        <label className="set">
          <span>Calories</span>
          <input inputMode="numeric" value={kcal} onChange={(e) => setKcal(e.target.value)} />
        </label>
        <label className="set">
          <span>Protein (g)</span>
          <input inputMode="numeric" value={protein} onChange={(e) => setProtein(e.target.value)} />
        </label>
        <label className="set">
          <span>Time</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <label className="set">
          <span>Carbs (g)</span>
          <input inputMode="numeric" value={carbs} onChange={(e) => setCarbs(e.target.value)} placeholder="optional" />
        </label>
        <label className="set">
          <span>Fat (g)</span>
          <input inputMode="numeric" value={fat} onChange={(e) => setFat(e.target.value)} placeholder="optional" />
        </label>
        <label className="toggle span">
          <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} /> Save to my foods for one-tap logging
        </label>
        {err && <p className="error span">{err}</p>}
        <div className="actions span">
          <button type="submit" className="primary" disabled={busy}>Save meal</button>
          <button type="button" className="link-btn" onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </form>
  );
}
