import { useId, useState } from "react";
import type { Settings } from "../data/model";
import { EffortPicker } from "./Coach";
import { distanceToMi, parseMinutes, weightToLb } from "../lib/units";
import { checkRun, checkWeighIn } from "../engine/inputs";

export function RunForm({
  settings,
  onSave,
  submitLabel = "Log run",
  primary = true,
}: {
  settings: Settings;
  /** Amber only when this is the screen's one next action. */
  primary?: boolean;
  onSave: (r: { distanceMi: number; durationMin?: number; avgHr?: number; effort?: number; note: string }) => Promise<void>;
  submitLabel?: string;
}) {
  const [dist, setDist] = useState("");
  const [time, setTime] = useState("");
  const [hr, setHr] = useState("");
  const [effort, setEffort] = useState<number | undefined>();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const d = parseFloat(dist);
    if (!Number.isFinite(d) || d <= 0) return setErr("Enter the distance.");
    const minutes = parseMinutes(time);
    if (time && minutes == null) return setErr("Time looks off. Use 32:15 or 32.");
    const c = checkRun({ distanceMi: distanceToMi(d, settings), durationMin: minutes, avgHr: hr ? parseInt(hr, 10) || undefined : undefined });
    if (c.error) return setErr(c.error);
    setErr(null);
    setBusy(true);
    try {
      await onSave({
        distanceMi: Math.round(distanceToMi(d, settings) * 100) / 100,
        durationMin: minutes != null ? Math.round(minutes * 10) / 10 : undefined,
        avgHr: hr ? parseInt(hr, 10) || undefined : undefined,
        effort,
        note,
      });
      setDist("");
      setTime("");
      setHr("");
      setEffort(undefined);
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
      <div className="span">
        <EffortPicker value={effort} onPick={(v) => setEffort(effort === v ? undefined : v)} />
      </div>
      <label className="set span"><span>Note (optional)</span><input className="note" placeholder="How it felt" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      {err && <p className="error span">{err}</p>}
      <div className="actions span">
        <button type="submit" className={primary ? "primary" : undefined} disabled={busy}>{submitLabel}</button>
      </div>
    </form>
  );
}

export interface WeighIn {
  weightLb: number;
  bodyFatPct?: number;
  waterPct?: number;
  muscleMassLb?: number;
  scale?: string;
  waistIn?: number;
  neckIn?: number;
  note: string;
}

/** Everyday weigh-in (TD-4): the four scale values, one tap to save. Weight and muscle in the user's unit. */
export function WeighInForm({
  settings,
  onSave,
  primary = true,
  compact = false,
  scales = [],
}: {
  settings: Settings;
  primary?: boolean;
  /** Scales used before, most recent first. The first one is filled in. */
  scales?: string[];
  /** No note field: the Today card. */
  compact?: boolean;
  onSave: (w: WeighIn) => Promise<void>;
}) {
  const [w, setW] = useState("");
  const [bf, setBf] = useState("");
  const [water, setWater] = useState("");
  const [muscle, setMuscle] = useState("");
  const [scale, setScale] = useState(scales[0] ?? "");
  const [waist, setWaist] = useState("");
  const [neck, setNeck] = useState("");
  const tapeUnit = settings.weightUnit === "kg" ? "cm" : "in";
  const toIn = (v: number | undefined) => (v == null ? undefined : Math.round((tapeUnit === "cm" ? v / 2.54 : v) * 10) / 10);
  const scaleList = useId();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const unit = settings.weightUnit;

  const num = (v: string) => {
    const n = parseFloat(v);
    return v.trim() && Number.isFinite(n) && n > 0 ? n : undefined;
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = num(w);
    if (n == null) return setErr("Enter your weight.");
    const fat = num(bf);
    const wat = num(water);
    const mus = num(muscle);
    const c = checkWeighIn({ weightLb: weightToLb(n, settings), bodyFatPct: fat, waterPct: wat, muscleMassLb: mus != null ? weightToLb(mus, settings) : undefined });
    if (c.error) return setErr(c.error);
    setErr(null);
    setBusy(true);
    try {
      await onSave({
        weightLb: Math.round(weightToLb(n, settings) * 10) / 10,
        bodyFatPct: fat,
        waterPct: wat,
        muscleMassLb: mus != null ? Math.round(weightToLb(mus, settings) * 10) / 10 : undefined,
        scale: scale.trim() || undefined,
        waistIn: toIn(num(waist)),
        neckIn: toIn(num(neck)),
        note,
      });
      setWaist("");
      setNeck("");
      setW("");
      setBf("");
      setWater("");
      setMuscle("");
      setNote("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid-form weigh" onSubmit={submit}>
      <label className="set">
        <span>Weight ({unit})</span>
        <input inputMode="decimal" value={w} onChange={(e) => setW(e.target.value)} />
      </label>
      <label className="set">
        <span>Body fat %</span>
        <input inputMode="decimal" value={bf} onChange={(e) => setBf(e.target.value)} />
      </label>
      <label className="set">
        <span>Water %</span>
        <input inputMode="decimal" value={water} onChange={(e) => setWater(e.target.value)} />
      </label>
      <label className="set">
        <span>Muscle ({unit})</span>
        <input inputMode="decimal" value={muscle} onChange={(e) => setMuscle(e.target.value)} />
      </label>
      <label className="set span">
        <span>Scale</span>
        <input list={scaleList} value={scale} onChange={(e) => setScale(e.target.value)} placeholder="Which scale, e.g. Bathroom or Gym InBody" autoComplete="off" />
        <datalist id={scaleList}>
          {scales.map((n) => <option key={n} value={n} />)}
        </datalist>
      </label>
      {!compact && (
        <>
          <label className="set">
            <span>Waist ({tapeUnit}, optional)</span>
            <input inputMode="decimal" value={waist} onChange={(e) => setWaist(e.target.value)} placeholder="at the navel" />
          </label>
          <label className="set">
            <span>Neck ({tapeUnit}, optional)</span>
            <input inputMode="decimal" value={neck} onChange={(e) => setNeck(e.target.value)} />
          </label>
        </>
      )}
      {!compact && <label className="set span"><span>Note (optional)</span><input className="note" value={note} onChange={(e) => setNote(e.target.value)} /></label>}
      {err && <p className="error span">{err}</p>}
      <div className="actions span">
        <button type="submit" className={primary ? "primary" : undefined} disabled={busy}>Log weigh-in</button>
      </div>
    </form>
  );
}
