import { useMemo, useState } from "react";
import { Tags } from "../components/Brand";
import { RunForm, WeighInForm } from "../components/Forms";
import { CameraIcon, CheckIcon, ChevronLeft, ChevronRight } from "../components/Icons";
import { WorkoutRunner } from "../components/WorkoutRunner";
import { GarminAttach } from "../components/GarminAttach";
import { buildWorkout, progressOf, workoutId, type Workout } from "../engine/workout";
import { photoDue } from "../engine/photos";
import { dailyLesson, lessonsForDay } from "../engine/learn";
import { LessonBody, useOpenLearn } from "./Learn";
import { StrengthCard } from "../components/StrengthCard";
import type { LogEntry, PlanItem } from "../data/model";
import { useData } from "../data/store";
import { addDays, daysBetween, formatDay, inRange, localToday } from "../engine/dates";
import { cycleDay } from "../engine/progression";
import { doneSummary, exercisesForSession, isTestSession, nextSessionFor } from "../engine/session";
import type { Exercise } from "../engine/types";
import { itemQualities } from "../engine/qualities";
import { dailyReadings, latestAverage, scalesUsed } from "../engine/body";
import { dayTotals } from "../engine/fuel";
import { IntakeBar } from "./Fuel";
import { minutesLabel, paceLabel, showDistance, showWeight } from "../lib/units";

/** Single-day sessions use the item's status; multi-day ones (Morning 15) are done per day via a log. */
export function doneOn(item: PlanItem, date: string, logs: LogEntry[]): boolean {
  if (item.start === item.end) return item.status === "done";
  return logs.some((l) => l.itemId === item.id && l.date === date);
}

/** Morning routine first, the day's sessions next, multi-day evening/other routines last. */
function dayOrder(i: PlanItem): number {
  if (i.area === "Morning") return 0;
  return i.start === i.end ? 1 : 2;
}

export default function Today({ onOpenBody, onOpenFuel }: { onOpenBody: () => void; onOpenFuel: (photo?: boolean) => void }) {
  const { state } = useData();
  const today = localToday();
  const [date, setDate] = useState(today);

  const sessions = useMemo(
    () =>
      state.items
        .filter((i) => i.kind === "session" && inRange(date, i.start, i.end))
        .sort((a, b) => dayOrder(a) - dayOrder(b) || a.title.localeCompare(b.title)),
    [state.items, date]
  );
  const phase = state.items.find((i) => i.kind === "phase" && inRange(date, i.start, i.end));
  const nextRace = state.items
    .filter((i) => i.kind === "milestone" && i.area === "Race" && i.end >= date)
    .sort((a, b) => a.start.localeCompare(b.start))[0];

  // The Pull / Rest / Push / Legs / Rest cycle only applies once the 2-Set cycle has started.
  const twoSetDay =
    date >= state.settings.cycleStart && state.exercises.some((e) => e.state.method === "two-set")
      ? cycleDay(state.settings.cycleStart, date)
      : null;

  // One next thing per screen: only the first unfinished, single-day session gets the amber action.
  const open = (s: PlanItem) => s.status !== "skipped" && !doneOn(s, date, state.logs);
  const nextId = sessions.find((s) => s.area !== "Morning" && s.start === s.end && open(s))?.id ?? sessions.find(open)?.id;
  const phaseName = phase?.title.replace(/^Phase \d+ · /, "");
  const raceDays = nextRace ? daysBetween(date, nextRace.start) : null;

  return (
    <section>
      <div className="date-nav">
        <div className="date-title">
          <p className="eyebrow">
            {formatDay(date)}
            {phaseName ? ` · ${phaseName}` : ""}
            {phase ? ` ${daysBetween(phase.start, date) + 1}/${daysBetween(phase.start, phase.end) + 1}` : ""}
          </p>
          <h1>{date === today ? "Today" : date < today ? "Past day" : "Upcoming"}</h1>
        </div>
        {nextRace && raceDays != null && (
          <div className="countdown">
            <div className="countdown-num">{raceDays}</div>
            <div className="mono muted">days · {nextRace.title}</div>
          </div>
        )}
      </div>
      <div className="date-arrows">
        <button className="icon-btn" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day"><ChevronLeft /></button>
        <button className="icon-btn" onClick={() => setDate(addDays(date, 1))} aria-label="Next day"><ChevronRight /></button>
        {date !== today && (
          <button className="link-btn" onClick={() => setDate(today)}>Back to today</button>
        )}
      </div>

      {twoSetDay && (
        <div className="chips-row">
          <span className="info-chip">2-Set cycle: {twoSetDay}</span>
        </div>
      )}

      {sessions.length === 0 ? (
        <FreeDay date={date} />
      ) : (
        sessions.map((s) => <SessionCard key={s.id + date} item={s} date={date} next={s.id === nextId} />)
      )}

      {date === today && <DailyLesson date={date} />}
      <FuelCard date={date} onOpenFuel={onOpenFuel} />
      {date === today && <PhotoReminder onOpenBody={onOpenBody} />}
      <WeighInCard date={date} onOpenBody={onOpenBody} />

      <AskClaude />
    </section>
  );
}

function SessionCard({ item, date, next }: { item: PlanItem; date: string; next: boolean }) {
  const { state, actions } = useData();
  const done = doneOn(item, date, state.logs);
  const skipped = item.status === "skipped";
  const multiDay = item.start !== item.end;
  const [busy, setBusy] = useState(false);
  // Done cards collapse to their header row; long session text is clamped to 3 lines.
  const [show, setShow] = useState(false);
  const [more, setMore] = useState(false);
  const collapsed = done && !show;
  const longDetail = (item.detail?.length ?? 0) > 160;

  async function markDone(extra?: Partial<PlanItem>) {
    setBusy(true);
    try {
      if (multiDay) {
        await actions.addLog({ date, kind: "mobility", itemId: item.id, title: item.title });
      } else {
        await actions.updateItem(item.id, { status: "done", doneAt: new Date().toISOString(), ...extra });
      }
    } finally {
      setBusy(false);
    }
  }
  async function undo() {
    setBusy(true);
    try {
      if (multiDay) {
        const l = state.logs.find((x) => x.itemId === item.id && x.date === date && x.kind === "mobility");
        if (l) await actions.removeLog(l.id);
      } else await actions.updateItem(item.id, { status: "todo" });
    } finally {
      setBusy(false);
    }
  }

  const appendResult = (line: string) => (item.results ? `${item.results}\n${line}` : line);

  return (
    <article className={done ? "card session done" : next ? "card session next" : "card session"}>
      <div className="card-head">
        <Tags
          qualities={itemQualities(item, item.area === "Strength" ? exercisesForSession(item.title, state.exercises, item.exercises) : [])}
          area={item.area}
          extra={item.area === "Strength" && isTestSession(item.title) ? ["Max test"] : undefined}
        />
        {done ? (
          <button className="status done" onClick={undo} disabled={busy} aria-label="Mark not done">✓ Done</button>
        ) : (
          <button className="status" onClick={() => markDone()} disabled={busy}>Mark done</button>
        )}
      </div>
      <h2>{item.title}</h2>
      {skipped && (
        <p className="muted">
          Skipped. <button className="link-btn" onClick={() => actions.updateItem(item.id, { status: "todo" })}>Restore</button>
        </p>
      )}
      {!skipped && item.area === "Strength" && <LocationSwitch item={item} />}
      {!skipped && <StartWorkout item={item} date={date} next={next && !done} done={done} />}
      {done && (
        <button className="link-btn" onClick={() => setShow(!show)} aria-expanded={show}>
          {show ? "Hide" : "Show"}
        </button>
      )}
      {!collapsed && item.detail && (
        <>
          <p className={longDetail && !more ? "muted clamp-3" : "muted"}>{item.detail}</p>
          {longDetail && (
            <button className="link-btn" onClick={() => setMore(!more)} aria-expanded={more}>
              {more ? "Less" : "More"}
            </button>
          )}
        </>
      )}

      {!collapsed && item.area === "Strength" && <StrengthBlock item={item} date={date} next={next && !done} />}

      {item.area === "Run" && !done && (
        <RunForm
          settings={state.settings}
          primary={next}
          onSave={async (r) => {
            await actions.addLog({ date, kind: "run", itemId: item.id, title: item.title, ...r, note: r.note || undefined });
            const line = `${showDistance(r.distanceMi, state.settings)}${r.durationMin ? ` in ${minutesLabel(r.durationMin)} (${paceLabel(r.distanceMi, r.durationMin, state.settings)})` : ""}${r.note ? ` · ${r.note}` : ""}`;
            await markDone({ results: appendResult(line) });
          }}
        />
      )}

      {item.area === "Review" && !done && (
        <div className="actions">
          <button onClick={() => actions.addRequest(`Weekly review for the week ending ${date}: read my logs and set next week's numbers.`)}>
            Ask Claude for the weekly review
          </button>
        </div>
      )}

      {!collapsed && item.results && <pre className="results">{item.results}</pre>}
    </article>
  );
}

function StrengthBlock({ item, date }: { item: PlanItem; date: string; next?: boolean }) {
  const { state, actions } = useData();
  const exs = forLocation(exercisesForSession(item.title, state.exercises, item.exercises), state.exercises, item.location ?? "gym");
  const test = isTestSession(item.title);
  if (exs.length === 0) {
    return <p className="muted">No exercises matched this session. Add or rename them in Settings.</p>;
  }
  // The session's Start workout is the one amber action; per-lift buttons stay quiet (quick log).
  return (
    <div className="strength-list">
      {exs.map((ex) => (
        <StrengthCard
          key={ex.id}
          emphasize={false}
          exercise={ex}
          forceTest={test}
          sound={state.settings.restSound}
          unit={state.settings.weightUnit}
          loggedToday={lastLogged(state.logs, ex, date, state.settings.weightUnit)}
          nextDay={nextDayLabel(state.items, state.exercises, ex, date)}
          todayLog={lastLoggedEntry(state.logs, ex, date)}
          onSave={(kind, sets, note, replaceLogId) => actions.logStrength({ exercise: ex, kind, sets, date, note, item, replaceLogId })}
        />
      ))}
    </div>
  );
}

function lastLoggedEntry(logs: LogEntry[], ex: Exercise, date: string): LogEntry | undefined {
  return logs.filter((x) => x.exerciseId === ex.id && x.date === date).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

function lastLogged(logs: LogEntry[], ex: Exercise, date: string, unit: "lb" | "kg"): string | null {
  const l = lastLoggedEntry(logs, ex, date);
  return l ? doneSummary(l.sessionKind, l.sets ?? [], l.outcome ?? "Logged", unit) : null;
}

const MOVEMENT_DAY: Record<Exercise["movement"], string> = { pull: "Pull", push: "Push", legs: "Legs" };

/** "Next Legs day (Mon Dec 7)" from the plan, or undefined when no later session has this lift. */
function nextDayLabel(items: PlanItem[], exercises: Exercise[], ex: Exercise, date: string): string | undefined {
  const next = nextSessionFor(items, exercises, ex.id, date);
  return next ? `Next ${MOVEMENT_DAY[ex.movement]} day (${formatDay(next.start)})` : undefined;
}

function FreeDay({ date }: { date: string }) {
  const { state, actions } = useData();
  const [mode, setMode] = useState<"none" | "run" | "strength">("none");
  return (
    <article className="card">
      <h2>Rest day</h2>
      <p className="muted">Walk, stretch, sleep. Recovery is when you get stronger. Log something if you did it anyway.</p>
      <div className="chips-row">
        {(["run", "strength"] as const).map((m) => (
          <button key={m} className={mode === m ? "chip on" : "chip"} onClick={() => setMode(mode === m ? "none" : m)}>
            {m === "run" ? "Run" : "Strength"}
          </button>
        ))}
      </div>
      {mode === "run" && (
        <RunForm settings={state.settings} onSave={(r) => actions.addLog({ date, kind: "run", title: "Run", ...r, note: r.note || undefined })} />
      )}
      {mode === "strength" &&
        state.exercises.map((ex) => (
          <StrengthCard
            key={ex.id}
            exercise={ex}
            forceTest={false}
            sound={state.settings.restSound}
            unit={state.settings.weightUnit}
            loggedToday={lastLogged(state.logs, ex, date, state.settings.weightUnit)}
            todayLog={lastLoggedEntry(state.logs, ex, date)}
            onSave={(kind, sets, note, replaceLogId) => actions.logStrength({ exercise: ex, kind, sets, date, note, replaceLogId })}
          />
        ))}
    </article>
  );
}

function AskClaude() {
  const { actions } = useData();
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  return (
    <form
      className="card ask"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim()) return;
        await actions.addRequest(text.trim());
        setText("");
        setSent(true);
      }}
    >
      <p className="eyebrow">Claude · optional</p>
      <h2>Ask Claude</h2>
      <p className="muted">Leave a note. Claude picks it up next time you say "check the Garage Log" in chat. Nothing here waits on it.</p>
      <div className="actions">
        <input value={text} onChange={(e) => { setText(e.target.value); setSent(false); }} placeholder="e.g. My shoulder is sore, adjust Thursday" />
        <button type="submit">Send</button>
      </div>
      {sent && <p className="saved">Saved. Ask Claude to check the Garage Log.</p>}
    </form>
  );
}


/** Everyday weigh-in (TD-4): four scale values, one tap; after saving, today's reading and the 7-day average. */
function WeighInCard({ date, onOpenBody }: { date: string; onOpenBody: () => void }) {
  const { state, actions } = useData();
  const s = state.settings;
  const [again, setAgain] = useState(false);
  const todays = state.logs
    .filter((l) => l.kind === "weigh-in" && l.date === date && l.weightLb)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const avg = latestAverage(dailyReadings(state.logs.filter((l) => l.date <= date), "weightLb"));
  const fatAvg = latestAverage(dailyReadings(state.logs.filter((l) => l.date <= date), "bodyFatPct"));

  return (
    <article className="card">
      <div className="row-between">
        <div>
          <p className="eyebrow">Weigh-in · 15 sec</p>
          <h2 style={{ fontSize: "1.4rem", marginTop: 4 }}>Scale</h2>
        </div>
        <button className="link-btn" onClick={onOpenBody}>Body trends</button>
      </div>
      {todays && !again ? (
        <>
          <div className="weigh-done" style={{ marginTop: 10 }}>
            <span className="tick-box"><CheckIcon /></span>
            <div style={{ flex: 1 }}>
              <div>
                {showWeight(todays.weightLb!, s)}
                {todays.bodyFatPct != null ? ` · ${todays.bodyFatPct}% fat` : ""}
                {todays.waterPct != null ? ` · ${todays.waterPct}% water` : ""}
                {todays.muscleMassLb != null ? ` · ${showWeight(todays.muscleMassLb, s)} muscle` : ""}
                {todays.scale ? ` · ${todays.scale}` : ""}
              </div>
              <div className="mono muted">
                7-day avg {avg ? showWeight(avg.value, s) : "–"}
                {fatAvg ? ` · ${fatAvg.value}% fat` : ""}
              </div>
            </div>
          </div>
          <button className="link-btn" onClick={() => setAgain(true)}>Weigh in again</button>
        </>
      ) : (
        <WeighInForm
          settings={s}
          primary={false}
          compact
          scales={scalesUsed(state.logs)}
          onSave={async (w) => {
            await actions.addLog({ date, kind: "weigh-in", title: "Weigh-in", ...w, note: w.note || undefined });
            setAgain(false);
          }}
        />
      )}
    </article>
  );
}

/** TD-5: calories and protein so far vs today's targets; + Meal opens Fuel. */
function FuelCard({ date, onOpenFuel }: { date: string; onOpenFuel: (photo?: boolean) => void }) {
  const { state, runtime } = useData();
  const t = dayTotals(state.logs, date);
  const targets = state.settings.targets ?? {};
  return (
    <article className="card">
      <div className="row-between">
        <div>
          <p className="eyebrow">Fuel</p>
          <h2 style={{ fontSize: "1.4rem", marginTop: 4 }}>{t.meals ? `${t.meals} meal${t.meals === 1 ? "" : "s"}` : "Nothing logged"}</h2>
        </div>
        <span className="actions" style={{ margin: 0 }}>
          {runtime?.sample && (
            <button onClick={() => onOpenFuel(true)} aria-label="Meal photo"><CameraIcon /></button>
          )}
          <button onClick={() => onOpenFuel()} aria-label="Add a meal">+ Meal</button>
        </span>
      </div>
      <IntakeBar label="Calories" value={t.kcal} target={targets.kcal} unit="kcal" />
      <IntakeBar label="Protein" value={t.proteinG} target={targets.proteinG} unit="g" />
    </article>
  );
}

/** BD-2 reminder: shows on Today only when a photo set is due. */
function PhotoReminder({ onOpenBody }: { onOpenBody: () => void }) {
  const { state } = useData();
  const due = photoDue(state.logs, localToday(), state.settings.targets?.photoEveryDays ?? 14);
  if (!due.due) return null;
  return (
    <article className="card">
      <div className="row-between">
        <div>
          <p className="eyebrow">Body · under a minute</p>
          <h2 style={{ fontSize: "1.4rem", marginTop: 4 }}>{due.lastDate ? "Progress photos due" : "First progress photos"}</h2>
          <p className="muted">Front, side, back. Saved only to your Google Drive.</p>
        </div>
        <button onClick={onOpenBody}>Open Body</button>
      </div>
    </article>
  );
}

/** TD-7: one 2-minute card a day, picked to match today's sessions. Done counts; it never blocks training. */
function DailyLesson({ date }: { date: string }) {
  const { state, actions } = useData();
  const openLearn = useOpenLearn();
  const [open, setOpen] = useState(false);
  const learn = state.settings.learn ?? {};
  const read = learn.read ?? {};
  const forToday = lessonsForDay(state.lessons, state.items, date, (i) => (i.area === "Strength" ? exercisesForSession(i.title, state.exercises, i.exercises) : []));
  const lesson = dailyLesson(state.lessons, forToday, read, learn.assigned ?? {}, date);
  if (!lesson) return null;
  const done = read[lesson.id] === date;
  return (
    <article className={done ? "card session done" : "card"}>
      <div className="card-head">
        <span className="tags">
          <span className="tag plain">Learn · {lesson.minutes ?? 2} min</span>
          <Tags qualities={lesson.qualities} />
        </span>
        {done ? (
          <button className="status done" onClick={() => actions.markLessonRead(lesson.id, date, false)} aria-label="Mark not read">✓ Done</button>
        ) : (
          <button className="status" onClick={() => actions.markLessonRead(lesson.id, date, true)}>Done</button>
        )}
      </div>
      <h2 style={{ fontSize: "1.5rem", marginTop: 10 }}>{lesson.title}</h2>
      <p className="muted">{lesson.summary}</p>
      {open ? (
        <>
          <LessonBody lesson={lesson} />
          <button className="link-btn" onClick={() => openLearn()}>All lessons</button>
        </>
      ) : (
        <>
          {lesson.keyRules[0] && <p>{lesson.keyRules[0]}</p>}
          <button className="link-btn" onClick={() => setOpen(true)}>Read the card</button>
        </>
      )}
    </article>
  );
}

/** TD-3: an exercise's version for a location (its garage or gym variant), else itself. */
function forLocation(exs: Exercise[], all: Exercise[], location: "garage" | "gym"): Exercise[] {
  return exs.map((e) => {
    const id = e.variants?.[location];
    return (id && all.find((x) => x.id === id)) || e;
  });
}

/** TD-3: Garage / Gym switch, shown when this session has exercises with a version for each place. */
function LocationSwitch({ item }: { item: PlanItem }) {
  const { state, actions } = useData();
  const exs = exercisesForSession(item.title, state.exercises, item.exercises);
  if (!exs.some((e) => e.variants?.garage || e.variants?.gym)) return null;
  const loc = item.location ?? "gym";
  return (
    <div className="segmented loc-switch" role="group" aria-label="Where you're training">
      <div>
        {(["garage", "gym"] as const).map((l) => (
          <button key={l} className={loc === l ? "on" : ""} aria-pressed={loc === l} onClick={() => actions.updateItem(item.id, { location: l })}>
            {l === "garage" ? "Garage" : "Gym"}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Which exercises a session's workout uses (its lifts, in the garage or gym version). */
function sessionExercises(item: PlanItem, all: Exercise[]): Exercise[] {
  if (item.area !== "Strength") return [];
  return forLocation(exercisesForSession(item.title, all, item.exercises), all, item.location ?? "gym");
}

/** Item 3: Start workout / Resume on every session; a finished workout shows its summary line and Garmin link. */
function StartWorkout({ item, date, next, done }: { item: PlanItem; date: string; next: boolean; done: boolean }) {
  const { state, actions } = useData();
  const [open, setOpen] = useState<Workout | null>(null);
  const existing = state.workouts.find((w) => w.id === workoutId(item.id, date));
  const hasContent = item.area === "Strength" || (item.steps?.length ?? 0) > 0;
  if (!hasContent && !existing) return null;

  async function start() {
    if (existing && existing.status === "active") return setOpen(existing);
    const w = buildWorkout(item, sessionExercises(item, state.exercises), date, new Date().toISOString(), isTestSession(item.title));
    await actions.saveWorkout(w);
    setOpen(w);
  }

  const p = existing ? progressOf(existing) : null;
  return (
    <>
      {existing?.status === "finished" ? (
        <>
          <p className="mono muted">Workout · {p?.done}/{p?.total} done{existing.finishedAt ? ` · ${Math.round((Date.parse(existing.finishedAt) - Date.parse(existing.startedAt)) / 60000)} min` : ""}</p>
          <GarminAttach workout={existing} />
        </>
      ) : (
        !done && (
          <div className="actions">
            <button className={next ? "primary go" : "go secondary-go"} onClick={start}>
              {existing ? `Resume workout · ${p?.done}/${p?.total}` : "Start workout"}
            </button>
          </div>
        )
      )}
      {open && <WorkoutRunner initial={open} onClose={() => setOpen(null)} />}
    </>
  );
}
