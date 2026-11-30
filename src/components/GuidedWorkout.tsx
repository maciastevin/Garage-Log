import { useEffect, useState } from "react";
import type { Exercise, Prescription, SetResult } from "../engine/types";
import { CloseIcon } from "./Icons";
import { RestTimer } from "./RestTimer";
import { unlockAudio } from "../lib/sound";
import { BW_SETS, bodyweightStartingReps } from "../engine/progression";

type Step =
  | { type: "warmup"; weightKg: number; index: number }
  | { type: "work"; index: number; targetReps: number; weightKg?: number; toFailure?: boolean }
  | { type: "test" };

export type GuidedPrescription = Exclude<Prescription, { kind: "find" }>;

function stepsFor(p: GuidedPrescription): Step[] {
  if (p.kind === "test") return [{ type: "test" }];
  return [
    ...p.warmups.map((w, i) => ({ type: "warmup" as const, weightKg: w.weightKg, index: i })),
    ...p.sets.map((s, i) => ({ type: "work" as const, index: i, ...s })),
  ];
}

/** Full-screen, set-by-set session with big controls and a rest timer between sets. */
export function GuidedWorkout({
  exercise,
  prescription,
  sound,
  fmt,
  onClose,
  onSave,
}: {
  exercise: Exercise;
  prescription: GuidedPrescription;
  sound: boolean;
  /** Formats a stored kg weight in the user's unit (required: no raw-kg fallback). */
  fmt: (kg: number) => string;
  onClose: () => void;
  onSave: (sets: SetResult[], note: string) => Promise<string>;
}) {
  const steps = stepsFor(prescription);
  const [i, setI] = useState(0);
  const [resting, setResting] = useState(false);
  const [reps, setReps] = useState<number[]>(() =>
    prescription.kind === "test"
      ? [exercise.state.method === "bodyweight" ? exercise.state.testedMax ?? 0 : 0]
      : prescription.sets.map((s) => s.targetReps)
  );
  const [rir, setRir] = useState(0);
  const [note, setNote] = useState("");
  const [finished, setFinished] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  // Anything entered but not saved yet: closing asks first.
  const unsaved = !result && (finished || i > 0 || prescription.kind === "test");
  const requestClose = () => (unsaved ? setConfirmClose(true) : onClose());

  // Keep the screen on during a session where supported.
  useEffect(() => {
    let lock: { release(): Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request(t: "screen"): Promise<{ release(): Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => {
      lock?.release().catch(() => {});
    };
  }, []);

  const step = steps[i];
  const isBodyweight = prescription.kind === "work" && prescription.method === "bodyweight";
  const rest = prescription.kind === "work" ? prescription.restMinutes : ([2, 3] as [number, number]);

  const next = () => {
    if (sound) unlockAudio();
    if (i === steps.length - 1) setFinished(true);
    else {
      // Rest after every working set; a short 90 s after warm-ups.
      setResting(true);
    }
  };

  const restSeconds = step?.type === "warmup" ? 90 : rest[0] * 60;

  async function save() {
    setSaving(true);
    try {
      const sets: SetResult[] =
        prescription.kind === "test"
          ? [{ reps: reps[0] }]
          : prescription.sets.map((s, idx) => ({
              reps: reps[idx],
              weightKg: s.weightKg,
              rir: isBodyweight && idx === prescription.sets.length - 1 ? rir : undefined,
            }));
      setResult(await onSave(sets, note));
    } catch {
      setSaving(false);
    }
  }

  const adjust = (idx: number, d: number) => setReps((r) => r.map((v, j) => (j === idx ? Math.max(0, v + d) : v)));
  const setAt = (idx: number, n: number) => setReps((r) => r.map((v, j) => (j === idx ? n : v)));

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={`${exercise.name} session`}>
      <header className="overlay-head">
        <div>
          <h2>{exercise.name}</h2>
          <p className="muted">
            {finished ? "Wrap up" : step.type === "test" ? "Max test" : `Step ${i + 1} of ${steps.length}`}
          </p>
        </div>
        <button className="icon-btn" onClick={requestClose} aria-label="Close">
          <CloseIcon />
        </button>
      </header>
      {confirmClose && (
        <div className="actions confirm-close" role="alert">
          <span>{prescription.kind === "test" ? "Discard this test?" : "Discard this session?"} Nothing is saved yet.</span>
          <button className="danger" onClick={onClose}>Discard</button>
          <button onClick={() => setConfirmClose(false)}>Keep going</button>
        </div>
      )}

      <div className="overlay-body">
        {result ? (
          <div className="done-panel">
            <p className="big-text">Saved</p>
            <p>{result}</p>
            <button className="primary big" onClick={onClose}>Done</button>
          </div>
        ) : finished ? (
          <div className="done-panel">
            {prescription.kind === "test" && (
              <p className="big-text">
                {reps[0]} reps → your working sets: {BW_SETS} × {bodyweightStartingReps(reps[0])}
              </p>
            )}
            {isBodyweight && (
              <>
                <p className="big-text">Reps left in reserve on the last set?</p>
                <div className="rir-row">
                  {[0, 1, 2, 3, 4, 5].map((n) => (
                    <button key={n} className={rir === n ? "chip on" : "chip"} onClick={() => setRir(n)}>
                      {n === 5 ? "5+" : n}
                    </button>
                  ))}
                </div>
                <p className="muted">2 or more means +1 rep per set next time.</p>
              </>
            )}
            <input className="note" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
            <button className="primary big" disabled={saving} onClick={save}>
              {saving ? "Saving…" : "Save session"}
            </button>
          </div>
        ) : resting ? (
          <RestTimer
            seconds={restSeconds}
            range={step.type === "warmup" ? [1.5, 2] : rest}
            sound={sound}
            onDone={() => {
              setResting(false);
              setI(i + 1);
            }}
          />
        ) : (
          <div className="set-panel">
            {step.type === "warmup" && (
              <>
                <p className="set-kind">Warm-up {step.index + 1}</p>
                <p className="target">{fmt(step.weightKg)}</p>
                <p className="muted">Easy reps, stop well short of hard.</p>
                <button className="primary big" onClick={next}>Warm-up done</button>
              </>
            )}
            {step.type === "test" && (
              <>
                <p className="set-kind">One all-out set</p>
                <p className="muted">{prescription.instruction}</p>
                <Counter value={reps[0]} onChange={(d) => adjust(0, d)} onSet={(n) => setAt(0, n)} />
                <button className="primary big" onClick={next}>Finish test</button>
              </>
            )}
            {step.type === "work" && (
              <>
                <p className="set-kind">
                  Set {step.index + 1}
                  {step.toFailure ? " · to failure" : ""}
                </p>
                <p className="target">
                  {step.weightKg != null ? `${fmt(step.weightKg)} × ` : ""}
                  {step.targetReps}
                </p>
                <p className="muted">Reps done</p>
                <Counter value={reps[step.index]} onChange={(d) => adjust(step.index, d)} onSet={(n) => setAt(step.index, n)} />
                <button className="primary big" onClick={next}>Set done</button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Counter({ value, onChange, onSet }: { value: number; onChange: (delta: number) => void; onSet: (n: number) => void }) {
  return (
    <div className="counter">
      <button onClick={() => onChange(-1)} aria-label="One less">−</button>
      <input
        inputMode="numeric"
        aria-label="Reps"
        value={value}
        onFocus={(e) => e.target.select()}
        onChange={(e) => onSet(Math.max(0, parseInt(e.target.value.replace(/\D/g, ""), 10) || 0))}
      />
      <button onClick={() => onChange(1)} aria-label="One more">+</button>
    </div>
  );
}
