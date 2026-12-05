import { DialogKeys } from "./DialogKeys";
import { useMemo, useState } from "react";
import { CloseIcon } from "./Icons";
import type { PlanItem, Step } from "../data/model";
import { useData } from "../data/store";
import { formatDay } from "../engine/dates";
import { laterCopies, newExercise } from "../engine/planEdit";
import { exercisesForSession } from "../engine/session";
import type { Exercise } from "../engine/types";
import "./SessionEditor.css";

const AREAS: PlanItem["area"][] = ["Strength", "Run", "Mobility", "Morning", "Review"];
const SECTIONS: { id: Step["section"]; label: string }[] = [
  { id: "warmup", label: "Warm up" },
  { id: "main", label: "Main" },
  { id: "finish", label: "Finish" },
];

const sid = () => `s${Math.random().toString(36).slice(2, 8)}`;

/** Edit a session's details, lifts and routine steps, or create a new one on `date`. */
export function SessionEditor({ item, date, onClose }: { item?: PlanItem; date?: string; onClose: () => void }) {
  const { state, actions } = useData();
  const creating = !item;
  const [title, setTitle] = useState(item?.title ?? "");
  const [area, setArea] = useState(item?.area ?? "Strength");
  const [day, setDay] = useState(item?.start ?? date ?? "");
  const [minutes, setMinutes] = useState(item?.minutes != null ? String(item.minutes) : "");
  const [detail, setDetail] = useState(item?.detail ?? "");
  const [lifts, setLifts] = useState<string[]>(() =>
    item && item.area === "Strength" ? exercisesForSession(item.title, state.exercises, item.exercises).map((e) => e.id) : []
  );
  const [steps, setSteps] = useState<Step[]>(item?.steps ?? []);
  const [pick, setPick] = useState("");
  const [newEx, setNewEx] = useState<{ name: string; movement: Exercise["movement"]; method: "bodyweight" | "two-set" } | null>(null);
  const [created, setCreated] = useState<Exercise[]>([]);
  const later = useMemo(() => (item ? laterCopies(item, state.items) : []), [item, state.items]);
  const [applyLater, setApplyLater] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const allEx = [...state.exercises, ...created];
  const exName = (id: string) => allEx.find((e) => e.id === id)?.name ?? id;
  const multiDay = item ? item.start !== item.end : false;

  const move = <T,>(list: T[], i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return list;
    const out = [...list];
    [out[i], out[j]] = [out[j], out[i]];
    return out;
  };

  async function save() {
    if (!title.trim() || !day) return;
    setBusy(true);
    try {
      for (const ex of created) await actions.saveExercise(ex);
      const mins = parseInt(minutes);
      const fields: Partial<PlanItem> = {
        title: title.trim(),
        area,
        minutes: Number.isFinite(mins) && mins > 0 ? mins : undefined,
        detail: detail.trim(),
        exercises: area === "Strength" ? lifts : undefined,
        steps,
      };
      if (creating) {
        const id = `s-${day}-${Math.random().toString(36).slice(2, 6)}`;
        await actions.changePlan(
          { creates: [{ id, kind: "session", owner: "me", status: "todo", results: "", start: day, end: day, ...fields } as PlanItem] },
          `Added ${fields.title} on ${formatDay(day, false)}`,
          true
        );
      } else {
        const patch = multiDay ? fields : { ...fields, start: day, end: day };
        const updates = [{ id: item.id, patch }];
        if (applyLater) for (const l of later) updates.push({ id: l.id, patch: { exercises: fields.exercises, steps, minutes: fields.minutes } });
        await actions.changePlan(
          { updates },
          `Edited ${fields.title}${applyLater && later.length ? ` (+ lifts and steps in ${later.length} later session${later.length === 1 ? "" : "s"})` : ""}`,
          true
        );
      }
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!item) return;
    setBusy(true);
    await actions.changePlan({ removes: [item.id] }, `Deleted ${item.title} (${formatDay(item.start, false)})`, true);
    setBusy(false);
    onClose();
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={creating ? "Add a session" : `Edit ${item.title}`}>
        <DialogKeys onClose={onClose} />
      <header className="overlay-head">
        <div>
          <p className="eyebrow">{creating ? "New session" : "Edit session"}</p>
          <h2>{title || "Untitled"}</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="overlay-body scroll editor">
        <label className="set">
          <span>Title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Pull (garage)" />
        </label>
        <div className="grid-form">
          <label className="set">
            <span>Type</span>
            <select value={area} onChange={(e) => setArea(e.target.value as PlanItem["area"])}>
              {AREAS.map((a) => <option key={a}>{a}</option>)}
            </select>
          </label>
          {!multiDay && (
            <label className="set">
              <span>Day</span>
              <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
            </label>
          )}
          <label className="set">
            <span>Minutes</span>
            <input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="e.g. 50" />
          </label>
        </div>
        <label className="set">
          <span>Notes</span>
          <textarea rows={4} value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="Warm-up, rest times, cues…" />
        </label>

        {area === "Strength" && (
          <section className="ed-block">
            <h3 className="sub">Lifts</h3>
            {lifts.length === 0 && <p className="muted">No lifts yet.</p>}
            <ol className="ed-list">
              {lifts.map((id, i) => (
                <li key={id} className="ed-row">
                  <span className="ed-name">{exName(id)}</span>
                  <button className="icon-btn" onClick={() => setLifts(move(lifts, i, -1))} disabled={i === 0} aria-label={`Move ${exName(id)} up`}>↑</button>
                  <button className="icon-btn" onClick={() => setLifts(move(lifts, i, 1))} disabled={i === lifts.length - 1} aria-label={`Move ${exName(id)} down`}>↓</button>
                  <button className="icon-btn" onClick={() => setLifts(lifts.filter((x) => x !== id))} aria-label={`Remove ${exName(id)}`}><CloseIcon /></button>
                </li>
              ))}
            </ol>
            <div className="ed-add">
              <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Add a lift">
                <option value="">Add a lift…</option>
                {allEx.filter((e) => !lifts.includes(e.id)).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
              <button disabled={!pick} onClick={() => { setLifts([...lifts, pick]); setPick(""); }}>Add</button>
            </div>
            {newEx ? (
              <div className="ed-new card">
                <label className="set">
                  <span>New exercise name</span>
                  <input value={newEx.name} onChange={(e) => setNewEx({ ...newEx, name: e.target.value })} placeholder="e.g. Goblet squat" autoFocus />
                </label>
                <div className="grid-form">
                  <label className="set">
                    <span>Movement</span>
                    <select value={newEx.movement} onChange={(e) => setNewEx({ ...newEx, movement: e.target.value as Exercise["movement"] })}>
                      <option value="pull">Pull</option>
                      <option value="push">Push</option>
                      <option value="legs">Legs</option>
                    </select>
                  </label>
                  <label className="set">
                    <span>Method</span>
                    <select value={newEx.method} onChange={(e) => setNewEx({ ...newEx, method: e.target.value as "bodyweight" | "two-set" })}>
                      <option value="two-set">Weighted (2-Set)</option>
                      <option value="bodyweight">Bodyweight</option>
                    </select>
                  </label>
                </div>
                <p className="muted">Weighted lifts start by finding your weight; bodyweight ones start with a max test.</p>
                <div className="actions">
                  <button
                    className="primary"
                    disabled={!newEx.name.trim()}
                    onClick={() => {
                      const ex = newExercise(newEx.name, newEx.movement, newEx.method, allEx.map((e) => e.id));
                      setCreated([...created, ex]);
                      setLifts([...lifts, ex.id]);
                      setNewEx(null);
                    }}
                  >
                    Add exercise
                  </button>
                  <button onClick={() => setNewEx(null)}>Cancel</button>
                </div>
              </div>
            ) : (
              <button className="link-btn" onClick={() => setNewEx({ name: "", movement: "pull", method: "two-set" })}>+ New exercise</button>
            )}
          </section>
        )}

        <section className="ed-block">
          <h3 className="sub">Routine steps</h3>
          <p className="muted">The check-off list in Start workout: warm-up, main and finish items.</p>
          {steps.map((s, i) => (
            <div key={s.id} className="ed-step card">
              <div className="ed-step-head">
                <select value={s.section} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, section: e.target.value as Step["section"] } : x)))} aria-label="Section">
                  {SECTIONS.map((sec) => <option key={sec.id} value={sec.id}>{sec.label}</option>)}
                </select>
                <button className="icon-btn" onClick={() => setSteps(move(steps, i, -1))} disabled={i === 0} aria-label={`Move ${s.name || "step"} up`}>↑</button>
                <button className="icon-btn" onClick={() => setSteps(move(steps, i, 1))} disabled={i === steps.length - 1} aria-label={`Move ${s.name || "step"} down`}>↓</button>
                <button className="icon-btn" onClick={() => setSteps(steps.filter((_, j) => j !== i))} aria-label={`Remove ${s.name || "step"}`}><CloseIcon /></button>
              </div>
              <input value={s.name} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Step, e.g. Couch stretch" aria-label="Step name" />
              <div className="grid-form">
                <input value={s.target ?? ""} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, target: e.target.value || undefined } : x)))} placeholder="Target, e.g. 2 × 30 s" aria-label="Target" />
                <input
                  inputMode="numeric"
                  value={s.seconds ?? ""}
                  onChange={(e) => {
                    const n = parseInt(e.target.value);
                    setSteps(steps.map((x, j) => (j === i ? { ...x, seconds: Number.isFinite(n) && n > 0 ? n : undefined } : x)));
                  }}
                  placeholder="Timer (seconds)"
                  aria-label="Timer seconds"
                />
              </div>
            </div>
          ))}
          <button className="link-btn" onClick={() => setSteps([...steps, { id: sid(), name: "", section: steps.length ? steps[steps.length - 1].section : "warmup" }])}>+ Add step</button>
        </section>

        {later.length > 0 && (
          <label className="ed-check">
            <input type="checkbox" checked={applyLater} onChange={(e) => setApplyLater(e.target.checked)} />
            <span>
              Also use these lifts, steps and minutes for the {later.length} later {later.length === 1 ? "session" : "sessions"} like this in the block ({later.map((l) => formatDay(l.start, false)).join(", ")}).
            </span>
          </label>
        )}

        <div className="actions editor-actions">
          <button className="primary big" disabled={busy || !title.trim() || !day} onClick={save}>{creating ? "Add session" : "Save changes"}</button>
          <button onClick={onClose}>Cancel</button>
        </div>
        {!creating && (
          confirmDelete ? (
            <div className="actions">
              <button className="danger" disabled={busy} onClick={remove}>Delete for good</button>
              <button onClick={() => setConfirmDelete(false)}>Keep it</button>
            </div>
          ) : (
            <button className="link-btn danger-link" onClick={() => setConfirmDelete(true)}>Delete this session</button>
          )
        )}
        <p className="muted small">Claude gets a note to update the plan doc to match.</p>
      </div>
    </div>
  );
}
