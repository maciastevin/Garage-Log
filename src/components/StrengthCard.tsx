import { useState } from "react";
import { BW_REP_CAP, prescribe } from "../engine/progression";
import type { Exercise, Prescription, SetResult } from "../engine/types";
import { GuidedWorkout } from "./GuidedWorkout";

/** The prescription for an exercise, forcing a max test in a test session. */
export function prescriptionFor(ex: Exercise, forceTest: boolean): Prescription {
  if (forceTest && ex.state.method === "bodyweight") {
    return {
      kind: "test",
      instruction: `One all-out strict set of ${ex.state.variation}. Clean reps only. Rest 4 min before the next exercise.`,
    };
  }
  return prescribe(ex);
}

export function StrengthCard({
  exercise,
  forceTest,
  sound,
  loggedToday,
  onSave,
}: {
  exercise: Exercise;
  forceTest: boolean;
  sound: boolean;
  loggedToday: string | null;
  onSave: (kind: "test" | "work", sets: SetResult[], note: string) => Promise<string>;
}) {
  const p = prescriptionFor(exercise, forceTest);
  const [guided, setGuided] = useState(false);
  const [quick, setQuick] = useState(false);
  const [reps, setReps] = useState<string[]>([]);
  const [rir, setRir] = useState("0");
  const [saved, setSaved] = useState<string | null>(null);

  const s = exercise.state;
  const methodLabel = s.method === "bodyweight" ? "Bodyweight" : "2-Set";

  function openQuick() {
    setReps(p.kind === "test" ? [""] : p.sets.map((x) => String(x.targetReps)));
    setRir("0");
    setQuick(true);
  }

  async function submitQuick(e: React.FormEvent) {
    e.preventDefault();
    const n = reps.map((r) => Math.max(0, parseInt(r, 10) || 0));
    const sets: SetResult[] =
      p.kind === "test"
        ? [{ reps: n[0] }]
        : p.sets.map((x, i) => ({
            reps: n[i],
            weightKg: x.weightKg,
            rir: p.method === "bodyweight" && i === p.sets.length - 1 ? parseInt(rir, 10) || 0 : undefined,
          }));
    setSaved(await onSave(p.kind, sets, ""));
    setQuick(false);
  }

  return (
    <div className="strength">
      <div className="card-head">
        <h3>{exercise.name}</h3>
        <span className="pill">{methodLabel}</span>
      </div>
      {s.method === "bodyweight" && (
        <p className="muted">
          {s.variation} · max {s.testedMax ?? "not tested"}
          {s.repsPerSet != null ? ` · working 4 × ${s.repsPerSet}` : ""}
          {s.repsPerSet === BW_REP_CAP ? " (cap)" : ""}
        </p>
      )}
      <p className="instruction">{p.instruction}</p>
      {p.kind === "work" && p.warmups.length > 0 && (
        <p className="muted">Warm-ups: {p.warmups.map((w) => `${w.weightKg} kg`).join(" → ")}</p>
      )}
      {p.kind === "work" && <p className="muted">Rest {p.restMinutes[0]}–{p.restMinutes[1]} min between sets.</p>}

      {(saved || loggedToday) && <p className="saved">✓ {saved ?? loggedToday}</p>}

      {quick ? (
        <form onSubmit={submitQuick} className="sets">
          {p.kind === "test" ? (
            <label className="set">
              <span>Max reps</span>
              <input inputMode="numeric" value={reps[0]} onChange={(e) => setReps([e.target.value])} required autoFocus />
            </label>
          ) : (
            p.sets.map((x, i) => (
              <label className="set" key={i}>
                <span>Set {i + 1}{x.weightKg != null ? ` · ${x.weightKg} kg` : ""} · target {x.targetReps}</span>
                <input inputMode="numeric" value={reps[i] ?? ""} onChange={(e) => setReps(reps.map((r, j) => (j === i ? e.target.value : r)))} />
              </label>
            ))
          )}
          {p.kind === "work" && p.method === "bodyweight" && (
            <label className="set">
              <span>Reps left in reserve on the last set</span>
              <input inputMode="numeric" value={rir} onChange={(e) => setRir(e.target.value)} />
            </label>
          )}
          <div className="actions">
            <button type="submit" className="primary">Save</button>
            <button type="button" onClick={() => setQuick(false)}>Cancel</button>
          </div>
        </form>
      ) : (
        <div className="actions">
          <button className="primary" onClick={() => setGuided(true)}>{p.kind === "test" ? "Start test" : "Start guided"}</button>
          <button onClick={openQuick}>Quick log</button>
        </div>
      )}

      {guided && (
        <GuidedWorkout
          exercise={exercise}
          prescription={p}
          sound={sound}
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
