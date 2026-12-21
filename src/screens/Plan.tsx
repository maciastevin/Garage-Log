import { DialogKeys } from "../components/DialogKeys";
import { PostureWarmupCard } from "../components/PostureWarmupCard";
import "../components/PostureCheck.css";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "../components/Icons";
import { useData } from "../data/store";
import { addDays, daysBetween, formatDay, inRange, localDayOf, localToday, toDays, weekStart, phaseProgress } from "../engine/dates";
import { doneOn } from "./Today";
import { KM_PER_MI, type PlanItem } from "../data/model";
import { moveSession, nextRace, openingWeek, skippedOn, swapSessions, weekBalance, balanceShares, raceReadiness } from "../engine/plan";
import { QUALITIES, type Quality } from "../engine/qualities";
import { CloseIcon } from "../components/Icons";
import { ClaudeLabel, Tags } from "../components/Brand";
import { itemQualities } from "../engine/qualities";
import { exercisesForSession } from "../engine/session";
import { SessionEditor } from "../components/SessionEditor";
import { CopyWeek, ProgramSheet } from "../components/ProgramSheet";

import { useLadder, headline } from "../components/Foundation";
import "./Plan.css";
import { blockWeeks } from "../engine/block";
import { PROGRAMS, planBreaks, starterPlan } from "../engine/planEdit";
import { phaseStep, seasonNote } from "../engine/block";
import { STAGE_LABEL } from "../engine/foundation";
import { Meter } from "../components/Charts";

export default function Plan() {
  const { state } = useData();
  const today = localToday();
  const [view, setView] = useState<"week" | "road">("week");
  // A plan made late in the week starts next Monday: open on its first week, not seven empty days.
  const opening = openingWeek(state.items, today);
  const [week, setWeek] = useState(opening?.week ?? weekStart(today));
  const [acting, setActing] = useState<{ item: PlanItem; day: string } | null>(null);
  const [editing, setEditing] = useState<{ item?: PlanItem; date?: string } | null>(null);
  const [program, setProgram] = useState(false);
  const [copying, setCopying] = useState(false);

  const phases = useMemo(() => state.items.filter((i) => i.kind === "phase").sort((a, b) => a.start.localeCompare(b.start)), [state.items]);
  const milestones = useMemo(
    () => state.items.filter((i) => i.kind === "milestone").sort((a, b) => a.start.localeCompare(b.start)),
    [state.items]
  );
  const current = phases.find((p) => inRange(today, p.start, p.end)) ?? phases.find((p) => p.start > today);
  const weekPhase = phases.find((p) => inRange(addDays(week, 3), p.start, p.end));
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const exFor = (i: PlanItem) => (i.area === "Strength" ? exercisesForSession(i.title, state.exercises, i.exercises) : []);
  const balance = useMemo(() => weekBalance(state.items, week, exFor), [state.items, state.exercises, week]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section>
      <h1>Plan</h1>
      <div className="segmented view-switch" role="group" aria-label="Plan view">
        <div>
          <button className={view === "week" ? "on" : ""} aria-pressed={view === "week"} onClick={() => setView("week")}>This week</button>
          <button className={view === "road" ? "on" : ""} aria-pressed={view === "road"} onClick={() => setView("road")}>Season</button>
        </div>
      </div>

      {view === "week" && (
        <>
      <BlockCard today={today} />
      {current && (
        <article className="card">
          <p className="eyebrow">{inRange(today, current.start, current.end) ? "Current phase" : `Starts ${formatDay(current.start)}`}</p>
          <h2>{current.title}</h2>
          <p>{current.detail}</p>
          {inRange(today, current.start, current.end) && (
            <PhaseBar start={current.start} end={current.end} today={today} />
          )}
        </article>
      )}

      <PostureWarmupCard />

      <article className="card">
        <div className="card-head">
          <button className="icon-btn" onClick={() => setWeek(addDays(week, -7))} aria-label="Previous week"><ChevronLeft /></button>
          <h2 style={{ fontSize: "var(--fs-xl)" }}>Week of {formatDay(week, false)}</h2>
          <button className="icon-btn" onClick={() => setWeek(addDays(week, 7))} aria-label="Next week"><ChevronRight /></button>
        </div>
        <BalanceBar minutes={balance.minutes} total={balance.total} target={weekPhase?.targetMix} />
        <div className="plan-tools">
          <button onClick={() => setProgram(true)}>Change program</button>
          {state.items.some((i) => i.kind === "session" && i.start >= week && i.start <= addDays(week, 6) && i.end <= addDays(week, 6)) && (
            <button onClick={() => setCopying(!copying)} aria-expanded={copying}>Copy this week to the next</button>
          )}
        </div>
        {copying && <CopyWeek week={week} onDone={() => setCopying(false)} />}
        {opening?.startsOn && week < opening.week && (
          <p className="plan-starts">
            Your plan starts {formatDay(opening.startsOn)}.{" "}
            <button className="link-btn" onClick={() => setWeek(opening.week)}>Go to that week</button>
          </p>
        )}
        {!state.items.some((i) => i.kind === "session") && (
          <MakeMyPlan />
        )}
        {(() => {
          // A routine that spans days (morning mobility) is one row with a day strip, not a copy on all seven days.
          const routines = state.items.filter((i) => i.kind === "session" && i.start !== i.end && i.start <= days[6] && i.end >= days[0]);
          if (!routines.length) return null;
          return (
            <ul className="routines">
              {routines.map((r) => (
                <li key={r.id} className="routine">
                  <span className="day-session">
                    <span>{r.title}</span>
                    <Tags qualities={itemQualities(r, exFor(r))} area={r.area} />
                  </span>
                  <span className="routine-days" role="group" aria-label={`${r.title} by day`}>
                    {days.map((d) => {
                      const on = inRange(d, r.start, r.end);
                      const isDone = on && doneOn(r, d, state.logs);
                      const skip = on && skippedOn(r, d);
                      const state_ = !on ? "off" : isDone ? "done" : skip ? "skipped" : "todo";
                      return (
                        <button
                          key={d}
                          className={`routine-day ${state_}${d === today ? " today" : ""}`}
                          disabled={!on}
                          aria-label={`${formatDay(d)}: ${state_ === "off" ? "not in the routine" : state_ === "todo" ? "to do" : state_}. Change`}
                          onClick={() => setActing({ item: r, day: d })}
                        >
                          <span aria-hidden="true">{formatDay(d).slice(0, 1)}</span>
                          <span aria-hidden="true" className="routine-mark">{state_ === "done" ? "✓" : state_ === "skipped" ? "–" : "·"}</span>
                        </button>
                      );
                    })}
                  </span>
                </li>
              ))}
            </ul>
          );
        })()}
        <ul className="week">
          {days.map((d) => {
            const sessions = state.items.filter((i) => i.kind === "session" && i.start === i.end && inRange(d, i.start, i.end));
            return (
              <li key={d} className={d === today ? "day today" : "day"}>
                <span className="day-name">
                  {/* Design C: weekday small, date big; the full date stays for screen readers */}
                  <span className="sr-only">{formatDay(d)}</span>
                  <span className="day-dow" aria-hidden="true">{formatDay(d).slice(0, 3)}</span>
                  <span className="day-num" aria-hidden="true">{Number(d.slice(8))}</span>
                </span>
                <div className="day-body">
                {sessions.length === 0 ? (
                  <span className="muted">Rest</span>
                ) : (
                  <ul>
                    {sessions.map((s) => {
                      const done = doneOn(s, d, state.logs);
                      const skipped = skippedOn(s, d);
                      return (
                        <li key={s.id} className={done || skipped ? "done" : ""}>
                          <span className="day-session">
                            <span className={skipped ? "skipped" : ""}>{s.title}{skipped ? " · skipped" : ""}</span>
                            <Tags qualities={itemQualities(s, exFor(s))} area={s.area} />
                          </span>
                          <span className="row-end">
                            {done && <span className="tick" aria-label="done">✓</span>}
                            <button className="icon-btn more-btn" aria-label={done ? `Edit ${s.title}` : `Edit, move, swap or skip ${s.title}`} onClick={() => setActing({ item: s, day: d })}>⋯</button>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <button className="link-btn add-day" onClick={() => setEditing({ date: d })} aria-label={`Add a session on ${formatDay(d)}`}>+ Add</button>
                </div>
              </li>
            );
          })}
        </ul>
      </article>
        </>
      )}

      {view === "road" && <Season phases={phases} milestones={milestones} race={nextRace(state.items, today)} today={today} />}

      {acting && (
        <SessionActions
          item={acting.item}
          day={acting.day}
          week={days}
          onClose={() => setActing(null)}
          onEdit={() => {
            setEditing({ item: acting.item });
            setActing(null);
          }}
        />
      )}
      {editing && <SessionEditor item={editing.item} date={editing.date} onClose={() => setEditing(null)} />}
      {program && <ProgramSheet week={week} onClose={() => setProgram(false)} />}

      <ClaudePanel />
    </section>
  );
}

function PhaseBar({ start, end, today }: { start: string; end: string; today: string }) {
  const total = daysBetween(start, end) + 1;
  const day = daysBetween(start, today) + 1;
  return (
    <div className="meter">
      <div className="meter-head"><span>{phaseProgress(start, end, today).replace(/^./, (c) => c.toUpperCase())}</span><span className="meter-num">{Math.round((day / total) * 100)}%</span></div>
      <div className="meter-track"><div className="meter-fill" style={{ width: `${(day / total) * 100}%` }} /></div>
    </div>
  );
}

function Timeline({
  phases,
  milestones,
  today,
}: {
  phases: { id: string; title: string; start: string; end: string }[];
  milestones: { id: string; title: string; start: string }[];
  today: string;
}) {
  if (phases.length === 0) return <p className="muted">No phases yet.</p>;
  const first = [phases[0].start, ...milestones.map((m) => m.start)].sort()[0];
  const last = [phases[phases.length - 1].end, ...milestones.map((m) => m.start)].sort().reverse()[0];
  const a = toDays(first);
  const b = Math.max(toDays(last), a + 1);
  const pct = (iso: string) => ((toDays(iso) - a) / (b - a)) * 100;
  return (
    <div className="timeline">
      {phases.map((p) => (
        <div key={p.id} className="tl-row">
          <span className="tl-label">{p.title.replace(/ · .*/, "")}</span>
          <div className="tl-track">
            <div className="tl-bar" style={{ left: `${pct(p.start)}%`, width: `${Math.max(1, pct(p.end) - pct(p.start))}%` }} title={p.title} />
          </div>
        </div>
      ))}
      <div className="tl-row">
        <span className="tl-label">Races</span>
        <div className="tl-track">
          {milestones.map((m) => (
            <span key={m.id} className="tl-dot" style={{ left: `${pct(m.start)}%` }} title={`${m.title} · ${m.start}`} />
          ))}
          {today >= first && today <= last && (
            <span className="tl-today" style={{ left: `${pct(today)}%` }} title="Today" />
          )}
        </div>
      </div>
      <p className="muted">{formatDay(first, false)} → {formatDay(last, false)}. Dots are races. The white line is today.</p>
    </div>
  );
}

function ClaudePanel() {
  const { state } = useData();
  // The app's own "Plan changed in the app…" messages are housekeeping for Claude, not notes you wrote.
  const all = [...state.requests].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const auto = all.filter((r) => r.text.startsWith("Plan changed in the app"));
  const requests = all.filter((r) => !r.text.startsWith("Plan changed in the app"));
  const autoOpen = auto.filter((r) => r.status === "open").length;
  const tasks = state.items.filter((i) => i.kind === "task").sort((a, b) => a.end.localeCompare(b.end));
  const activity = [...state.activity].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8);
  return (
    <article className="card">
      <p className="eyebrow">Optional</p>
      <h2>Claude</h2>
      <h3 className="sub">Notes for Claude</h3>
      {autoOpen > 0 && (
        <p className="muted">{autoOpen === 1 ? "1 plan change" : `${autoOpen} plan changes`} made here will be copied into your plan doc at Claude's next review.</p>
      )}
      {requests.length === 0 ? (
        <p className="muted">None yet. Tap the note icon at the top to leave Claude a note.</p>
      ) : (
        <ul className="plain">
          {requests.map((r) => (
            <li key={r.id}>
              <span className={`pill ${r.status}`}>{r.status === "open" ? "Waiting" : r.status === "done" ? "Answered" : r.status}</span> {r.text}
              {r.reply && (
                <div className="claude-box" style={{ marginTop: 6 }}>
                  <ClaudeLabel>Claude reply</ClaudeLabel>
                  <p>{r.reply}</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {tasks.length > 0 && <h3 className="sub">To-dos</h3>}
      <ul className="plain">
        {tasks.map((t) => (
          <li key={t.id} className={t.status === "done" ? "past" : ""}>
            {t.owner === "claude" ? <ClaudeLabel /> : <span className="pill">You</span>} {t.title}
            <span className="mono muted"> · by {formatDay(t.end, false)}</span>
          </li>
        ))}
      </ul>
      {activity.length > 0 && <h3 className="sub">Recent activity</h3>}
      <ul className="plain small">
        {activity.map((a) => (
          <li key={a.id}>
            <span className="mono muted">{formatDay(localDayOf(a.at), false)}{a.who === "me" ? "" : ` · ${a.who === "claude" ? "Claude" : a.who}`}</span> {a.text}
          </li>
        ))}
      </ul>
    </article>
  );
}

/** PL-1 Season: the next race, phases in order, races and milestones, the season timeline. */
function Season({ phases, milestones, race, today }: { phases: PlanItem[]; milestones: PlanItem[]; race: PlanItem | null; today: string }) {
  const { state } = useData();
  const l = useLadder(today);
  const n = race ? daysBetween(today, race.start) : 0;
  const ready = useMemo(() => raceReadiness(state.logs, state.items, today), [state.logs, state.items, today]);
  const km = state.settings.distanceUnit === "km";
  const correct = l.areas.filter((a) => a.stage === 2).map((a) => a.label.toLowerCase());
  return (
    <>
      {race && (
        <article className="card season-hero">
          <p className="eyebrow">Road to {formatDay(race.start, false)}</p>
          <div className="season-count">
            <span className="season-days">{Math.max(0, n)}</span>
            <span className="muted">{n === 0 ? "race day" : n === 1 ? "day" : "days"}</span>
          </div>
          <h2>{race.title}</h2>
        </article>
      )}
      <article className="card">
        <h2>Blocks</h2>
        {phases.length === 0 && <p className="muted">No phases yet. A plan from Get started, or one Claude builds with you, adds them here.</p>}
        <ol className="season-blocks">
          {phases.map((p) => {
            const now = inRange(today, p.start, p.end);
            const step = phaseStep(p);
            return (
              <li key={p.id} className={`${p.end < today ? "past" : now ? "now" : ""} step-${step ?? "none"}`} aria-current={now ? "true" : undefined}>
                <span className="phase-title">{p.title}{now ? " · now" : ""}</span>
                <span className="mono muted">{formatDay(p.start, false)} – {formatDay(p.end, false)}{step ? ` · ${STAGE_LABEL[step]}` : ""}</span>
                {p.detail && <span className="muted">{p.detail}</span>}
              </li>
            );
          })}
        </ol>
        {phases.length > 0 && <p className="callout">{seasonNote(phases, correct, today)}</p>}
      </article>
      {ready.length > 0 && (
        <article className="card">
          <h2>Race readiness</h2>
          <p className="muted">Longest run in the last 4 weeks against each race.</p>
          {ready.map((r) => (
            <Meter key={r.id} label={`${r.title} · ${r.days} days`} value={km ? Math.round(r.longest * KM_PER_MI * 10) / 10 : r.longest} target={km ? Math.round(r.miles * KM_PER_MI * 10) / 10 : r.miles} suffix={` ${state.settings.distanceUnit}`} />
          ))}
        </article>
      )}
      <article className="card">
        <h2>Races and milestones</h2>
        {milestones.length === 0 && <p className="muted">No races yet. Tell Claude your race and date with the note icon at the top, and it lands here with a countdown.</p>}
        <ul className="milestones">
          {milestones.map((m) => {
            const d = daysBetween(today, m.start);
            return (
              <li key={m.id} className={m.status === "done" || d < 0 ? "past" : ""}>
                <Tags qualities={itemQualities(m)} area={m.area} />
                <span className="m-title">{m.title}</span>
                <span className="m-when">
                  {m.status === "done" ? "Done" : d < 0 ? formatDay(m.start, false) : d === 0 ? "Today" : `${d} days`}
                </span>
              </li>
            );
          })}
        </ul>
      </article>

      <article className="card">
        <h2>Season</h2>
        <Timeline phases={phases} milestones={milestones.filter((m) => m.area === "Race")} today={today} />
      </article>
    </>
  );
}

/** PL-2: minutes per quality this week, with the phase's target mix as ticks. */
function BalanceBar({ minutes, total, target }: { minutes: Record<Quality, number>; total: number; target?: Partial<Record<Quality, number>> }) {
  const shares = balanceShares(minutes);
  const present = QUALITIES.filter((q) => minutes[q] > 0);
  if (!total) return null;
  let acc = 0;
  return (
    <div className="balance">
      <div className="balance-bar" role="img" aria-label={`Week balance: ${present.map((q) => `${q} ${shares[q]}%`).join(", ")}`}>
        {present.map((q) => (
          <span key={q} className={`seg q-${q}`} style={{ width: `${(minutes[q] / total) * 100}%` }} />
        ))}
        {target &&
          QUALITIES.filter((q) => target[q]).map((q) => {
            acc += target[q] ?? 0;
            return <i key={q} className="target-tick" style={{ left: `${Math.min(100, acc)}%` }} title={`${q} target ${target[q]}%`} />;
          })}
      </div>
      <div className="balance-legend">
        {present.map((q) => (
          <span key={q} className={`tag q-${q}`}>{q} {Math.round(minutes[q])}m{target?.[q] != null ? ` · ${shares[q]}% / ${target[q]}%` : ""}</span>
        ))}
      </div>
    </div>
  );
}

/** PL-3: move to another day, swap with another session this week, or skip. */
function SessionActions({ item, day, week, onClose, onEdit }: { item: PlanItem; day: string; week: string[]; onClose: () => void; onEdit: () => void }) {
  const { state, actions } = useData();
  const [to, setTo] = useState(addDays(day, 1));
  const [swapWith, setSwapWith] = useState("");
  const multi = item.start !== item.end;
  const others = state.items.filter(
    (i) => i.kind === "session" && i.id !== item.id && i.start === i.end && i.start >= week[0] && i.start <= week[6] && i.status !== "done"
  );
  const skipped = skippedOn(item, day);
  const dayOnly = multi && item.status !== "skipped";
  const doneDay = doneOn(item, day, state.logs);
  const done = async (p: Promise<unknown>) => {
    await p;
    onClose();
  };
  return (
    <div className="menu-scrim" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={`Change ${item.title}`} onClick={(e) => e.stopPropagation()}>
        <DialogKeys onClose={onClose} />
        <div className="row-between">
          <div>
            <p className="eyebrow">{formatDay(day)}</p>
            <h2 style={{ fontSize: "var(--fs-xl)" }}>{item.title}</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
        </div>
        <button className="primary big" style={{ width: "100%", margin: "8px 0 4px" }} onClick={onEdit}>Edit session</button>
        {doneDay ? (
          <p className="muted">Done {formatDay(day, false)}. Editing changes the plan, not what you logged; change a log in the Log tab.</p>
        ) : skipped ? (
          <div className="actions">
            <button
              onClick={() =>
                done(
                  dayOnly
                    ? actions.updateItem(item.id, { skippedDays: (item.skippedDays ?? []).filter((x) => x !== day) })
                    : actions.updateItem(item.id, { status: "todo" })
                )
              }
            >
              {dayOnly ? `Restore ${formatDay(day, false)}` : "Restore"}
            </button>
          </div>
        ) : multi ? (
          // A routine runs every day of the block: skip one day; moving or skipping the block is a plan change.
          <>
            <p className="muted">This routine runs {formatDay(item.start, false)} – {formatDay(item.end, false)}.</p>
            <h3 className="sub">Skip</h3>
            <button className="danger" onClick={() => done(actions.updateItem(item.id, { skippedDays: [...new Set([...(item.skippedDays ?? []), day])] }))}>
              Skip {formatDay(day, false)} only
            </button>
          </>
        ) : (
          <>
            <h3 className="sub">Move</h3>
            <div className="actions" style={{ marginTop: 0 }}>
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Move to date" />
              <button onClick={() => to && done(actions.updateItem(item.id, moveSession(item, to)))}>Move</button>
            </div>
            {!multi && <p className="muted">Missed it? Move it to the next day; the week just runs one day longer.</p>}
            {!multi && others.length > 0 && (
              <>
                <h3 className="sub">Swap with</h3>
                <div className="actions" style={{ marginTop: 0 }}>
                  <select value={swapWith} onChange={(e) => setSwapWith(e.target.value)} aria-label="Swap with">
                    <option value="">Choose a session</option>
                    {others.map((o) => <option key={o.id} value={o.id}>{formatDay(o.start)} · {o.title}</option>)}
                  </select>
                  <button
                    disabled={!swapWith}
                    onClick={() => {
                      const other = others.find((o) => o.id === swapWith);
                      if (!other) return;
                      const [a, b] = swapSessions(item, other);
                      done(Promise.all([actions.updateItem(item.id, a), actions.updateItem(other.id, b)]));
                    }}
                  >
                    Swap
                  </button>
                </div>
              </>
            )}
            <h3 className="sub">Skip</h3>
            <p className="muted">Moving is usually better than skipping. Skip only when the session truly won't happen.</p>
            <button className="danger" onClick={() => done(actions.updateItem(item.id, { status: "skipped" }))}>Skip this session</button>
          </>
        )}
      </div>
    </div>
  );
}

/** C1: the block's weeks by job (break, evaluate, correct and build, test week) and why it looks this way. */
function BlockCard({ today }: { today: string }) {
  const { state } = useData();
  const l = useLadder(today);
  const correcting = l.areas.some((a) => a.stage === 2);
  const b = useMemo(() => blockWeeks(state.items, today, correcting, l.screened), [state.items, today, correcting, l.screened]);
  if (!b) return null;
  return (
    <article className="card block-card">
      <p className="eyebrow">{b.phase.title} · {formatDay(b.phase.start, false)} – {formatDay(b.phase.end, false)}</p>
      <ol className="block-weeks">
        {b.weeks.map((w) => (
          <li key={w.n} className={`job-${w.job}${w.current ? " current" : ""}`} aria-current={w.current ? "true" : undefined}>
            <span className="mono">Wk {w.n}</span>
            <span className="block-job">{w.label}</span>
            <span className="muted">{formatDay(w.start, false)} – {formatDay(w.end, false)}</span>
          </li>
        ))}
      </ol>
      <p className="eyebrow">Why this block looks like this</p>
      <p className="muted">
        {!l.screened
          ? "No foundation screen yet: the evaluate week sets where each area starts."
          : correcting
            ? `At Correct: ${l.areas.filter((a) => a.stage === 2).map((a) => a.label.toLowerCase()).join(" and ")}, so every session carries those drills. ${headline(l)}`
            : `Every area is past Correct. ${headline(l)}`}
      </p>
    </article>
  );
}

/** Page review (Dec 19), Plan fix 1: the empty Plan makes the starter itself, with copy that matches it. */
function MakeMyPlan() {
  const { state, actions } = useData();
  const [program, setProgram] = useState(PROGRAMS[0].id);
  const [busy, setBusy] = useState(false);
  async function make() {
    setBusy(true);
    try {
      const p = PROGRAMS.find((x) => x.id === program)!;
      await actions.changePlan({ creates: starterPlan(program, localToday(), planBreaks(state.items)) }, `Starter plan created: ${p.name}`, true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="make-plan">
      <p className="muted">No plan yet. Make my plan builds a starter: a foundation check week, baseline tests, a build week and a lighter test week, with any break kept to easy movement. Or add sessions day by day below.</p>
      <div className="chips-row" role="group" aria-label="Days a week">
        {PROGRAMS.map((p) => (
          <button key={p.id} className={program === p.id ? "chip on" : "chip"} aria-pressed={program === p.id} onClick={() => setProgram(p.id)}>{p.name}</button>
        ))}
      </div>
      <button className="primary" disabled={busy} onClick={make}>{busy ? "Making…" : "Make my plan"}</button>
    </div>
  );
}
