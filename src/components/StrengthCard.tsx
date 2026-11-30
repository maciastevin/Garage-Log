import { useState } from "react";
import { Tags } from "./Brand";
import { exerciseQualities } from "../engine/qualities";
import { HowLink } from "./HowLink";
import { BW_REP_CAP, findHeavyWarning, findRepsWarning, prescribe, testInstruction } from "../engine/progression";
import type { Exercise, Prescription, SessionKind, SetResult } from "../engine/types";
import { isEmptyFind } from "../engine/session";
import { kgToLiftUnit, liftToKg, planLiftLabel } from "../lib/units";
import { GuidedWorkout } from "./GuidedWorkout";

/** The prescription for an exercise, forcing a max test in a test session. */
export function prescriptionFor(ex: Exercise, forceTest: boolean): Prescription {
  if (forceTest && ex.state.method === "bodyweight") {
    return {
      kind: "test",
      instruction: testInstruction(ex.state.variation),
    };
  }
  return prescribe(ex);
}

export function StrengthCard({
  exercise,
  forceTest,
  sound,
  unit = "lb",
  loggedToday,
  nextDay,
  todayLog,
  onSave,
  emphasize = true,
}: {
  /** Amber start button only when this is the screen's one next action. */
  emphasize?: boolean;
  exercise: Exercise;
  forceTest: boolean;
  sound: boolean;
  unit?: "lb" | "kg";
  /** Today's latest log for this lift, as a short line; when set the card shows a done state. */
  loggedToday: string | null;
  /** Label for the next session with this lift, e.g. "Next Legs day (Mon Dec 7)". */
  nextDay?: string;
  /** Today's latest log for this lift; a find log can be fixed ("Fix weight"), which replaces it. */
  todayLog?: { id: string; sessionKind?: SessionKind; sets?: SetResult[] };
  onSave: (kind: SessionKind, sets: SetResult[], note: string, replaceLogId?: string) => Promise<string>;
}) {
  const [fixing, setFixing] = useState(false);
  // Fixing today's found weight shows the find form again; saving replaces today's find log.
  const live: Prescription =
    fixing && exercise.state.method === "two-set"
      ? prescriptionFor({ ...exercise, state: { ...exercise.state, weightKg: null } }, false)
      : prescriptionFor(exercise, forceTest);
  // The open form keeps the prescription it was opened with. Saving a find sets the working weight,
  // which changes the live prescription to next time's two sets before the save returns; without
  // this the form redrew as "Set 1 / Set 2" with an empty second set.
  const [formP, setFormP] = useState<Prescription | null>(null);
  const [saving, setSaving] = useState(false);
  const [guided, setGuided] = useState(false);
  const [quick, setQuick] = useState(false);
  const p: Prescription = quick && formP ? formP : live;
  const [reps, setReps] = useState<string[]>([]);
  const [weights, setWeights] = useState<string[]>([]);
  const [rir, setRir] = useState("0");
  const [saved, setSaved] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const s = exercise.state;
  const methodLabel = s.method === "bodyweight" ? "Bodyweight Method" : s.weightKg == null ? "2-Set Method · find weight" : "2-Set Method";
  const fmt = (kg: number) => planLiftLabel(kg, unit);
  const doneText = loggedToday ?? saved;
  // Logged today: show the result and a muted preview of next time; no start/log buttons.
  const done = !!doneText && !quick && !guided;
  const nextPlan =
    p.kind === "work" && p.method === "two-set" && p.sets[0].weightKg != null && p.sets[1].weightKg != null
      ? `set 1 to failure at ${fmt(p.sets[0].weightKg)}, set 2 at ${fmt(p.sets[1].weightKg)}`
      : p.kind === "work"
        ? `${p.sets.length} × ${p.sets[0]?.targetReps}`
        : null;
  const weighted = p.kind === "find" || (p.kind === "work" && p.method === "two-set");

  function openQuick() {
    if (p.kind === "test") {
      setReps([""]);
    } else if (p.kind === "find") {
      setReps([String(p.targetReps)]);
      setWeights([""]);
    } else {
      setReps(p.sets.map((x) => String(x.targetReps)));
      setWeights(p.sets.map((x) => (x.weightKg != null ? planLiftLabel(x.weightKg, unit).split(" ")[0] : "")));
    }
    setRir("0");
    setWarning(null);
    setFormP(p);
    setQuick(true);
  }

  function startFix() {
    const last = todayLog?.sets?.find((x) => x.reps > 0 && (x.weightKg ?? 0) > 0);
    setReps([last ? String(last.reps) : ""]);
    setWeights([last?.weightKg != null ? String(kgToLiftUnit(last.weightKg, unit)) : ""]);
    setWarning(null);
    setFixing(true);
    if (exercise.state.method === "two-set") setFormP(prescriptionFor({ ...exercise, state: { ...exercise.state, weightKg: null } }, false));
    setQuick(true);
  }

  async function submitQuick(e: React.FormEvent) {
    e.preventDefault();
    const n = reps.map((r) => Math.max(0, parseInt(r, 10) || 0));
    const w = (i: number) => {
      const v = parseFloat(weights[i] ?? "");
      return Number.isFinite(v) && v > 0 ? Math.round(liftToKg(v, unit) * 100) / 100 : undefined;
    };
    let sets: SetResult[];
    if (p.kind === "test") sets = [{ reps: n[0] }];
    else if (p.kind === "find") {
      // Soft warnings: the first Save shows one, the next Save ("Save anyway") goes past it.
      const heavy = findHeavyWarning(w(0));
      if (heavy && warning !== heavy) {
        setWarning(heavy);
        return;
      }
      const warn = warning === heavy && heavy ? null : findRepsWarning(n[0], p.targetReps);
      if (warn && warning !== warn) {
        setWarning(warn);
        return;
      }
      sets = [{ reps: n[0], weightKg: w(0), rir: 2 }];
      if (isEmptyFind("find", sets)) {
        setWarning("Enter the weight and the reps you did (more than 0) to save.");
        return;
      }
    }
    else
      sets = p.sets.map((x, i) => ({
        reps: n[i],
        weightKg: p.method === "two-set" ? w(i) ?? x.weightKg : x.weightKg,
        rir: p.method === "bodyweight" && i === p.sets.length - 1 ? parseInt(rir, 10) || 0 : undefined,
      }));
    setSaving(true);
    try {
      setSaved(await onSave(p.kind, sets, "", fixing ? todayLog?.id : undefined));
      setFixing(false);
      setQuick(false);
      setFormP(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="strength">
      <p className="method">{methodLabel}{p.kind === "test" ? " · max test" : p.kind === "work" ? " · work" : ""}</p>
      <h3>{exercise.name}</h3>
      <div className="row-between" style={{ margin: "6px 0 2px" }}>
        <Tags qualities={exerciseQualities(exercise)} />
        <HowLink exerciseId={exercise.id} />
      </div>
      {s.method === "bodyweight" && (
        <p className="muted">
          {s.variation} · max {s.testedMax ?? "not tested"}
          {s.repsPerSet != null ? ` · working 4 × ${s.repsPerSet}` : ""}
          {s.repsPerSet === BW_REP_CAP ? " (cap)" : ""}
        </p>
      )}
      {done ? (
        <>
          <p className="saved">✓ Today: {doneText}</p>
          {nextPlan && <p className="muted">{nextDay ?? "Next time"}: {nextPlan}</p>}
        </>
      ) : (
        <>
          <p className="instruction">
            {p.kind === "work" && p.method === "two-set" && p.sets[0].weightKg != null && p.sets[1].weightKg != null
              ? `Set 1 to failure at ${fmt(p.sets[0].weightKg)} (target ${p.sets[0].targetReps}). Set 2 to failure at ${fmt(p.sets[1].weightKg)} (target ${p.sets[1].targetReps}). Hit both → heavier next time.`
              : p.instruction}
          </p>
          {p.kind === "work" && p.warmups.length > 0 && (
            <p className="muted">Warm-ups: {p.warmups.map((x) => fmt(x.weightKg)).join(" → ")}</p>
          )}
          {p.kind === "work" && <p className="muted">Rest {p.restMinutes[0]}–{p.restMinutes[1]} min between sets.</p>}
        </>
      )}

      {quick ? (
        <form onSubmit={submitQuick} className="sets">
          {p.kind === "test" && (
            <label className="set">
              <span>Max reps</span>
              <input inputMode="numeric" value={reps[0]} onChange={(e) => setReps([e.target.value])} required autoFocus />
            </label>
          )}
          {p.kind === "find" && (
            <>
              <label className="set">
                <span>Weight ({unit}) for about {p.targetReps} reps with 2 left</span>
                <input inputMode="decimal" value={weights[0] ?? ""} onChange={(e) => { setWeights([e.target.value]); setWarning(null); }} required autoFocus />
              </label>
              <label className="set">
                <span>Reps</span>
                <input inputMode="numeric" value={reps[0] ?? ""} onChange={(e) => { setReps([e.target.value]); setWarning(null); }} required />
              </label>
            </>
          )}
          {p.kind === "work" &&
            p.sets.map((x, i) => (
              <div className="set" key={i}>
                <span>Set {i + 1} · target {x.targetReps}</span>
                {weighted && (
                  <input
                    aria-label={`Set ${i + 1} weight (${unit})`}
                    inputMode="decimal"
                    value={weights[i] ?? ""}
                    onChange={(e) => setWeights(weights.map((v, j) => (j === i ? e.target.value : v)))}
                  />
                )}
                <input
                  aria-label={`Set ${i + 1} reps`}
                  inputMode="numeric"
                  value={reps[i] ?? ""}
                  onChange={(e) => setReps(reps.map((r, j) => (j === i ? e.target.value : r)))}
                />
              </div>
            ))}
          {p.kind === "work" && weighted && <p className="muted">Weight in {unit}, then reps.</p>}
          {p.kind === "work" && p.method === "bodyweight" && (
            <label className="set">
              <span>Reps left in reserve on the last set</span>
              <input inputMode="numeric" value={rir} onChange={(e) => setRir(e.target.value)} />
            </label>
          )}
          <div className="actions">
            {warning && <p className="warn" role="alert">{warning}</p>}
            <button type="submit" className="primary" disabled={saving}>{warning?.endsWith("save anyway.") ? "Save anyway" : "Save"}</button>
            <button type="button" onClick={() => { setQuick(false); setFixing(false); setFormP(null); }}>Cancel</button>
          </div>
        </form>
      ) : done ? (
        todayLog?.sessionKind === "find" && s.method === "two-set" && (
          <div className="actions">
            <button className="link-btn" onClick={startFix}>Fix weight</button>
          </div>
        )
      ) : (
        <div className="actions">
          {p.kind === "find" ? (
            <button className={emphasize ? "primary" : undefined} onClick={openQuick}>Log weight</button>
          ) : (
            <>
              <button className={emphasize ? "primary go" : undefined} onClick={() => setGuided(true)}>{p.kind === "test" ? "Start test" : "Start session"}</button>
              <button onClick={openQuick}>Quick log</button>
            </>
          )}
        </div>
      )}

      {guided && p.kind !== "find" && (
        <GuidedWorkout
          exercise={exercise}
          prescription={p}
          methodLabel={methodLabel}
          sound={sound}
          fmt={fmt}
          onClose={() => setGuided(false)}
          onSave={async (sets, note) => {
            const out = await onSave(p.kind, sets, note);
            setSaved(out);
            return out;
          }}
        />
      )}
    </div>
  );
}
