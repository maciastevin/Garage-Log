import { useMemo, useState } from "react";
import { DialogKeys } from "./DialogKeys";
import { CloseIcon } from "./Icons";
import { Chips } from "./Coach";
import { useData } from "../data/store";
import { QUICK_SETS, quickSets, searchExercises } from "../engine/addExercise";
import { newExercise } from "../engine/planEdit";
import { ADDABLE, libraryExercise, STYLE_LABEL } from "../data/exerciseLibrary";
import type { Exercise, Movement } from "../engine/types";
import "./AddExercise.css";

const MOVES: [Movement, string][] = [["pull", "Pull"], ["push", "Push"], ["legs", "Legs"]];
const METHODS: ["two-set" | "bodyweight", string][] = [["two-set", "Weighted"], ["bodyweight", "Bodyweight"]];

/**
 * Add an exercise to a session (before or during the workout): tap one from your list, or type anything and
 * add it as sets × reps. "Track progress" makes it a lift of its own (new exercise, progression).
 */
export function AddExerciseSheet({ context, exclude, keepLabel, onLift, onQuick, onClose }: {
  /** Eyebrow, e.g. "Legs (gym) · during the workout". */
  context: string;
  exclude: string[];
  /** When set, a checkbox to also keep the add in the session's plan. */
  keepLabel?: string;
  onLift: (ex: Exercise, created: boolean, keep: boolean) => Promise<void>;
  onQuick: (name: string, sets: number, reps: number, keep: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const { state } = useData();
  const [query, setQuery] = useState("");
  const [other, setOther] = useState<string | null>(null);
  const [sets, setSets] = useState(3);
  const [reps, setReps] = useState("10");
  const [track, setTrack] = useState(false);
  const [move, setMove] = useState<Movement>("legs");
  const [method, setMethod] = useState<"two-set" | "bodyweight">("two-set");
  const [keep, setKeep] = useState(false);
  const [busy, setBusy] = useState(false);
  const found = useMemo(() => searchExercises(state.exercises, query, exclude), [state.exercises, query, exclude]);
  const fromLibrary = useMemo(() => {
    // Skip ones you have, by id or by name ("Hamstring curl" covers "Hamstring curl (machine)").
    const plain = (n: string) => n.toLowerCase().replace(/\s*\(.*\)\s*/g, "").trim();
    const have = new Set(state.exercises.map((e) => e.id));
    const names = new Set(state.exercises.map((e) => plain(e.name)));
    const q = query.trim().toLowerCase();
    return ADDABLE.filter((e) => !have.has(e.id) && !names.has(plain(e.name)) && (!q || e.name.toLowerCase().includes(q)));
  }, [state.exercises, query]);
  const name = (other ?? query).trim();
  const q = quickSets(sets, parseInt(reps, 10));

  async function run(f: () => Promise<void>) {
    setBusy(true);
    try {
      await f();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overlay add-ex" role="dialog" aria-modal="true" aria-label="Add exercise">
      <DialogKeys onClose={onClose} />
      <header className="overlay-head">
        <div>
          <p className="eyebrow">{context}</p>
          <h2>Add exercise</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="overlay-body scroll">
        <input type="search" className="add-ex-search" aria-label="Find an exercise" placeholder="Search, e.g. curl" value={query} onChange={(e) => setQuery(e.target.value)} />
        {keepLabel && (
          <label className="toggle">
            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
            {keepLabel}
          </label>
        )}
        {found.length > 0 ? (
          <ul className="add-ex-list" aria-label="Your exercises">
            {found.slice(0, 40).map((ex) => (
              <li key={ex.id}>
                <button className="add-ex-row" disabled={busy} onClick={() => run(() => onLift(ex, false, keep))}>
                  <span className="add-ex-name">{ex.name}</span>
                  <span className="muted add-ex-meta">{ex.state.method === "two-set" ? "Weighted" : "Bodyweight"} · {ex.movement}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No match in your exercises. Add it below.</p>
        )}

        {fromLibrary.length > 0 && (
          <ul className="add-ex-list" aria-label="From the exercise library">
            {fromLibrary.slice(0, 20).map((info) => (
              <li key={info.id}>
                <button className="add-ex-row" disabled={busy} onClick={() => run(() => onLift(libraryExercise(info), true, keep))}>
                  <span className="add-ex-name">{info.name}</span>
                  <span className="muted add-ex-meta">New · {STYLE_LABEL[info.style]} · {info.qualities.join(", ")}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <section className="card add-ex-other" aria-label="Something else">
          <h3 className="sub">Something else</h3>
          <label className="set">
            <span>Name</span>
            <input value={other ?? query} onChange={(e) => setOther(e.target.value)} placeholder="e.g. Bicep curls" />
          </label>
          {!track && (
            <div className="add-ex-sets">
              <Chips label="Sets" options={QUICK_SETS.map((n) => [n, String(n)] as [number, string])} value={sets} onPick={setSets} />
              <label className="set">
                <span>Reps per set</span>
                <input inputMode="numeric" value={reps} onChange={(e) => setReps(e.target.value.replace(/\D/g, ""))} />
              </label>
            </div>
          )}
          <label className="toggle">
            <input type="checkbox" checked={track} onChange={(e) => setTrack(e.target.checked)} />
            Track progress over time (a lift of its own)
          </label>
          {track ? (
            <>
              <Chips label="Movement" options={MOVES} value={move} onPick={setMove} />
              <Chips label="Method" options={METHODS} value={method} onPick={setMethod} />
              <p className="muted">Weighted lifts start by finding your weight; bodyweight ones start with a max test.</p>
            </>
          ) : (
            <p className="muted">Logged set by set with an optional weight, and kept in the session's results. It doesn't change your lift progression.</p>
          )}
          <button
            className="primary"
            disabled={busy || !name || (!track && !q)}
            onClick={() =>
              run(() =>
                track
                  ? onLift(newExercise(name, move, method, state.exercises.map((e) => e.id)), true, keep)
                  : onQuick(name, q!.sets, q!.reps, keep)
              )
            }
          >
            {busy ? "Adding…" : track ? `Add ${name || "lift"}` : q ? `Add ${q.sets} × ${q.reps}` : "Add"}
          </button>
        </section>
      </div>
    </div>
  );
}
