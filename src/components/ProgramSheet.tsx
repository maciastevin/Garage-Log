import { DialogKeys } from "./DialogKeys";
import { useMemo, useState } from "react";
import { CloseIcon } from "./Icons";
import { useData } from "../data/store";
import { addDays, formatDay, localToday, weekStart } from "../engine/dates";
import { applyLayout, copyWeek, currentLayout, KEY_LABEL, LAYOUT_KEYS, layoutWarnings, phaseOf, PROGRAMS, WEEKDAYS, type Layout, type LayoutKey } from "../engine/planEdit";
import "./SessionEditor.css";
import { useLadder } from "./Foundation";
import { liftArea, STAGE_LABEL, upperGates } from "../engine/foundation";
import { Meter } from "./Charts";

/** Switch the weekly layout for the rest of the block. */
export function ProgramSheet({ week, onClose }: { week: string; onClose: () => void }) {
  const { state, actions } = useData();
  const today = localToday();
  const now = currentLayout(state.items, week);
  const matching = PROGRAMS.find((p) => LAYOUT_KEYS.every((k) => p.layout[k] === now[k]));
  const [layout, setLayout] = useState<Layout>(now);
  const [programId, setProgramId] = useState(matching?.id ?? "custom");
  const thisMon = weekStart(today);
  const [from, setFrom] = useState<"this" | "next">("next");
  const fromDate = from === "this" ? today : addDays(thisMon, 7);
  const phase = phaseOf(state.items, fromDate) ?? phaseOf(state.items, today);
  const to = phase?.end ?? addDays(fromDate, 27);
  const changes = useMemo(() => applyLayout(state.items, layout, fromDate, to), [state.items, layout, fromDate, to]);
  const warnings = layoutWarnings(layout);
  const [busy, setBusy] = useState(false);

  const pickProgram = (id: string) => {
    setProgramId(id);
    const p = PROGRAMS.find((x) => x.id === id);
    if (p) setLayout(p.layout);
  };
  const setDay = (k: LayoutKey, v: string) => {
    setProgramId("custom");
    setLayout({ ...layout, [k]: v === "off" ? null : Number(v) });
  };

  async function apply() {
    setBusy(true);
    const name = PROGRAMS.find((p) => p.id === programId)?.name ?? "custom days";
    const desc = LAYOUT_KEYS.map((k) => `${KEY_LABEL[k]} ${layout[k] == null ? "off" : WEEKDAYS[layout[k]!]}`).join(", ");
    await actions.changePlan({ updates: changes }, `Switched to ${name} from ${formatDay(fromDate, false)} to ${formatDay(to, false)}: ${desc}`, true);
    setBusy(false);
    onClose();
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Change program">
        <DialogKeys onClose={onClose} />
      <header className="overlay-head">
        <div>
          <p className="eyebrow">{phase?.title ?? "Plan"}</p>
          <h2>Change program</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="overlay-body scroll editor">
        <MethodLadder />
        {!state.items.some((i) => i.kind === "session") ? (
          <section className="ed-block">
            <p>There's no plan to change yet.</p>
            <p className="muted">Make one with Get started on Today (pick how many days you train), then come back here to switch programs.</p>
            <div className="actions">
              <button onClick={onClose}>Close</button>
            </div>
          </section>
        ) : (
        <>
        <div className="program-list" role="radiogroup" aria-label="Program">
          {PROGRAMS.map((p) => (
            <button key={p.id} role="radio" aria-checked={programId === p.id} className={`program${programId === p.id ? " on" : ""}`} onClick={() => pickProgram(p.id)}>
              <span className="program-name">{p.name}</span>
              <span className="muted">{p.detail}</span>
            </button>
          ))}
        </div>

        <section className="ed-block">
          <h3 className="sub">Days{programId === "custom" ? " · custom" : ""}</h3>
          {LAYOUT_KEYS.map((k) => (
            <label key={k} className="layout-row">
              <span>{KEY_LABEL[k]}</span>
              <select value={layout[k] == null ? "off" : String(layout[k])} onChange={(e) => setDay(k, e.target.value)}>
                {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
                <option value="off">Off</option>
              </select>
            </label>
          ))}
          {warnings.map((w) => <p key={w} className="warn">{w}</p>)}
        </section>

        <div className="segmented" role="group" aria-label="Starting">
          <span className="muted">Starting</span>
          <div>
            <button className={from === "this" ? "on" : ""} aria-pressed={from === "this"} onClick={() => setFrom("this")}>Today</button>
            <button className={from === "next" ? "on" : ""} aria-pressed={from === "next"} onClick={() => setFrom("next")}>Next week</button>
          </div>
        </div>
        <p className="muted">
          {changes.length
            ? `${changes.length} session${changes.length === 1 ? "" : "s"} change between ${formatDay(fromDate, false)} and ${formatDay(to, false)}. Sessions left out are marked skipped, so switching back brings them back. Done sessions don't move.`
            : "Nothing changes: the plan already matches."}
        </p>
        <div className="actions editor-actions">
          <button className="primary big" disabled={busy || !changes.length} onClick={apply}>Save program</button>
          <button onClick={onClose}>Cancel</button>
        </div>
        <p className="muted small">Claude gets a note to update the plan doc to match.</p>
        </>
        )}
      </div>
    </div>
  );
}

/** Copy this week's sessions over next week's (with a confirm). */
export function CopyWeek({ week, onDone }: { week: string; onDone: () => void }) {
  const { state, actions } = useData();
  const { creates, removes } = useMemo(() => copyWeek(state.items, week), [state.items, week]);
  const next = addDays(weekStart(week), 7);
  // Not-done sessions already in the target week: all of them get replaced (same id) or removed.
  const replaced = state.items.filter((i) => i.kind === "session" && i.start >= next && i.start <= addDays(next, 6) && i.status !== "done").length;
  const [busy, setBusy] = useState(false);
  return (
    <div className="card copy-week" role="alertdialog" aria-label={`Copy the week of ${formatDay(weekStart(week), false)} to the next week`}>
      <p>
        Copy the week of {formatDay(weekStart(week), false)} ({creates.length} session{creates.length === 1 ? "" : "s"}) to the week of {formatDay(next, false)}?
        {replaced ? ` Its ${replaced} planned session${replaced === 1 ? " is" : "s are"} replaced.` : ""} Done sessions stay.
      </p>
      <div className="actions">
        <button
          className="primary"
          disabled={busy || !creates.length}
          onClick={async () => {
            setBusy(true);
            await actions.changePlan({ creates, removes }, `Copied the week of ${formatDay(weekStart(week), false)} to the week of ${formatDay(next, false)}`, true);
            setBusy(false);
            onDone();
          }}
        >
          Copy week
        </button>
        <button onClick={onDone}>Cancel</button>
      </div>
    </div>
  );
}

/** G4: the method ladder with its gates, and each lift by its area's rung. */
function MethodLadder() {
  const { state } = useData();
  const today = localToday();
  const l = useLadder(today);
  const g = upperGates(state.exercises);
  const now = g.specialize ? 2 : g.intensity ? 1 : 0;
  const rungs = [
    { name: "Bodyweight Method", gate: "4 sets at about half your max; +1 rep when the last set leaves 2" },
    { name: "2-Set Method", gate: "Gate: 15 pull-ups and 20 dips, clean, on a test" },
    { name: "Strength methods and skills", gate: "Gate: 10 pull-ups with 20 kg and 10 dips with 40 kg" },
  ];
  const lifts = state.exercises.filter((e) => ["pullups", "dips", "pushups", "squats", "hackSquat", "lunges", "gSplitSquat", "gReverseLunge"].includes(e.id) || e.isPullup);
  return (
    <section className="ed-block method-ladder" aria-label="Your method ladder">
      <p className="eyebrow">Your method ladder</p>
      {now === 0 && (
        <>
          <Meter label="Pull-ups max" value={g.pullups ?? 0} target={15} />
          <Meter label="Dips max" value={g.dips ?? 0} target={20} />
        </>
      )}
      <ol className="ml-rungs">
        {rungs.map((r, i) => (
          <li key={r.name} className={i === now ? "now" : i < now ? "past" : ""}>
            <span className="fd-title">{r.name}{i === now ? " · now" : ""}</span>
            <span className="muted">{r.gate}</span>
          </li>
        ))}
      </ol>
      {l.screened && lifts.length > 0 && (
        <>
          <p className="eyebrow">Each lift, by its area's rung</p>
          <ul className="ml-lifts">
            {lifts.map((e) => {
              const a = l.areas.find((x) => x.area === liftArea(e))!;
              return (
                <li key={e.id}>
                  <span>{e.name}</span>
                  <span className={`fd-rung st${a.stage}`}>{a.label} · {STAGE_LABEL[a.stage]}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p className="muted">A method unlocks when its gate is met on a test, not on a good day. You can move down a method any time.</p>
    </section>
  );
}
