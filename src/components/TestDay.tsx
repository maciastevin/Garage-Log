import { useMemo, useState } from "react";
import { useData } from "../data/store";
import { DialogKeys } from "./DialogKeys";
import { CheckIcon, CloseIcon } from "./Icons";
import { QualityTag } from "./Brand";
import { formatDay } from "../engine/dates";
import { parseClock } from "../engine/benchmarks";
import {
  CONDITIONS, QUALITY_TESTS, SIDE_GAP, TEST_DAYS, cooperVo2, sideGap, qualityResults, strengthFromExercises, testLocked, testResult,
  type QualityTest, type TestResult,
  needsCountChoice, withCountConditions,
} from "../engine/tests";
import { useLadder } from "./Foundation";
import "./TestDay.css";

/** Results for every quality, today, from the store. */
export function useQualityResults(today: string): TestResult[] {
  const { state } = useData();
  const l = useLadder(today);
  return useMemo(() => {
    const rs = qualityResults({ logs: state.logs, today, heightIn: state.settings.heightIn, ladder: l });
    return rs.map((r) => (r.test.id === "t-pullups-max" ? strengthFromExercises(r, state.exercises, state.logs, today) : r));
  }, [state.logs, state.exercises, state.settings.heightIn, today, l]);
}

function changeText(r: TestResult): string {
  if (r.value == null) return "";
  if (r.change == null) return r.previous == null ? "new" : "";
  if (r.change === 0) return "same";
  const unit = r.test.unit === "seconds" ? " s" : r.test.unit === "m" && r.test.id !== "t-cooper" ? " m" : "";
  return `${r.change > 0 ? "+" : "−"}${Math.abs(r.change)}${unit}`;
}

/** D1: the ten qualities as test results against their targets. Tap a row for its detail (D2). */
export function TenQualitiesCard({ today }: { today: string }) {
  const rs = useQualityResults(today);
  const [open, setOpen] = useState<null | string>(null);
  const [testDay, setTestDay] = useState(false);
  const tested = rs.filter((r) => r.date && r.test.day > 0).map((r) => r.date!).sort();
  return (
    <article className="card td-card">
      <div className="card-head">
        <h2>Ten qualities</h2>
        <button className="link-btn" onClick={() => setTestDay(true)}>Test day</button>
      </div>
      <p className="muted">{tested.length ? `Test results · last tested ${formatDay(tested[tested.length - 1], false)}` : "Test results · first tests in your next test week"}</p>
      <ul className="td-rows" aria-label="Ten qualities">
        {rs.map((r) => (
          <li key={r.test.id}>
            <button className="td-row" onClick={() => setOpen(r.test.id)}>
              <QualityTag quality={r.test.quality} />
              <span className="td-val">{r.text || "–"}</span>
              <span className="td-target">{r.targetLine}</span>
              <span className={`td-change${r.change != null && r.change > 0 ? " up" : r.change != null && r.change < 0 ? " down" : ""}`}>{changeText(r)}</span>
              {r.retest && <span className="td-note">{r.retest}</span>}
            </button>
          </li>
        ))}
      </ul>
      {open && <QualityDetail id={open} today={today} onClose={() => setOpen(null)} onTest={() => { setOpen(null); setTestDay(true); }} />}
      {testDay && <TestDay today={today} onClose={() => setTestDay(false)} />}
    </article>
  );
}

/** D2: one quality's test, history and target. */
function QualityDetail({ id, today, onClose, onTest }: { id: string; today: string; onClose: () => void; onTest: () => void }) {
  const rs = useQualityResults(today);
  const { state } = useData();
  const l = useLadder(today);
  const r = rs.find((x) => x.test.id === id)!;
  const dips = r.test.id === "t-pullups-max" ? testResult(QUALITY_TESTS.find((t) => t.id === "t-dips-max")!, { logs: state.logs, today }) : null;
  const locked = testLocked(r.test, l);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="qd-h">
      <DialogKeys onClose={onClose} />
      <header className="overlay-head">
        <div>
          <p className="eyebrow"><QualityTag quality={r.test.quality} /></p>
          <h2 id="qd-h">{r.test.name}</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="overlay-body scroll td">
        <div className="td-hero">
          <span className="td-big">{r.text || "–"}</span>
          {r.targetLine && <span className="muted">{r.targetLine}{r.metTarget ? " · reached" : ""}</span>}
        </div>
        {r.retest && <p className="callout caution">{r.retest}</p>}
        <p>{r.test.how}</p>
        {dips && <p className="muted">Dips: {dips.text || "not tested yet"} · goal 20</p>}
        {(() => {
          if (r.test.id !== "t-shuttle-5105") return null;
          const lastLog = state.logs.filter((x) => x.kind === "benchmark" && x.benchmarkId === r.test.id).sort((a, b) => b.date.localeCompare(a.date))[0];
          const g = sideGap(lastLog?.test);
          if (!g) return <p className="muted">Time it both ways (left turn first, right turn first): a gap between sides shows a weaker direction.</p>;
          if (g.gap < SIDE_GAP) return <p className="muted">Both directions within {g.gap} s: even.</p>;
          const hips = l.areas.find((a) => a.area === "hips")!;
          return (
            <p className="callout caution">
              A {g.gap} s side gap: starting with a {g.slower} turn is slower.
              {hips.stage === 2 ? " It fits your hips and legs being at Correct: the hip drills work on it, and the gap is retested with the shuttle." : " Single-leg balance and lateral shuffles on the slower side close it."}
            </p>
          );
        })()}
        {r.history.length > 0 && (
          <>
            <p className="eyebrow">History</p>
            <ul className="td-history">
              {[...r.history].reverse().map((h) => (
                <li key={h.date + h.value}><span>{formatDay(h.date, false)}</span><span className="mono">{h.value}{h.note ? ` · ${h.note}` : ""}{h.counted === false ? " · not counted" : ""}</span></li>
              ))}
            </ul>
          </>
        )}
        {locked && <p className="callout caution">{locked}.</p>}
        {r.test.day > 0 ? (
          <button className="primary" onClick={onTest}>Open test day</button>
        ) : (
          <p className="muted">{r.test.id === "t-ffmi" ? (state.settings.heightIn ? "Updates with every weigh-in that has body fat." : "Set your height in Settings to see this.") : "Updates with every foundation screen and retest."}</p>
        )}
      </div>
    </div>
  );
}

/** C2: the 3-day test week. Pick a day, then a test; each result saves with its conditions. */
export function TestDay({ today, onClose }: { today: string; onClose: () => void }) {
  const l = useLadder(today);
  const { state } = useData();
  const [day, setDay] = useState<1 | 2 | 3>(1);
  const [test, setTest] = useState<QualityTest | null>(null);
  const doneToday = new Set(state.logs.filter((x) => x.kind === "benchmark" && x.date === today).map((x) => x.benchmarkId));
  if (test) return <TestEntry test={test} today={today} onBack={() => setTest(null)} onClose={onClose} />;
  const tests = QUALITY_TESTS.filter((t) => t.day === day);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="tw-h">
      <DialogKeys onClose={onClose} />
      <header className="overlay-head">
        <div>
          <p className="eyebrow">Test week · 3 days</p>
          <h2 id="tw-h">Test day</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="overlay-body scroll td">
        <div className="segmented" role="group" aria-label="Test day">
          <div>
            {TEST_DAYS.map((d) => (
              <button key={d.day} className={d.day === day ? "on" : ""} aria-pressed={d.day === day} onClick={() => setDay(d.day)}>{d.title}</button>
            ))}
          </div>
        </div>
        <p className="muted">{TEST_DAYS[day - 1].note}. Same conditions every time: 48 h rest for the area (72 h for legs), the same warm-up, clean reps only.</p>
        {day === 1 && l.screened && (
          <p className="callout">Start with the screen retest from Your ladder on Today{l.nextRetest ? ` (due ${formatDay(l.nextRetest, false)})` : ""}.</p>
        )}
        {tests.map((t, i) => {
          const locked = testLocked(t, l);
          const done = doneToday.has(t.id);
          return (
            <button key={t.id} className="row-btn td-test" disabled={!!locked} onClick={() => setTest(t)}>
              <span className="td-num">{done ? <CheckIcon /> : i + 1}</span>
              <span>
                <span className="fd-title">{t.name}</span>
                <span className="muted">{locked ?? (done ? "Saved today" : t.targetText ?? (t.target != null ? `Target ${t.target}${t.unit === "reps" ? "+" : t.unit === "seconds" ? " s" : ""}` : "Your starting number"))}</span>
              </span>
              <QualityTag quality={t.quality} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

const STEP: Record<string, number> = { reps: 1, seconds: 1, m: 0.01 };

function TestEntry({ test, today, onBack, onClose }: { test: QualityTest; today: string; onBack: () => void; onClose: () => void }) {
  const { state, actions } = useData();
  const raw = testResult(test, { logs: state.logs, today, heightIn: state.settings.heightIn });
  const r = test.id === "t-pullups-max" ? strengthFromExercises(raw, state.exercises, state.logs, today) : raw;
  const decimals = test.unit === "seconds" && test.id !== "t-lsit" ? 2 : test.unit === "m" && test.id !== "t-cooper" && test.id !== "t-allout-60" ? 2 : 0;
  const [text, setText] = useState(r.value != null ? String(r.value) : "");
  const [conds, setConds] = useState<string[]>([]);
  const [hrEnd, setHrEnd] = useState("");
  const [hr1, setHr1] = useState("");
  const sides = test.id === "t-shuttle-5105";
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const sideVals = [Number(left), Number(right)].filter((v) => v > 0);
  const value = sides ? (sideVals.length ? Math.min(...sideVals) : null) : test.unit === "seconds" && test.id === "t-lsit" ? parseClock(text) : Number(text) > 0 ? Number(text) : null;
  const step = test.id === "t-cooper" || test.id === "t-allout-60" ? 10 : STEP[test.unit] ?? 1;
  const bump = (d: number) => {
    const v = Math.max(0, (value ?? 0) + d);
    setText(String(Math.round(v * 10 ** decimals) / 10 ** decimals));
  };
  const vs = value != null && test.target != null && test.id !== "t-cooper"
    ? (test.better === "higher" ? value >= test.target : value <= test.target) ? "At or past target" : "Below target"
    : null;

  async function save(conditions = conds) {
    if (value == null) return;
    // Never store an uncounted result without the choice (page review, Dec 18).
    if (!asking && needsCountChoice(conditions)) return setAsking(true);
    setBusy(true);
    try {
      await actions.addLog({
        date: today, kind: "benchmark", benchmarkId: test.id, value, title: test.name,
        test: {
          conditions,
          ...(hrEnd && hr1 ? { hrEnd: Number(hrEnd), hr1: Number(hr1) } : {}),
          ...(sides && Number(left) > 0 ? { left: Number(left) } : {}),
          ...(sides && Number(right) > 0 ? { right: Number(right) } : {}),
        },
      });
      onBack();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="te-h">
      <DialogKeys onClose={onClose} />
      <header className="overlay-head">
        <div>
          <p className="eyebrow">Test week · day {test.day}</p>
          <h2 id="te-h">{test.name}</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="overlay-body scroll td">
        <p><QualityTag quality={test.quality} /></p>
        <p className="eyebrow">How</p>
        <p>{test.how} Video from the side.</p>
        <p className="muted">
          {r.targetLine ? `Target ${r.targetLine.replace(/^goal /, "")}` : "No target yet: this sets your starting number"} · last test: {r.value != null ? `${r.text} (${formatDay(r.date!, false)})` : "— (first time)"}
        </p>
        <p className="eyebrow">Before you start</p>
        <div className="td-conds">
          {CONDITIONS.map((c) => (
            <label key={c.id} className="td-cond">
              <input type="checkbox" checked={conds.includes(c.id)} onChange={(e) => setConds((x) => (e.target.checked ? [...x, c.id] : x.filter((y) => y !== c.id)))} />
              <span>{c.label}</span>
            </label>
          ))}
        </div>
        <p className="eyebrow">{test.unit === "reps" ? "Clean reps" : test.id === "t-cooper" ? "Distance in 12 min (m)" : test.id === "t-allout-60" ? "Distance in 60 s (m)" : test.unit === "m" ? "Distance (m)" : "Time (s)"}</p>
        {sides ? (
          <div className="td-hr">
            <label>Left turn first, best of 2 (s)<input inputMode="decimal" value={left} onChange={(e) => setLeft(e.target.value)} /></label>
            <label>Right turn first, best of 2 (s)<input inputMode="decimal" value={right} onChange={(e) => setRight(e.target.value)} /></label>
            {sideVals.length === 2 && <p className="muted">Result {value} s · side gap {Math.round(Math.abs(Number(left) - Number(right)) * 100) / 100} s</p>}
          </div>
        ) : (
        <div className="td-stepper">
          <button aria-label="Less" onClick={() => bump(-step)}>−</button>
          <input aria-label={test.name} inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder="0" />
          <button aria-label="More" onClick={() => bump(step)}>+</button>
        </div>
        )}
        {test.id === "t-cooper" && value != null && <p className="muted">VO2 max ≈ {cooperVo2(value)} · goal 50+</p>}
        {vs && <p className={vs.startsWith("At") ? "saved" : "muted"}>{vs}</p>}
        {test.id === "t-allout-60" && (
          <div className="td-hr">
            <label>Heart rate at the finish<input inputMode="numeric" value={hrEnd} onChange={(e) => setHrEnd(e.target.value)} /></label>
            <label>1 minute later<input inputMode="numeric" value={hr1} onChange={(e) => setHr1(e.target.value)} /></label>
            {Number(hrEnd) > 0 && Number(hr1) > 0 && <p className="muted">Drop of {Number(hrEnd) - Number(hr1)} bpm · target 30+</p>}
          </div>
        )}
        {asking ? (
          <div className="td-count" role="group" aria-label="Count this result?">
            <p className="fd-title">Count this result?</p>
            <p className="muted">It counts only when you were rested and did the same warm-up, so tests compare like with like.</p>
            <button className="primary go" disabled={busy} onClick={() => save(withCountConditions(conds))}>Yes, rested and warmed up</button>
            <button disabled={busy} onClick={() => save(conds)}>Log it, don't count</button>
          </div>
        ) : (
          <div className="fd-nav">
            <button onClick={onBack}>Back</button>
            <button className="primary go" disabled={value == null || busy} onClick={() => save()}>{busy ? "Saving…" : "Save result"}</button>
          </div>
        )}
      </div>
    </div>
  );
}
