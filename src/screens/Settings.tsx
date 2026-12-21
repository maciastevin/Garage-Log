import { LOCAL_LINE } from "../data/glossary";
import { Confirm } from "../components/Confirm";
import { DialogKeys } from "../components/DialogKeys";
import { formatDay, localDayOf, localToday } from "../engine/dates";
import { useEffect, useState } from "react";
import "./Settings.css";
import { applyTheme, readTheme, THEMES, type ThemeId } from "../lib/theme";
import { CloseIcon, PersonIcon } from "../components/Icons";
import { TargetsCalculator } from "../components/TargetsCalculator";
import { KG_PER_LB, type AppState, type Goal, type Settings as SettingsT, type Targets } from "../data/model";
import { GOAL_MEASURES, goalProgress } from "../engine/plan";
import { newId, useData } from "../data/store";
import { parseGarminCsv } from "../engine/garmin";
import { convertToTwoSet, readyForTwoSet } from "../engine/progression";
import type { Exercise, Movement } from "../engine/types";
import { mcpErrorText, SHEETS } from "../lib/mcp";
import { createSheet, requestSheetSync, useSheetStatus } from "../lib/sheetSync";
import { GARMIN_SERVER, requestGarminSync, useGarminStatus } from "../lib/garminSync";
import { saveFile } from "../lib/download";
import { formatNum, kgToLiftUnit, liftLabel, liftToKg } from "../lib/units";
import { macroGoalCheck } from "../engine/fuel";
import { logsToRows, SHEET_HEADER, toCsv } from "../engine/sheet";
import { DataCheckSection, ProblemsSection } from "../components/Health";
import { AboutSection } from "../components/Version";
import { Tags } from "../components/Brand";
import { bodyFatGoal, daysToGo, goalLine, goalTargetFromInput, goalTag, raceItem, raceProblem, racesHint, upcomingRaces } from "../engine/goals";
import { EasyModeSheet } from "../components/Coach";
import { easyModeLine, easyModeOn } from "../engine/readiness";

import { ScreenFlow, useLadder } from "../components/Foundation";
import { TestDay } from "../components/TestDay";
import { AREA_LABEL, PAIN_OK, PAIN_STOP, RETEST_DAYS, SCREEN_ITEMS, areaRungLine, foundationHint, retestScope } from "../engine/foundation";

export default function Settings({ onClose }: { onClose: () => void }) {
  const { state, actions, runtime } = useData();
  const s = state.settings;
  const ladderNow = useLadder(localToday());
  const [me, setMe] = useState<{ name: string; avatarUrl: string } | null>(null);

  useEffect(() => {
    runtime?.user?.me().then((m) => setMe({ name: m.name, avatarUrl: m.avatarUrl })).catch(() => {});
  }, [runtime]);

  const displayName = s.name || me?.name || "You";
  const cloud = runtime?.backend.mode === "cloud";

  return (
    <div className="overlay settings" role="dialog" aria-modal="true" aria-label="Settings">
        <DialogKeys onClose={onClose} />
      <header className="overlay-head">
        <h2>Settings</h2>
        <button className="icon-btn" onClick={onClose} aria-label="Close settings"><CloseIcon /></button>
      </header>
      <div className="overlay-body scroll">
        <article className="card profile">
          {me?.avatarUrl ? <img src={me.avatarUrl} alt="" className="avatar" /> : <span className="avatar placeholder"><PersonIcon /></span>}
          <div className="profile-text">
            <h2>{displayName}</h2>
            <p className="muted">
              {cloud ? "Synced: phone, laptop and Claude see the same data." : runtime?.localReason === "dev"
                ? "Local dev mode: data stays in this browser."
                : LOCAL_LINE}
            </p>
          </div>
        </article>

        <Group title="Profile and units" hint="Name, lb or kg, mi or km">
        <article className="card">
          <label className="set">
            <span>Display name</span>
            <input defaultValue={s.name ?? ""} placeholder={me?.name || "Your name"} onBlur={(e) => e.target.value !== (s.name ?? "") && actions.saveSettings({ name: e.target.value.trim() || undefined })} />
          </label>
          <div className="seg-row">
            <Segmented label="Weight (body and bar)" value={s.weightUnit} options={["lb", "kg"]} onChange={(v) => actions.saveSettings({ weightUnit: v as SettingsT["weightUnit"] })} />
            <Segmented label="Distance" value={s.distanceUnit} options={["mi", "km"]} onChange={(v) => actions.saveSettings({ distanceUnit: v as SettingsT["distanceUnit"] })} />
          </div>
          <p className="muted">Sets the unit for your body weight and the weights you lift.</p>
          <label className="set">
            <span>Height ({s.weightUnit === "kg" ? "cm" : "inches"})</span>
            <input
              inputMode="decimal"
              defaultValue={s.heightIn ? String(s.weightUnit === "kg" ? Math.round(s.heightIn * 2.54) : s.heightIn) : ""}
              placeholder={s.weightUnit === "kg" ? "180" : "71"}
              onBlur={(e) => {
                const v = parseFloat(e.target.value);
                const inches = Number.isFinite(v) && v > 0 ? Math.round((s.weightUnit === "kg" ? v / 2.54 : v) * 10) / 10 : undefined;
                if (inches !== s.heightIn) actions.saveSettings({ heightIn: inches });
              }}
            />
          </label>
          <p className="muted">For the muscle index (FFMI), the broad-jump target and the tape body-fat estimate.</p>
        </article>
        </Group>

        {/* Page review fix 1 (Dec 16): the goals that rank everything, and the races Season counts down to, second. */}
        <Group title="Goals and races" hint={racesHint(state.items, localToday())}>
          <GoalsSection />
          <RacesSection />
        </Group>

        <Group title="Foundation and testing" hint={foundationHint(ladderNow, localToday())}>
        <FoundationSettings />
        </Group>

        <Group title="Appearance" hint="Try the three new looks">
        <AppearanceSection />
        </Group>

        <Group title="Training" hint="Rest beep, run heart rate, lighter sessions, exercises">
        <article className="card">
          <label className="toggle">
            <input type="checkbox" checked={s.restSound} onChange={(e) => actions.saveSettings({ restSound: e.target.checked })} />
            Beep when rest is over (phones also vibrate)
          </label>
          {state.exercises.some((e) => e.state.method === "two-set") && (
            <label className="set">
              <span>2-Set Method: first Pull day of the cycle</span>
              <input type="date" value={s.cycleStart} onChange={(e) => e.target.value && actions.saveSettings({ cycleStart: e.target.value })} />
            </label>
          )}
          <label className="set">
            <span>Easy-run heart rate cap (bpm)</span>
            <input
              inputMode="numeric"
              defaultValue={s.easyHrCap ?? ""}
              placeholder="e.g. 145"
              onBlur={(e) => {
                const n = parseInt(e.target.value, 10);
                actions.saveSettings({ easyHrCap: n >= 90 && n <= 200 ? n : undefined });
              }}
            />
          </label>
          <p className="muted">Easy, long and zone 2 runs show this cap, and a run's average heart rate is checked against it. A common start: 180 minus your age, or a lab or Garmin zone 2 top.</p>
        </article>

        <EasyModeSection />
        <ExercisesSection />
        </Group>

        <Group title="Food and body" hint="Calories, protein, photo schedule, body fat goal">
          <TargetsSection />
        </Group>

        <Group title="Connections and backup" hint="Google Sheet, Garmin, backups, data check">
          <DriveSection />
          <GarminSection />
          <DataSection />
          <DataCheckSection />
          <ProblemsSection />
        </Group>

        <AboutSection />
        <p className="tagline">Show up · Log it · Get stronger</p>
      </div>
    </div>
  );
}

/** TD-3: which exercise to do instead when training in the garage (it keeps its own progression). */
/** Settings are grouped and closed by default, so the page is four lines, not eleven cards. */
function Group({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <details className="settings-group">
      <summary>
        <span className="settings-group-title">{title}</span>
        <span className="muted settings-group-hint">{hint}</span>
      </summary>
      <div className="settings-group-body">{children}</div>
    </details>
  );
}

function VariantPicker({ ex, onSave }: { ex: Exercise; onSave: (e: Exercise) => void }) {
  const { state } = useData();
  // Garage swaps: bodyweight lifts or ones named for the garage (no machines), and not something already used as a gym lift elsewhere.
  const others = state.exercises.filter(
    (x) => x.id !== ex.id && x.movement === ex.movement && (x.state.method === "bodyweight" || /garage/i.test(x.name)) && !x.variants?.garage
  );
  if (!others.length) return null;
  return (
    <label className="set">
      <span>In the garage, do instead</span>
      <select
        value={ex.variants?.garage ?? ""}
        onChange={(e) => onSave({ ...ex, variants: { ...ex.variants, garage: e.target.value || undefined } })}
      >
        <option value="">Same exercise</option>
        {others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    </label>
  );
}

/** ST-2: add, change and retire goals (PR-4 shows the active ones). */
function EasyModeSection() {
  const { state, actions } = useData();
  const today = localToday();
  const m = easyModeOn(state.settings, today);
  const [open, setOpen] = useState(false);
  return (
    <article className="card">
      <h2>Lighter sessions</h2>
      <p className="muted">For a sick day, labs, a niggle or a busy stretch: sessions stay on the plan but run lighter (2-Set lifts deload, Bodyweight sets get fewer reps), max tests wait and runs stay easy.</p>
      {m ? (
        <div className="actions">
          <p>{easyModeLine(m, today, formatDay(m.until, false))}</p>
          <button className="link-btn" onClick={() => actions.saveSettings({ easyMode: undefined })}>End now</button>
        </div>
      ) : open ? (
        <EasyModeSheet date={today} defaultDays={1} onClose={() => setOpen(false)} />
      ) : (
        <button onClick={() => setOpen(true)}>Start lighter sessions</button>
      )}
    </article>
  );
}

/** Races that feed Season's countdown (and the race chip on Today): one-day Race milestones in the plan. */
function RacesSection() {
  const { state, actions } = useData();
  const today = localToday();
  const races = upcomingRaces(state.items, today);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function add() {
    const problem = raceProblem(title, date, today);
    if (problem) return setErr(problem);
    setBusy(true);
    try {
      const r = raceItem(title, date, newId("race-"), new Date().toISOString());
      await actions.changePlan({ creates: [r] }, `Added race: ${r.title} (${formatDay(date, false)})`, true);
      setTitle("");
      setDate("");
      setErr(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="card">
      <h2>Races</h2>
      <p className="muted">The next race sets Season's countdown and the race chip on Today.</p>
      {races.length === 0 && <p className="muted">No races yet.</p>}
      <ul className="plain race-rows">
        {races.map((r) => (
          <li key={r.id} className="race-row">
            {removing === r.id ? (
              <Confirm
                compact
                question={`Remove ${r.title}?`}
                action="Remove"
                onConfirm={async () => { setRemoving(null); await actions.changePlan({ removes: [r.id] }, `Removed race: ${r.title}`, true); }}
                onKeep={() => setRemoving(null)}
              />
            ) : (
              <>
                <span className="race-what">
                  <strong>{r.title}</strong>
                  <span className="mono muted">{formatDay(r.start)} · {daysToGo(r.start, today)}</span>
                </span>
                <button className="link-btn" aria-label={`Remove ${r.title}`} onClick={() => setRemoving(r.id)}>Remove</button>
              </>
            )}
          </li>
        ))}
      </ul>
      <div className="grid-form">
        <label className="set">
          <span>Race</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Spartan Super" />
        </label>
        <label className="set">
          <span>Race day</span>
          <input type="date" value={date} min={today} onChange={(e) => setDate(e.target.value)} />
        </label>
        {err && <p className="error span">{err}</p>}
        <div className="actions span">
          <button disabled={busy} onClick={add}>Add race</button>
        </div>
      </div>
    </article>
  );
}

function GoalsSection() {
  const { state, actions } = useData();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [measure, setMeasure] = useState<Goal["measure"]>("pullups-max");
  const [target, setTarget] = useState("");
  const [date, setDate] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const today = localToday();

  async function add() {
    const typed = parseFloat(target);
    if (!title.trim() || !Number.isFinite(typed) || typed <= 0) return setErr("Name the goal and give it a target number.");
    const t = goalTargetFromInput(measure, typed, state.settings.weightUnit);
    const start = goalProgress({ id: "x", title, measure, target: t, status: "active" }, state.logs, state.exercises, today).current ?? undefined;
    await actions.saveGoal({ id: newId("g-"), title: title.trim(), measure, target: t, start, date: date || undefined, status: "active", createdAt: new Date().toISOString() });
    setAdding(false);
    setTitle("");
    setTarget("");
    setDate("");
    setErr(null);
  }

  // One body fat goal (page review, Dec 17): the dated goal from below, else the Food and body target.
  const bfGoal = bodyFatGoal(state.goals, state.settings.targets);
  const goals = [...state.goals].sort((a, b) => (a.status === "active" ? 0 : 1) - (b.status === "active" ? 0 : 1));
  return (
    <article className="card">
      <h2>Goals</h2>
      {/* H3: the four goals keep a fixed order; number goals sit under them. */}
      <p className="eyebrow">The four goals · fixed order</p>
      <ol className="fd-goals">
        <li><b>Pain free</b><span className="muted">Every area at 2/10 or less</span></li>
        <li><b>Healthy</b><span className="muted">Sleep, heart and joints you can keep</span></li>
        <li><b>Aesthetic</b><span className="muted">{bfGoal ? `${bfGoal.pct}% body fat, ` : ""}FFMI 20+</span></li>
        <li><b>Strong and fast</b><span className="muted">Every quality's test rising</span></li>
      </ol>
      <p className="muted">Your number goals sit under these: one number per goal, shown on Progress. None is worth a pain flare.</p>
      <ul className="plain goal-rows">
        {goals.map((g) => {
          // H3: tag, bar and the current value; a manual goal shows its numbers, never the option label.
          const { current, pct } = goalProgress(g, state.logs, state.exercises, today);
          const tag = goalTag(g.measure);
          return (
            <li key={g.id} className={g.status !== "active" ? "goal-row past" : "goal-row"}>
              <div className="goal-head">
                <strong>{g.title}</strong>
                {tag && <Tags qualities={tag.quality ? [tag.quality] : []} extra={tag.label ? [tag.label] : undefined} />}
              </div>
              {g.status === "active" && (
                <div className="meter-track" role="progressbar" aria-label={`${g.title} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                  <div className="meter-fill" style={{ width: `${pct}%` }} />
                </div>
              )}
              <p className="mono muted goal-line">{goalLine(g, current, state.settings.weightUnit)}{g.status !== "active" ? ` · ${g.status}` : ""}</p>
              {g.status === "active" ? (
                <div className="goal-actions">
                  {g.measure === "manual" && (
                    <label className="set goal-current">
                      <span>Current value</span>
                      <input
                        inputMode="decimal"
                        defaultValue={g.current ?? ""}
                        onBlur={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isFinite(v) && v !== g.current) actions.saveGoal({ ...g, current: v });
                        }}
                      />
                    </label>
                  )}
                  <button onClick={() => actions.saveGoal({ ...g, status: "done" })}>Done</button>
                  <button className="link-btn" onClick={() => actions.saveGoal({ ...g, status: "retired" })}>Retire</button>
                </div>
              ) : (
                <button className="link-btn" onClick={() => actions.saveGoal({ ...g, status: "active" })}>Reactivate</button>
              )}
            </li>
          );
        })}
      </ul>
      {adding ? (
        <div className="grid-form">
          <label className="set span">
            <span>Goal</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. 15 strict pull-ups" />
          </label>
          <label className="set">
            <span>Measure</span>
            <select value={measure} onChange={(e) => setMeasure(e.target.value as Goal["measure"])}>
              {GOAL_MEASURES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
          <label className="set">
            <span>{measure === "weight" ? `Target (${state.settings.weightUnit})` : "Target"}</span>
            <input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
          </label>
          <label className="set">
            <span>By (optional)</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          {err && <p className="error span">{err}</p>}
          <div className="actions span">
            <button className="primary" onClick={add}>Save goal</button>
            <button className="link-btn" onClick={() => setAdding(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="actions"><button onClick={() => setAdding(true)}>Add goal</button></div>
      )}
    </article>
  );
}

/** ST-1: targets Claude sets at the weekly review; editable here. Body weights in the user's unit. */
function TargetsSection() {
  const { state, actions } = useData();
  const s = state.settings;
  const t = s.targets ?? {};
  const kgUnit = s.weightUnit === "kg";
  const toUnit = (lb?: number) => (lb == null ? "" : String(kgUnit ? Math.round(lb * KG_PER_LB * 10) / 10 : lb));
  const fromUnit = (v: number) => Math.round((kgUnit ? v / KG_PER_LB : v) * 10) / 10;

  function save(key: keyof Targets, raw: string, conv?: (n: number) => number) {
    const n = parseFloat(raw);
    const v = raw.trim() && Number.isFinite(n) && n > 0 ? (conv ? conv(n) : Math.round(n * 10) / 10) : undefined;
    if (v === t[key]) return;
    actions.saveSettings({ targets: { ...t, [key]: v } });
  }

  const field = (label: string, key: keyof Targets, value: string | number | undefined, conv?: (n: number) => number) => (
    <label className="set">
      <span>{label}</span>
      <input inputMode="decimal" defaultValue={value ?? ""} key={String(value ?? "")} onBlur={(e) => save(key, e.target.value, conv)} />
    </label>
  );

  const [calc, setCalc] = useState(false);
  // A body fat goal in Goals and races is the one goal; this field then shows it instead of a second number.
  const bf = bodyFatGoal(state.goals, t);
  const bfFromGoal = bf?.from === "goal" ? bf : null;
  return (
    <article className="card">
      <h2>Targets</h2>
      <p className="muted">Claude sets these at your weekly review. Change them any time, or work them out from your body fat goal. Leave carbs or fat blank to just track them.</p>
      {(() => {
        // Macros that add up to more than the calorie goal can't all be hit; say so instead of blocking.
        const c = macroGoalCheck(t);
        return c?.over ? (
          <p className="warn-text">Protein, carbs and fat add up to {formatNum(c.kcal)} kcal, more than your {formatNum(t.kcal!)} kcal goal.</p>
        ) : null;
      })()}
      <button className="calc-open" onClick={() => setCalc(true)}>Work out my targets</button>
      {calc && <TargetsCalculator onClose={() => setCalc(false)} />}
      <div className="grid-form">
        {field("Calories / day", "kcal", t.kcal)}
        {field("Protein (g) / day", "proteinG", t.proteinG)}
        {field("Carbs (g) / day", "carbsG", t.carbsG)}
        {field("Fat (g) / day", "fatG", t.fatG)}
        {field("Photos every (days)", "photoEveryDays", t.photoEveryDays ?? 14)}
        {bfFromGoal ? (
          <div className="set">
            <span>Body fat goal (%)</span>
            <p className="mono bf-from-goal">{bfFromGoal.pct}%{bfFromGoal.date ? ` by ${formatDay(bfFromGoal.date, false)}` : ""} · set in Goals and races</p>
          </div>
        ) : (
          field("Body fat goal (%)", "bodyFatPct", t.bodyFatPct)
        )}
        {field(`Weight goal (${s.weightUnit})`, "weightLb", toUnit(t.weightLb), fromUnit)}
      </div>
    </article>
  );
}

/** Appearance trial (DESIGN.md §10): saved on this device only, so each phone can try a different look. */
function AppearanceSection() {
  const [theme, setTheme] = useState<ThemeId>(() => readTheme());
  const name = (id: ThemeId) => THEMES.find((t) => t.id === id)!.name;
  return (
    <article className="card">
      <Segmented
        label="Look"
        value={name(theme)}
        options={THEMES.map((t) => t.name)}
        onChange={(v) => {
          const id = THEMES.find((t) => t.name === v)!.id;
          applyTheme(id);
          setTheme(id);
        }}
      />
      <p className="muted">A trial of three looks from the redesign mock-ups. Only colours, type and corners change. Saved on this phone.</p>
    </article>
  );
}

function Segmented({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      <span className="muted">{label}</span>
      <div>
        {options.map((o) => (
          <button key={o} className={o === value ? "on" : ""} aria-pressed={o === value} onClick={() => onChange(o)}>{o}</button>
        ))}
      </div>
    </div>
  );
}

function ExercisesSection() {
  const { state, actions } = useData();
  const pull = state.exercises.find((e) => e.isPullup);
  const dip = state.exercises.find((e) => e.id === "dips") ?? state.exercises.find((e) => /dip/i.test(e.name));
  const maxOf = (e?: Exercise) => (e?.state.method === "bodyweight" ? e.state.testedMax : null);
  const unlocked = readyForTwoSet(maxOf(pull), maxOf(dip));
  const [name, setName] = useState("");
  const [movement, setMovement] = useState<Movement>("pull");

  return (
    <article className="card">
      <h2>Exercises and level</h2>
      <p className="muted">
        Max so far: pull-ups {maxOf(pull) ?? "not tested"}, dips {maxOf(dip) ?? "not tested"}.{" "}
        {unlocked ? "2-Set Method unlocked." : "2-Set unlocks at 15 pull-ups and 20 dips."}
      </p>
      {state.exercises.map((ex) => (
        <ExerciseRow key={ex.id} ex={ex} unlocked={unlocked} />
      ))}
      <form
        className="actions"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          actions.saveExercise({
            id: newId("x-"),
            name: name.trim(),
            movement,
            state: { method: "bodyweight", variation: name.trim(), testedMax: null, repsPerSet: null, needsRetest: false },
          });
          setName("");
        }}
      >
        <input aria-label="New exercise name" placeholder="Add exercise, e.g. Pike push-up" value={name} onChange={(e) => setName(e.target.value)} />
        <select value={movement} onChange={(e) => setMovement(e.target.value as Movement)} aria-label="Movement">
          <option value="pull">Pull</option>
          <option value="push">Push</option>
          <option value="legs">Legs</option>
        </select>
        <button type="submit">Add</button>
      </form>
    </article>
  );
}

/** 2-Set jump choices. The stored value always has an option, so the select never shows (or saves) a different one. */
// Labelled in the user's unit first; stored in kg.
const INCREMENTS: { value: number; lb: string; kg: string }[] = [
  { value: 2.27, lb: "+5 lb", kg: "+2.27 kg (5 lb)" },
  { value: 4.54, lb: "+10 lb", kg: "+4.54 kg (10 lb)" },
  { value: 2.5, lb: "+5.5 lb (2.5 kg)", kg: "+2.5 kg" },
  { value: 5, lb: "+11 lb (5 kg)", kg: "+5 kg" },
];
function incrementOptions(current: number, unit: "lb" | "kg"): { value: number; label: string }[] {
  const list = (unit === "lb" ? INCREMENTS : [...INCREMENTS].reverse()).map((o) => ({ value: o.value, label: o[unit] }));
  return list.some((o) => String(o.value) === String(current))
    ? list
    : [...list, { value: current, label: unit === "lb" ? `+${Math.round((current / 0.45359237) * 10) / 10} lb` : `+${current} kg` }];
}

function ExerciseRow({ ex, unlocked }: { ex: Exercise; unlocked: boolean }) {
  const { state, actions } = useData();
  const unit = state.settings.weightUnit;
  const [open, setOpen] = useState(false);
  const [startKg, setStartKg] = useState("0");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmSwitch, setConfirmSwitch] = useState(false);
  const s = ex.state;
  const save = (next: Exercise) => actions.saveExercise(next);

  return (
    <div className="ex-row">
      <button className="ex-summary" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span>{ex.name}</span>
        <span className="muted">
          {s.method === "bodyweight" ? `${s.variation} · ${s.repsPerSet != null ? `4 × ${s.repsPerSet}` : "not tested"}` : `2-Set · ${s.weightKg != null ? liftLabel(s.weightKg, unit) : "find your weight"}`}
        </span>
      </button>
      {open && (
        <div className="ex-edit">
          <label className="set">
            <span>Name</span>
            <input defaultValue={ex.name} onBlur={(e) => e.target.value.trim() && e.target.value !== ex.name && save({ ...ex, name: e.target.value.trim() })} />
          </label>
          <VariantPicker ex={ex} onSave={save} />
          {s.method === "bodyweight" ? (
            <>
              <label className="set">
                <span>Variation</span>
                <input defaultValue={s.variation} onBlur={(e) => e.target.value !== s.variation && save({ ...ex, state: { ...s, variation: e.target.value } })} />
              </label>
              <label className="set">
                <span>Working reps per set (override)</span>
                <input
                  inputMode="numeric"
                  defaultValue={s.repsPerSet ?? ""}
                  onBlur={(e) => {
                    const n = parseInt(e.target.value, 10);
                    if (Number.isFinite(n) && n !== s.repsPerSet) save({ ...ex, state: { ...s, repsPerSet: Math.max(1, Math.min(15, n)), testedMax: s.testedMax ?? n * 2 } });
                  }}
                />
              </label>
              {confirmSwitch ? (
                <div className="confirm-inline" role="alertdialog" aria-label={`Switch ${ex.name} to 2-Set?`}>
                  <p>
                    Switch {ex.name} to the 2-Set Method? From the next session it's 2 heavy sets with added weight instead of 4 bodyweight sets
                    {!unlocked ? ". The program suggests waiting until you can do 15 pull-ups and 20 dips" : ""}. You can switch back here.
                  </p>
                  <div className="actions">
                    <button onClick={() => { save(convertToTwoSet(ex, Math.max(0, liftToKg(parseFloat(startKg) || 0, unit)))); setConfirmSwitch(false); }}>Switch</button>
                    <button onClick={() => setConfirmSwitch(false)}>Keep</button>
                  </div>
                </div>
              ) : (
                <div className="actions">
                  <label className="set inline">
                    <span>Start 2-Set at ({unit} added)</span>
                    <input inputMode="decimal" value={startKg} onChange={(e) => setStartKg(e.target.value)} />
                  </label>
                  <button onClick={() => setConfirmSwitch(true)}>Switch to 2-Set…</button>
                </div>
              )}
              {!unlocked && <p className="muted">The program suggests switching once you can do 15 pull-ups and 20 dips. You can switch earlier.</p>}
            </>
          ) : (
            <>
              <label className="set">
                <span>Working weight ({unit})</span>
                <input
                  key={unit}
                  inputMode="decimal"
                  defaultValue={s.weightKg != null ? kgToLiftUnit(s.weightKg, unit) : ""}
                  placeholder="Not set yet"
                  onBlur={(e) => {
                    const n = parseFloat(e.target.value);
                    if (!Number.isFinite(n) || n <= 0) return;
                    if (s.weightKg != null && n === kgToLiftUnit(s.weightKg, unit)) return;
                    save({ ...ex, state: { ...s, weightKg: Math.round(liftToKg(n, unit) * 100) / 100 } });
                  }}
                />
              </label>
              <label className="set">
                <span>Jump when both targets are hit</span>
                <select value={String(s.incrementKg)} onChange={(e) => save({ ...ex, state: { ...s, incrementKg: parseFloat(e.target.value) } })}>
                  {incrementOptions(s.incrementKg, unit).map((o) => (
                    <option key={o.value} value={String(o.value)}>{o.label}</option>
                  ))}
                </select>
              </label>
            </>
          )}
          <label className="set">
            <span>Movement</span>
            <select value={ex.movement} onChange={(e) => save({ ...ex, movement: e.target.value as Movement })}>
              <option value="pull">Pull</option>
              <option value="push">Push</option>
              <option value="legs">Legs</option>
            </select>
          </label>
          <div className="actions">
            {confirmDelete ? (
              <Confirm question={`Delete ${ex.name}? Its logs stay in Log.`} action={`Delete ${ex.name}`} onConfirm={() => actions.removeExercise(ex.id)} onKeep={() => setConfirmDelete(false)} />
            ) : (
              <button className="link-btn danger-link" onClick={() => setConfirmDelete(true)}>Delete exercise</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** GL-10: two-way Google Sheet backup of the plan and the log. */
function DriveSection() {
  const { state, actions, runtime } = useData();
  const st = useSheetStatus();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const sheet = state.settings.sheet;
  const available = !!runtime?.mcp;

  async function create() {
    if (!runtime?.mcp) return;
    setBusy(true);
    setErr(null);
    try {
      const made = await createSheet(runtime.mcp);
      await actions.saveSettings({ sheet: made }); // the sync hook fills it right away
    } catch (e) {
      setErr(mcpErrorText(e, (e as { server?: string })?.server ?? SHEETS));
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="card">
      <h2>Google Sheet backup</h2>
      <p className="muted">
        A copy of your plan and log in a Google Sheet (tabs Plan, Log, Body, Fuel), so you can keep training if Claude or the app is down.
        The app writes every change to it. Rows you add or edit in the sheet come into the app the next time it opens.
      </p>
      {sheet ? (
        <>
          {sheet.url.startsWith("https://") && <p><a href={sheet.url} target="_blank" rel="noreferrer">Open the Garage Log sheet</a></p>}
          <p className="mono muted">
            {st.state === "syncing" ? "Syncing…" : sheet.lastSyncAt ? `Last synced ${formatDay(localDayOf(sheet.lastSyncAt))}, ${new Date(sheet.lastSyncAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` : "Not synced yet"}
            {st.state === "ok" && (st.lastAdded || st.lastEdited) ? ` · from the sheet: ${st.lastAdded ?? 0} new, ${st.lastEdited ?? 0} edited` : ""}
          </p>
          <p className="muted">
            In the sheet: add a row with no id to add an entry. Edit dates, titles, status, notes, weigh-ins and meals freely. Lift sets are read-only there, and deleting a row doesn't delete anything in the app.
          </p>
          {available && (
            <div className="actions">
              <button onClick={() => requestSheetSync()} disabled={st.state === "syncing"}>Sync now</button>
              <button className="link-btn" onClick={() => actions.saveSettings({ sheet: undefined })}>Stop using this sheet</button>
            </div>
          )}
          {st.message && <p className={st.state === "error" ? "error" : "muted"}>{st.message}</p>}
        </>
      ) : available ? (
        <div className="actions">
          <button onClick={create} disabled={busy}>{busy ? "Creating…" : "Create the sheet"}</button>
        </div>
      ) : (
        <p className="muted">Open Garage Log inside Claude to use Google Sheets.</p>
      )}
      {err && <p className="error">{err}</p>}
    </article>
  );
}

function GarminAuto() {
  const { runtime, state } = useData();
  const st = useGarminStatus();
  const when = st.lastSyncAt ? new Date(st.lastSyncAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : null;
  return (
    <>
      <p>
        <b>Automatic:</b> runs come in from the <b>{GARMIN_SERVER}</b> connector when the app opens and every 3 minutes
        while it's open. Set it up once in claude.ai → Settings → Connectors.
      </p>
      {!runtime?.mcp ? (
        <p className="muted">Automatic sync only works when Garage Log is opened inside Claude.</p>
      ) : (
        <div className="actions">
          <button onClick={() => void requestGarminSync()} disabled={st.state === "syncing"}>
            {st.state === "syncing" ? "Syncing…" : "Sync now"}
          </button>
          {st.state === "ok" && (
            <span className="muted">
              Synced {when}
              {st.lastAdded ? ` · ${st.lastAdded} new` : ""}
            </span>
          )}
        </div>
      )}
      {(st.state === "not-connected" || st.state === "error") && st.message && <p className="error">{st.message}</p>}
      {st.state === "ok" && st.message && <p className="muted">{st.message}</p>}
      {state.recovery.length > 0 && (
        <p className="mono muted">Sleep and HRV: last reading {[...state.recovery].sort((a, b) => b.date.localeCompare(a.date))[0].date}</p>
      )}
    </>
  );
}

function GarminSection() {
  const { state, actions } = useData();
  const [unit, setUnit] = useState<"mi" | "km">(state.settings.distanceUnit);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const garminRuns = state.logs.filter((l) => l.source === "garmin").length;

  return (
    <article className="card">
      <h2>Garmin</h2>
      <GarminAuto />
      <p>
        <b>Manual:</b> in Garmin Connect on the web, open Activities → All Activities → Export CSV, then import the file here.
      </p>
      <div className="actions">
        <div className="segmented" role="group" aria-label="Export units">
          <span className="muted">File units</span>
          <div>
            {(["mi", "km"] as const).map((u) => (
              <button key={u} className={u === unit ? "on" : ""} aria-pressed={u === unit} onClick={() => setUnit(u)}>{u}</button>
            ))}
          </div>
        </div>
        <label className="button">
          Import Garmin CSV
          <input
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              setErr(null);
              setMsg(null);
              try {
                const runs = parseGarminCsv(await file.text(), unit);
                const added = await actions.addLogs(runs);
                setMsg(runs.length ? `Found ${runs.length} runs, added ${added} new.` : "No runs found in that file.");
              } catch (x) {
                setErr(x instanceof Error ? x.message : "Couldn't read that file.");
              }
            }}
          />
        </label>
      </div>
      {garminRuns > 0 && <p className="muted">{garminRuns} runs from Garmin so far.</p>}
      {msg && <p className="saved">{msg}</p>}
      {err && <p className="error">{err}</p>}
    </article>
  );
}

function DataSection() {
  const { state, actions, runtime } = useData();
  const cloud = runtime?.backend.mode === "cloud";
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <article className="card">
      <h2>Backup</h2>
      <p className="muted">{state.logs.length} logs, {state.items.length} plan items, {state.exercises.length} exercises.</p>
      <div className="actions">
        <button
          onClick={async () => {
            const day = localToday();
            setMsg(await saveFile(`garage-log-backup-${day}.json`, JSON.stringify({ version: 2, ...state }, null, 2), "application/json"));
          }}
        >
          Download backup
        </button>
        <button
          onClick={async () => {
            const day = localToday();
            setMsg(await saveFile(`garage-log-${day}.csv`, toCsv([SHEET_HEADER, ...logsToRows(state.logs, state.settings.weightUnit)]), "text/csv"));
          }}
        >
          Download log (CSV)
        </button>
        <label className="button">
          Restore from backup
          <input
            type="file"
            accept="application/json"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              let parsed: Partial<AppState> & { version?: number };
              try {
                parsed = JSON.parse(await file.text());
                if (parsed.version !== 2) throw new Error("Not a Garage Log backup");
              } catch {
                setMsg("That file isn't a Garage Log backup.");
                return;
              }
              try {
                const added = await actions.replaceAll(parsed);
                setMsg(added ? `Restored ${added} record${added === 1 ? "" : "s"} that were missing. Everything already here was kept as it is.` : "Nothing to restore: everything in the backup is already here.");
              } catch {
                setMsg("Restore stopped partway: couldn't save. Check your connection and try again; it picks up where it left off.");
              }
            }}
          />
        </label>
      </div>
      {msg && <p className="muted">{msg}</p>}
      <p className="muted">
        {!cloud
          ? "Automatic Google Drive backups run only when Garage Log is open in Claude. Here, use Download backup."
          : state.settings.backup?.lastAt
          ? `Automatic backup to Google Drive ("Garage Log Backups") weekly; last on ${new Date(state.settings.backup.lastAt).toLocaleDateString([], { month: "short", day: "numeric" })}.`
          : "An automatic backup goes to Google Drive (\"Garage Log Backups\") once a week."}
        {state.settings.backup?.error ? ` Last try failed: ${state.settings.backup.error}` : ""}
      </p>
    </article>
  );
}

/** E3: how the foundation screen and testing run (rules from the engine, not editable yet). */
function FoundationSettings() {
  const { state, actions } = useData();
  const today = localToday();
  const l = useLadder(today);
  const [open, setOpen] = useState<null | "screen" | "retest" | "tests">(null);
  // Page review (Dec 18), Settings fix 1: where each area stands, and the same retest Today offers.
  const due = l.complete && !!l.nextRetest && l.nextRetest <= today;
  return (
    <article className="card">
      {l.screened && (
        <>
          <ul className="fd-settings fd-where" aria-label="Where you stand">
            {l.areas.map((a) => <li key={a.area} className={a.retestOn && a.retestOn <= today ? "due" : undefined}>{areaRungLine(a, today)}</li>)}
          </ul>
          {due && <button className="primary" onClick={() => setOpen("retest")}>Retest now · {retestScope(l, state.settings.passMarks)}</button>}
        </>
      )}
      <ul className="fd-settings">
        <li>Foundation screen at the start of each block and after any injury: 13 checks scored 0, 1 or 3.</li>
        <li>A check below 3 puts its area at Correct; retest it {RETEST_DAYS} days after the area's latest look (a scored check or a pain rating).</li>
        <li>Pain above {PAIN_OK}/10 on the map puts that area at Correct; above {PAIN_STOP}/10 in a lift stops the lift.</li>
        <li>Pain above {PAIN_STOP}/10 after a session makes the next session that loads that area lighter.</li>
        <li>A retest starts from your current pain map; rating a spot 0 clears it.</li>
        <li>Test week: one test per quality over 3 days. Headline tests every block, the full battery twice a year.</li>
      </ul>
      <p className="muted">{l.screened ? `Last screen ${formatDay(l.lastOn!, false)} · ${l.totals.score}/${l.totals.max}.` : "No screen yet."} Pass marks are Garage Log's starting bars; Claude tunes them in the Training Philosophy doc as your data comes in.</p>
      <details className="pass-marks">
        <summary>Pass marks for each check</summary>
        <p className="muted">What a 3 (clean) looks like. Change one and the screen and retests use it from then on; Claude updates the Training Philosophy doc to match.</p>
        {SCREEN_ITEMS.map((i) => {
          const mine = state.settings.passMarks?.[i.id]?.pass;
          return (
            <label key={i.id} className="set pass-mark">
              <span>{i.name} <span className="muted">· {AREA_LABEL[i.area]}</span></span>
              <input
                aria-label={`${i.name} pass mark`}
                defaultValue={mine ?? i.pass}
                key={mine ?? "default"}
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  const next = { ...(state.settings.passMarks ?? {}) };
                  if (!v || v === i.pass) delete next[i.id];
                  else next[i.id] = { ...next[i.id], pass: v };
                  if ((next[i.id]?.pass ?? "") === (mine ?? "")) return;
                  void actions.saveSettings({ passMarks: next });
                  void actions.addRequest(`Pass mark changed in the app: ${i.name} → "${v || i.pass}" (default "${i.pass}"). Update the Training Philosophy doc's foundation screen table to match.`);
                }}
              />
              {mine && <button type="button" className="link-btn" onClick={() => {
                const next = { ...(state.settings.passMarks ?? {}) };
                delete next[i.id];
                void actions.saveSettings({ passMarks: next });
              }}>Use the default</button>}
            </label>
          );
        })}
      </details>
      <div className="actions">
        <button onClick={() => setOpen("screen")}>{l.screened ? "Redo the screen" : "Start the screen"}</button>
        <button onClick={() => setOpen("tests")}>Test day</button>
      </div>
      {open === "screen" && <ScreenFlow today={today} onClose={() => setOpen(null)} />}
      {open === "retest" && <ScreenFlow today={today} retest onClose={() => setOpen(null)} />}
      {open === "tests" && <TestDay today={today} onClose={() => setOpen(null)} />}
    </article>
  );
}
