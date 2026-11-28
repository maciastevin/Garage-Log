import { useMemo, useState } from "react";
import { cycleDay, prescribe } from "../engine/progression";
import { logSession, type AppData } from "../engine/session";
import type { Exercise, SetResult } from "../engine/types";
import { todayISO } from "../store";

const DAY_LABEL: Record<string, string> = { pull: "Pull day", push: "Push day", legs: "Legs day", rest: "Rest day" };

interface Props {
  data: AppData;
  setData: (d: AppData) => void;
}

export default function Today({ data, setData }: Props) {
  const [date, setDate] = useState(todayISO());
  const [showAll, setShowAll] = useState(false);
  const day = cycleDay(data.cycleStart, date);

  const list = useMemo(
    () => (showAll ? data.exercises : data.exercises.filter((e) => e.movement === day)),
    [data.exercises, day, showAll]
  );

  return (
    <section>
      <div className="day-head">
        <div>
          <h1>{DAY_LABEL[day]}</h1>
          <p className="muted">5-day cycle: Pull · Rest · Push · Legs · Rest</p>
        </div>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Session date" />
      </div>

      {day === "rest" && !showAll && (
        <div className="card rest">
          <p>Recovery day. Walk, mobility, sleep.</p>
        </div>
      )}

      {list.map((ex) => (
        <ExerciseCard
          key={ex.id}
          exercise={ex}
          onLog={(kind, sets, note) => setData(logSession(data, ex.id, kind, sets, date, note).data)}
        />
      ))}

      <label className="toggle">
        <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
        Show every exercise
      </label>
    </section>
  );
}

function ExerciseCard({
  exercise,
  onLog,
}: {
  exercise: Exercise;
  onLog: (kind: "test" | "work", sets: SetResult[], note: string) => void;
}) {
  const p = prescribe(exercise);
  const initial = p.kind === "test" ? [""] : p.sets.map((s) => String(s.targetReps));
  const [reps, setReps] = useState<string[]>(initial);
  const [rir, setRir] = useState("0");
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState<string | null>(null);

  const variation = exercise.state.method === "bodyweight" ? exercise.state.variation : null;
  const methodLabel = exercise.state.method === "bodyweight" ? "Bodyweight Method" : "2-Set Method";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = reps.map((r) => Math.max(0, parseInt(r, 10) || 0));
    let sets: SetResult[];
    if (p.kind === "test") sets = [{ reps: n[0] }];
    else
      sets = p.sets.map((s, i) => ({
        reps: n[i],
        weightKg: s.weightKg,
        rir: p.method === "bodyweight" && i === p.sets.length - 1 ? parseInt(rir, 10) || 0 : undefined,
      }));
    onLog(p.kind, sets, note);
    setSaved("Logged.");
    setNote("");
  }

  // After a log, the prescription changes; reset inputs to the new targets.
  const key = JSON.stringify(p);
  const [lastKey, setLastKey] = useState(key);
  if (key !== lastKey) {
    setLastKey(key);
    setReps(p.kind === "test" ? [""] : p.sets.map((s) => String(s.targetReps)));
    setRir("0");
  }

  return (
    <form className="card" onSubmit={submit}>
      <div className="card-head">
        <h2>{exercise.name}</h2>
        <span className="pill">{methodLabel}</span>
      </div>
      {variation && <p className="muted">{variation}</p>}
      <p className="instruction">{p.instruction}</p>

      {p.kind === "work" && p.warmups.length > 0 && (
        <p className="muted">Warm-ups: {p.warmups.map((w) => `${w.weightKg} kg`).join(" → ")}</p>
      )}

      <div className="sets">
        {p.kind === "test" ? (
          <label className="set">
            <span>Max reps</span>
            <input
              inputMode="numeric"
              value={reps[0]}
              onChange={(e) => setReps([e.target.value])}
              placeholder="0"
              required
            />
          </label>
        ) : (
          p.sets.map((s, i) => (
            <label className="set" key={i}>
              <span>
                Set {i + 1}
                {s.weightKg != null ? ` · ${s.weightKg} kg` : ""} · target {s.targetReps}
              </span>
              <input
                inputMode="numeric"
                value={reps[i] ?? ""}
                onChange={(e) => setReps(reps.map((r, j) => (j === i ? e.target.value : r)))}
              />
            </label>
          ))
        )}
        {p.kind === "work" && p.method === "bodyweight" && (
          <label className="set">
            <span>Reps left in reserve on last set</span>
            <input inputMode="numeric" value={rir} onChange={(e) => setRir(e.target.value)} />
          </label>
        )}
      </div>

      {p.kind === "work" && (
        <p className="muted">
          Rest {p.restMinutes[0]}–{p.restMinutes[1]} min between sets.
        </p>
      )}

      <input
        className="note"
        placeholder="Note (optional)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="actions">
        <button type="submit" className="primary">
          {p.kind === "test" ? "Save test" : "Log session"}
        </button>
        {saved && <span className="saved">{saved}</span>}
      </div>
    </form>
  );
}
