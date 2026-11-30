import { useState } from "react";
import type { Settings } from "../data/model";
import { distanceToMi, parseMinutes, weightToLb } from "../lib/units";

export function RunForm({
  settings,
  onSave,
  submitLabel = "Log run",
  primary = true,
}: {
  settings: Settings;
  /** Amber only when this is the screen's one next action. */
  primary?: boolean;
  onSave: (r: { distanceMi: number; durationMin?: number; avgHr?: number; note: string }) => Promise<void>;
  submitLabel?: string;
}) {
  const [dist, setDist] = useState("");
  const [time, setTime] = useState("");
  const [hr, setHr] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const d = parseFloat(dist);
    if (!Number.isFinite(d) || d <= 0) return setErr("Enter the distance.");
    const minutes = parseMinutes(time);
    if (time && minutes == null) return setErr("Time looks off. Use 32:15 or 32.");
    setErr(null);
    setBusy(true);
    try {
      await onSave({
        distanceMi: Math.round(distanceToMi(d, settings) * 100) / 100,
        durationMin: minutes != null ? Math.round(minutes * 10) / 10 : undefined,
        avgHr: hr ? parseInt(hr, 10) || undefined : undefined,
        note,
      });
      setDist("");
      setTime("");
      setHr("");
      setNote("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid-form" onSubmit={submit}>
      <label className="set">
        <span>Distance ({settings.distanceUnit})</span>
        <input inputMode="decimal" value={dist} onChange={(e) => setDist(e.target.value)} placeholder="3.1" />
      </label>
      <label className="set">
        <span>Time</span>
        <input inputMode="numeric" value={time} onChange={(e) => setTime(e.target.value)} placeholder="32:15" />
      </label>
      <label className="set">
        <span>Avg HR</span>
        <input inputMode="numeric" value={hr} onChange={(e) => setHr(e.target.value)} placeholder="optional" />
      </label>
      <input className="note span" placeholder="How it felt (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      {err && <p className="error span">{err}</p>}
      <div className="actions span">
        <button type="submit" className={primary ? "primary" : undefined} disabled={busy}>{submitLabel}</button>
      </div>
    </form>
  );
}

export function WeighInForm({
  settings,
  onSave,
  primary = true,
}: {
  settings: Settings;
  primary?: boolean;
  onSave: (w: { weightLb: number; bodyFatPct?: number; note: string }) => Promise<void>;
}) {
  const [w, setW] = useState("");
  const [bf, setBf] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = parseFloat(w);
    if (!Number.isFinite(n) || n <= 0) return setErr("Enter your weight.");
    const fat = bf ? parseFloat(bf) : undefined;
    setErr(null);
    setBusy(true);
    try {
      await onSave({
        weightLb: Math.round(weightToLb(n, settings) * 10) / 10,
        bodyFatPct: fat != null && Number.isFinite(fat) ? fat : undefined,
        note,
      });
      setW("");
      setBf("");
      setNote("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid-form" onSubmit={submit}>
      <label className="set">
        <span>Weight ({settings.weightUnit})</span>
        <input inputMode="decimal" value={w} onChange={(e) => setW(e.target.value)} />
      </label>
      <label className="set">
        <span>Body fat %</span>
        <input inputMode="decimal" value={bf} onChange={(e) => setBf(e.target.value)} placeholder="optional" />
      </label>
      <input className="note span" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      {err && <p className="error span">{err}</p>}
      <div className="actions span">
        <button type="submit" className={primary ? "primary" : undefined} disabled={busy}>Log weigh-in</button>
      </div>
    </form>
  );
}
