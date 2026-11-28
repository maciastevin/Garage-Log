import { useState } from "react";
import { convertToTwoSet, readyForTwoSet } from "../engine/progression";
import type { AppData } from "../engine/session";
import type { Exercise, Movement } from "../engine/types";

interface Props {
  data: AppData;
  setData: (d: AppData) => void;
  reset: () => void;
}

export default function Setup({ data, setData, reset }: Props) {
  const pull = data.exercises.find((e) => e.isPullup);
  const dip = data.exercises.find((e) => e.id === "dips");
  const maxOf = (e?: Exercise) => (e?.state.method === "bodyweight" ? e.state.testedMax : null);
  const unlocked = readyForTwoSet(maxOf(pull), maxOf(dip));

  const update = (id: string, fn: (e: Exercise) => Exercise) =>
    setData({ ...data, exercises: data.exercises.map((e) => (e.id === id ? fn(e) : e)) });

  return (
    <section>
      <h1>Setup</h1>

      <div className="card">
        <h2>Cycle start</h2>
        <p className="muted">The first Pull day. The app counts Pull · Rest · Push · Legs · Rest from here.</p>
        <input
          type="date"
          value={data.cycleStart}
          onChange={(e) => e.target.value && setData({ ...data, cycleStart: e.target.value })}
        />
      </div>

      <div className="card">
        <h2>Level</h2>
        <p>
          Bodyweight Method → 2-Set Method at <b>15 pull-ups</b> and <b>20 dips</b>.
        </p>
        <p className="muted">
          Now: {maxOf(pull) ?? "–"} pull-ups, {maxOf(dip) ?? "–"} dips.{" "}
          {unlocked ? "2-Set Method unlocked." : "Keep building."}
        </p>
      </div>

      {data.exercises.map((ex) => (
        <ExerciseSettings key={ex.id} exercise={ex} onChange={(fn) => update(ex.id, fn)} />
      ))}

      <AddExercise
        onAdd={(name, movement) =>
          setData({
            ...data,
            exercises: [
              ...data.exercises,
              {
                id: `${movement}-${Date.now()}`,
                name,
                movement,
                state: { method: "bodyweight", variation: name, testedMax: null, repsPerSet: null, needsRetest: false },
              },
            ],
          })
        }
      />

      <div className="card">
        <h2>Backup</h2>
        <div className="actions">
          <button
            onClick={() => {
              const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = `garage-log-${new Date().toISOString().slice(0, 10)}.json`;
              a.click();
              URL.revokeObjectURL(a.href);
            }}
          >
            Export
          </button>
          <label className="button">
            Import
            <input
              type="file"
              accept="application/json"
              hidden
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const parsed = JSON.parse(await file.text()) as AppData;
                  if (parsed.version === 1 && Array.isArray(parsed.exercises)) setData(parsed);
                } catch {
                  /* ignore bad file */
                }
              }}
            />
          </label>
          <button
            className="danger"
            onClick={() => {
              if (window.confirm("Erase all logs and settings on this device?")) reset();
            }}
          >
            Reset
          </button>
        </div>
      </div>
    </section>
  );
}

function ExerciseSettings({
  exercise,
  onChange,
}: {
  exercise: Exercise;
  onChange: (fn: (e: Exercise) => Exercise) => void;
}) {
  const [startKg, setStartKg] = useState("0");
  const s = exercise.state;

  return (
    <div className="card">
      <div className="card-head">
        <h2>{exercise.name}</h2>
        <span className="pill">{exercise.movement}</span>
      </div>

      {s.method === "bodyweight" ? (
        <>
          <label className="set">
            <span>Variation</span>
            <input
              value={s.variation}
              onChange={(e) => onChange((ex) => ({ ...ex, state: { ...s, variation: e.target.value } }))}
            />
          </label>
          <p className="muted">
            Max {s.testedMax ?? "not tested"} · working sets {s.repsPerSet != null ? `4 × ${s.repsPerSet}` : "–"}
          </p>
          <div className="actions">
            <label className="set inline">
              <span>Start 2-Set at (kg)</span>
              <input inputMode="decimal" value={startKg} onChange={(e) => setStartKg(e.target.value)} />
            </label>
            <button onClick={() => onChange((ex) => convertToTwoSet(ex, parseFloat(startKg) || 0))}>
              Switch to 2-Set
            </button>
          </div>
        </>
      ) : (
        <>
          <label className="set">
            <span>Working weight (kg)</span>
            <input
              inputMode="decimal"
              value={s.weightKg}
              onChange={(e) =>
                onChange((ex) => ({ ...ex, state: { ...s, weightKg: parseFloat(e.target.value) || 0 } }))
              }
            />
          </label>
          <label className="set">
            <span>Jump when both targets are hit</span>
            <select
              value={s.incrementKg}
              onChange={(e) => onChange((ex) => ({ ...ex, state: { ...s, incrementKg: parseFloat(e.target.value) } }))}
            >
              <option value={5}>+5 kg</option>
              <option value={2.5}>+2.5 kg</option>
            </select>
          </label>
        </>
      )}
    </div>
  );
}

function AddExercise({ onAdd }: { onAdd: (name: string, movement: Movement) => void }) {
  const [name, setName] = useState("");
  const [movement, setMovement] = useState<Movement>("pull");
  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onAdd(name.trim(), movement);
        setName("");
      }}
    >
      <h2>Add exercise</h2>
      <div className="actions">
        <input placeholder="Name, e.g. Pike push-up" value={name} onChange={(e) => setName(e.target.value)} />
        <select value={movement} onChange={(e) => setMovement(e.target.value as Movement)}>
          <option value="pull">Pull</option>
          <option value="push">Push</option>
          <option value="legs">Legs</option>
        </select>
        <button type="submit">Add</button>
      </div>
    </form>
  );
}
