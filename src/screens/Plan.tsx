import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "../components/Icons";
import { useData } from "../data/store";
import { addDays, daysBetween, formatDay, inRange, localToday, toDays, weekStart } from "../engine/dates";
import { doneOn } from "./Today";
import { ClaudeLabel, Tags } from "../components/Brand";
import { itemQualities } from "../engine/qualities";
import { exercisesForSession } from "../engine/session";

export default function Plan() {
  const { state } = useData();
  const today = localToday();
  const [week, setWeek] = useState(weekStart(today));

  const phases = useMemo(() => state.items.filter((i) => i.kind === "phase").sort((a, b) => a.start.localeCompare(b.start)), [state.items]);
  const milestones = useMemo(
    () => state.items.filter((i) => i.kind === "milestone").sort((a, b) => a.start.localeCompare(b.start)),
    [state.items]
  );
  const current = phases.find((p) => inRange(today, p.start, p.end)) ?? phases.find((p) => p.start > today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));

  return (
    <section>
      <h1>Plan</h1>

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

      <article className="card">
        <div className="card-head">
          <button className="icon-btn" onClick={() => setWeek(addDays(week, -7))} aria-label="Previous week"><ChevronLeft /></button>
          <h2 style={{ fontSize: "1.3rem" }}>Week of {formatDay(week, false)}</h2>
          <button className="icon-btn" onClick={() => setWeek(addDays(week, 7))} aria-label="Next week"><ChevronRight /></button>
        </div>
        <ul className="week">
          {days.map((d) => {
            const sessions = state.items.filter((i) => i.kind === "session" && inRange(d, i.start, i.end));
            return (
              <li key={d} className={d === today ? "day today" : "day"}>
                <span className="day-name">{formatDay(d)}</span>
                {sessions.length === 0 ? (
                  <span className="muted">Rest</span>
                ) : (
                  <ul>
                    {sessions.map((s) => {
                      const done = doneOn(s, d, state.logs);
                      return (
                        <li key={s.id} className={done ? "done" : ""}>
                          <Tags qualities={itemQualities(s, s.area === "Strength" ? exercisesForSession(s.title, state.exercises, s.exercises) : [])} area={s.area} />
                          <span>{s.title}</span>
                          <span className="tick" aria-label={done ? "done" : "to do"}>{done ? "✓" : ""}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </article>

      <article className="card">
        <h2>Races & milestones</h2>
        <ul className="milestones">
          {milestones.map((m) => {
            const n = daysBetween(today, m.start);
            return (
              <li key={m.id} className={m.status === "done" || n < 0 ? "past" : ""}>
                <Tags qualities={itemQualities(m)} area={m.area} />
                <span className="m-title">{m.title}</span>
                <span className="m-when">
                  {m.status === "done" ? "Done" : n < 0 ? formatDay(m.start, false) : n === 0 ? "Today" : `${n} days`}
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

      <ClaudePanel />
    </section>
  );
}

function PhaseBar({ start, end, today }: { start: string; end: string; today: string }) {
  const total = daysBetween(start, end) + 1;
  const day = daysBetween(start, today) + 1;
  return (
    <div className="meter">
      <div className="meter-head"><span>Day {day} of {total}</span><span className="meter-num">{Math.round((day / total) * 100)}%</span></div>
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
  const requests = [...state.requests].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const tasks = state.items.filter((i) => i.kind === "task").sort((a, b) => a.end.localeCompare(b.end));
  const activity = [...state.activity].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8);
  return (
    <article className="card">
      <p className="eyebrow">Optional</p>
      <h2>Claude</h2>
      <h3 className="sub">Your notes to Claude</h3>
      {requests.length === 0 ? (
        <p className="muted">None yet. Use "Ask Claude" on Today.</p>
      ) : (
        <ul className="plain">
          {requests.map((r) => (
            <li key={r.id}>
              <span className={`pill ${r.status}`}>{r.status}</span> {r.text}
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
      <h3 className="sub">To-dos</h3>
      <ul className="plain">
        {tasks.map((t) => (
          <li key={t.id} className={t.status === "done" ? "past" : ""}>
            {t.owner === "claude" ? <ClaudeLabel /> : <span className="pill">You</span>} {t.title}
            <span className="mono muted"> · by {formatDay(t.end, false)}</span>
          </li>
        ))}
      </ul>
      <h3 className="sub">Recent activity</h3>
      <ul className="plain small">
        {activity.map((a) => (
          <li key={a.id}>
            <span className="mono muted">{a.who} · {a.at.slice(0, 10)}</span> {a.text}
          </li>
        ))}
      </ul>
    </article>
  );
}
