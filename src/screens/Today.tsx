import { bySessionOrder } from "../engine/plan";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { WhatsThis } from "../components/WhatsThis";
import { Tags } from "../components/Brand";
import { RunForm, WeighInForm } from "../components/Forms";
import { CameraIcon, CheckIcon, ChevronLeft, ChevronRight, CloseIcon } from "../components/Icons";
import { WorkoutRunner } from "../components/WorkoutRunner";
import { GarminAttach } from "../components/GarminAttach";
import { buildWorkout, liftLine, sessionTitle, progressOf, roundPlanToUnit, workoutId, type Workout, type WorkoutLift } from "../engine/workout";
import { postureWarmup, withPostureWarmup } from "../engine/postureWarmup";
import { photoDue } from "../engine/photos";
import { weekDays } from "../engine/week";
import { dailyLesson, lessonsForDay } from "../engine/learn";
import { LessonBody, useOpenLearn } from "./Learn";
import { StrengthCard } from "../components/StrengthCard";
import type { LogEntry, PlanItem } from "../data/model";
import { useData } from "../data/store";
import { addDays, dayRole, daysBetween, formatDay, inRange, localToday, phaseProgress, weekStart } from "../engine/dates";
import { cycleDay } from "../engine/progression";
import { skippedOn } from "../engine/plan";
import { doneSummary, exercisesForSession, isTestSession, liftPlanLine } from "../engine/session";
import type { Exercise } from "../engine/types";
import { itemQualities } from "../engine/qualities";
import { dailyReadings, latestAverage, scalesUsed } from "../engine/body";
import { dayTotals } from "../engine/fuel";
import { minutesLabel, paceLabel, showDistance, showWeight, formatNum } from "../lib/units";
import { BackOnTrackCard, CheckInCard, EasyModeBanner, IfThenLine, ReadinessCard, type ReadinessFocus } from "../components/Coach";
import { GetStarted, getStartedVisible } from "../components/GetStarted";
import { AddExerciseSheet } from "../components/AddExercise";
import { insertAfterLifts, planWithLift, planWithQuickStep, preparedLift, quickStepBlock } from "../engine/addExercise";
import { LadderCard, ScreenFlow, useLadder } from "../components/Foundation";
import { isScreenSession, testNeedsScreen } from "../engine/block";
import { afterPainCarry, withAfterPain, withLadder } from "../engine/foundation";
import { liftWhy } from "../engine/liftWhy";
import { painFreeDays } from "../engine/tests";
import { adviceForDay, applyAdvice, readinessOn, runAdvice } from "../engine/readiness";
import { runCheck, runLogTitle, runTarget } from "../engine/runs";
import { checkinDue } from "../engine/checkin";
import { garminFreshness } from "../engine/recovery";
import { requestGarminSync, useGarminStatus } from "../lib/garminSync";
import { upNext, weekLine, weeksOnPlan, weekTally, whenLabel } from "../engine/habit";

/** Single-day sessions use the item's status; multi-day ones (Morning 15) are done per day via a log. */
export function doneOn(item: PlanItem, date: string, logs: LogEntry[]): boolean {
  if (item.start === item.end) return item.status === "done";
  return logs.some((l) => l.itemId === item.id && l.date === date);
}

/** Morning routine first, the day's sessions next, multi-day evening/other routines last. */

/**
 * The open workout lives here, not in the session card: finishing marks the session done, which swaps the
 * card for "Day done", and the summary (with the effort rating) must stay on screen through that.
 */
const OpenWorkout = createContext<(w: Workout) => void>(() => {});
/** Jump Today's day picker (e.g. back to today after moving a session there). */
const PickDay = createContext<(date: string) => void>(() => {});

export default function Today({ onOpenBody, onOpenFuel }: { onOpenBody: () => void; onOpenFuel: (photo?: boolean) => void }) {
  const [running, setRunning] = useState<Workout | null>(null);
  return (
    <OpenWorkout.Provider value={setRunning}>
      <TodayBody onOpenBody={onOpenBody} onOpenFuel={onOpenFuel} />
      {running && <WorkoutRunner key={running.id} initial={running} onClose={() => setRunning(null)} />}
    </OpenWorkout.Provider>
  );
}

function TodayBody({ onOpenBody, onOpenFuel }: { onOpenBody: () => void; onOpenFuel: (photo?: boolean) => void }) {
  const { state } = useData();
  const ladderToday = useLadder(localToday());
  const retestDue = ladderToday.screened && ladderToday.complete && !!ladderToday.nextRetest && ladderToday.nextRetest <= localToday();
  const today = localToday();
  const [date, setDate] = useState(today);

  const sessions = useMemo(
    () =>
      state.items
        .filter((i) => i.kind === "session" && inRange(date, i.start, i.end))
        .sort(bySessionOrder),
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
  const open = (s: PlanItem) => !skippedOn(s, date) && !doneOn(s, date, state.logs);
  // While the Sunday check-in card is up, it is the review: the Review session steps back to a row.
  const checkinUp = date === today && checkinDue(state.logs, today) != null;
  const heroOk = (s: PlanItem) => open(s) && !(checkinUp && s.area === "Review");
  const nextId = sessions.find((s) => s.area !== "Morning" && s.start === s.end && heroOk(s))?.id ?? sessions.find(heroOk)?.id;
  // "Starter block · 4 weeks" → "Starter block": the line already says "week 2 of 4".
  const phaseName = phase?.title.replace(/^Phase \d+ · /, "").replace(/ · \d+ weeks?$/, "");
  const raceDays = nextRace ? daysBetween(date, nextRace.start) : null;
  const [openRow, setOpenRow] = useState<string | null>(null);

  const hero = sessions.find((s) => s.id === nextId);
  // Readiness shows only while it can still change something today (or once rated, to show the call).
  const openTraining = sessions.filter((s) => s.start === s.end && open(s) && (s.area === "Strength" || s.area === "Run"));
  const openStrength = openTraining.filter((s) => s.area === "Strength");
  const readinessFocus: ReadinessFocus | null = openStrength.length
    ? openStrength.every((s) => isTestSession(s.title)) ? "test" : "weights"
    : openTraining.length
      ? "run"
      : readinessOn(state.logs, date)
        ? "weights"
        : null;
  const rest = sessions.filter((s) => s !== hero);
  const allDone = sessions.length > 0 && !sessions.some(open);

  return (
    <PickDay.Provider value={setDate}>
    <section className="today">
      <div className="date-nav">
        <div className="date-title">
          <p className="eyebrow">
            {formatDay(date)}
            {phaseName ? ` · ${phaseName}` : ""}
            {phase ? ` · ${phaseProgress(phase.start, phase.end, date)}` : ""}
          </p>
          <h1 className={date === today ? "sr-only" : undefined}>{date === today ? "Today" : date < today ? "Past day" : "Upcoming"}</h1>
        </div>
        {nextRace && raceDays != null && (
          <span className="info-chip race-chip">{raceDays} days · {nextRace.title}</span>
        )}
      </div>

      <WeekStrip date={date} today={today} onPick={setDate} />
      {/* Rings (Design A on C's layout): recover, train, fuel and steps at a glance, right under the week. */}
      <TodayRings date={date} onOpenFuel={() => onOpenFuel()} />
      {date === today && <GarminFresh date={date} />}
      {date === today && <IfThenLine today={today} />}

      <EasyModeBanner date={date} today={today} />
      {/* A due retest comes first, as Today's one amber action (page review, Dec 19): retest before load. */}
      {date === today && retestDue && <LadderCard today={today} />}
      {date === today && !sessions.some((s) => s.start === s.end) && <GetStarted date={today} quiet={retestDue} />}
      {date === today && readinessFocus && <ReadinessCard date={date} focus={readinessFocus} />}

      {twoSetDay && (
        <div className="chips-row">
          <span className="info-chip">2-Set cycle: {twoSetDay}</span>
        </div>
      )}

      {sessions.length === 0 ? (
        <FreeDay date={date} />
      ) : (
        <>
          {hero && <SessionCard key={hero.id + date} item={hero} date={date} next={!(date === today && retestDue)} />}
          {allDone && (
            <DayDone date={date} count={sessions.length} />
          )}
          {rest.length > 0 && (
            <div className="session-rows">
              <p className="eyebrow">{hero ? "Also today" : "Today's sessions"}</p>
              {rest.map((s) =>
                openRow === s.id ? (
                  <SessionCard key={s.id + date} item={s} date={date} next={false} onCollapse={() => setOpenRow(null)} />
                ) : (
                  <SessionRow key={s.id + date} item={s} date={date} onOpen={() => setOpenRow(s.id)} />
                )
              )}
            </div>
          )}
        </>
      )}

      {/* Coaching cards come after the day's session, so Start workout stays near the top. */}
      {date === today && <BackOnTrackCard today={today} />}
      {date === today && <CheckInCard today={today} />}
      {date === today && sessions.some((s) => s.start === s.end) && <GetStarted date={today} quiet={retestDue} />}
      {/* The ladder (philosophy: evaluate first, correct before load): where each area stands, and the way in. */}
      {date === today && !retestDue && <LadderCard today={today} leaveStartToSetup={getStartedVisible(state, ladderToday.screened)} />}

      <TodayTiles date={date} isToday={date === today} onOpenFuel={onOpenFuel} onOpenBody={onOpenBody} />

    </section>
    </PickDay.Provider>
  );
}

/** Every session on the day is ticked: say so, show what it did for the week, and name the next one. */
function DayDone({ date, count }: { date: string; count: number }) {
  const { state } = useData();
  const tally = weekTally(state.items, state.logs, weekStart(date));
  const streak = weeksOnPlan(state.items, state.logs, date);
  const next = upNext(state.items, date);
  return (
    <article className="card day-done">
      <span className="tick-box"><CheckIcon /></span>
      <div>
        <h2>Day done</h2>
        <p className="muted">{tally.planned > 0 ? weekLine(tally, streak) : `All ${count} on the plan are checked off.`}</p>
        {next && <p className="day-done-next">{whenLabel(next.date, next.inDays)}: {next.title}</p>}
      </div>
    </article>
  );
}

/** Mon–Sun strip: tap a day to see it; the dot shows done / some done / planned / missed / rest. */
function WeekStrip({ date, today, onPick }: { date: string; today: string; onPick: (d: string) => void }) {
  const { state } = useData();
  const days = useMemo(() => weekDays(state.items, state.logs, date, today), [state.items, state.logs, date, today]);
  const thisWeek = days.some((d) => d.date === today);
  const tally = useMemo(() => weekTally(state.items, state.logs, days[0].date), [state.items, state.logs, days]);
  return (
    <div className="week-strip">
      <div className="week-head">
        <button className="icon-btn" onClick={() => onPick(addDays(date, -7))} aria-label="Previous week"><ChevronLeft /></button>
        <span className="mono muted">
          {thisWeek ? "This week" : `Week of ${formatDay(days[0].date, false)}`}
          {tally.planned > 0 ? ` · ${tally.done} of ${tally.planned} done` : ""}
        </span>
        <button className="icon-btn" onClick={() => onPick(addDays(date, 7))} aria-label="Next week"><ChevronRight /></button>
      </div>
      <div className="week-days" role="tablist" aria-label="Days this week">
        {days.map((d) => (
          <button
            key={d.date}
            role="tab"
            aria-selected={d.date === date}
            aria-label={`${formatDay(d.date)}${d.sessions ? ` · ${d.done}/${d.sessions} done` : ""}`}
            className={`week-day ${d.mark}${d.date === date ? " selected" : ""}${d.date === today ? " today" : ""}`}
            onClick={() => onPick(d.date)}
          >
            <span className="dow">{DOW[new Date(d.date + "T12:00:00Z").getUTCDay()]}</span>
            <span className="num">{Number(d.date.slice(8))}</span>
          </button>
        ))}
      </div>
      {!thisWeek && (
        <button className="link-btn" onClick={() => onPick(today)}>Back to today</button>
      )}
    </div>
  );
}

const DOW = ["S", "M", "T", "W", "T", "F", "S"];

/** One line per session: check circle marks it done, the row opens the full card. */
function SessionRow({ item, date, onOpen }: { item: PlanItem; date: string; onOpen: () => void }) {
  const { state } = useData();
  const { done, busy, markDone, undo } = useSessionDone(item, date);
  const skipped = skippedOn(item, date);
  const w = state.workouts.find((x) => x.id === workoutId(item.id, date));
  const p = w ? progressOf(w) : null;
  // A finished strength day keeps its result in view ("Both targets hit: next time 235 lb").
  const outcome = done ? state.logs.find((l) => l.date === date && l.itemId === item.id && l.kind === "strength" && l.outcome)?.outcome : undefined;
  const sub = [
    item.area,
    outcome ?? (item.minutes ? `${item.minutes} min` : ""),
    outcome ? "" : skipped ? "skipped" : w?.status === "active" && p ? `in progress ${p.done}/${p.total}` : item.steps?.length ? `${item.steps.length} steps` : "",
  ].filter(Boolean).join(" · ");
  return (
    <div className={`session-row${done ? " done" : ""}`}>
      <button
        className={`check${done ? " on" : ""}`}
        onClick={() => (done ? undo() : markDone())}
        disabled={busy || skipped}
        aria-label={done ? `Mark ${item.title} not done` : `Mark ${item.title} done`}
      >
        {done && <CheckIcon />}
      </button>
      <button className="row-main" onClick={onOpen}>
        <span className="row-title">{item.title}</span>
        <span className="mono muted">{sub}</span>
      </button>
      <ChevronRight />
    </div>
  );
}

/** Fuel, weigh-in, lesson and photos as small tiles; tapping one opens its card below the row. */
function TodayTiles({ date, isToday, onOpenFuel, onOpenBody }: { date: string; isToday: boolean; onOpenFuel: (photo?: boolean) => void; onOpenBody: () => void }) {
  const { state, runtime } = useData();
  const [panel, setPanel] = useState<"weigh" | "lesson" | null>(null);
  // The card opens below the whole tile row; bring it into view so it doesn't land off-screen.
  const panelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (panel) panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [panel]);
  const s = state.settings;
  const targets = s.targets ?? {};
  const weigh = state.logs
    .filter((l) => l.kind === "weigh-in" && l.date === date && l.weightLb)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const { lesson, done: lessonDone } = useTodayLesson(date);
  const photos = photoDue(state.logs, localToday(), targets.photoEveryDays ?? 14);
  const toggle = (p: "weigh" | "lesson") => setPanel(panel === p ? null : p);

  return (
    <>
      {runtime?.sample && (
        <button className="link-btn ring-photo" onClick={() => onOpenFuel(true)}><CameraIcon /> Log a meal photo</button>
      )}
      <div className="tiles">
        <button className={`tile${weigh ? " done" : ""}${panel === "weigh" ? " open" : ""}`} onClick={() => toggle("weigh")} aria-expanded={panel === "weigh"}>
          <span className="eyebrow">Weigh-in</span>
          <span className="tile-num">{weigh ? showWeight(weigh.weightLb!, s) : "–"}</span>
          <span className="mono muted">{weigh ? (weigh.bodyFatPct != null ? `✓ ${formatNum(weigh.bodyFatPct, 1)}% body fat` : "✓ logged") : "Tap to log · 15 s"}</span>
        </button>
        {isToday && lesson && (
          <button className={`tile${lessonDone ? " done" : ""}${panel === "lesson" ? " open" : ""}`} onClick={() => toggle("lesson")} aria-expanded={panel === "lesson"}>
            <span className="eyebrow">Learn · <span className="unit">{lesson.minutes ?? 2} min</span></span>
            <span className="tile-title">{lesson.title}</span>
            <span className="mono muted">{lessonDone ? "✓ read" : "Tap to read"}</span>
          </button>
        )}
        {isToday && photos.due && (
          <button className="tile" onClick={onOpenBody}>
            <span className="eyebrow">Photos</span>
            <span className="tile-title">{photos.lastDate ? "Progress photos due" : "First progress photos"}</span>
            <span className="mono muted">Front · side · back</span>
          </button>
        )}
      </div>
      <div ref={panelRef} className="tile-panel">
        {panel === "weigh" && <WeighInCard date={date} onOpenBody={onOpenBody} />}
        {panel === "lesson" && <DailyLesson date={date} />}
      </div>
    </>
  );
}

/** One progress ring: a track, a filled arc for `frac` (0–1), and the number in the middle. */
function Ring({ frac, color, children }: { frac: number | null; color: string; children: React.ReactNode }) {
  const r = 32;
  const c = 2 * Math.PI * r;
  const f = frac == null ? 0 : Math.max(0, Math.min(1, frac));
  return (
    <span className="ring">
      <svg viewBox="0 0 76 76" aria-hidden="true">
        <circle cx="38" cy="38" r={r} className="ring-track" />
        {f > 0 && <circle cx="38" cy="38" r={r} className="ring-fill" style={{ stroke: color, strokeDasharray: `${(c * f).toFixed(1)} ${c.toFixed(1)}` }} />}
      </svg>
      <span className="ring-center">{children}</span>
    </span>
  );
}

/** Today's four rings. Each reads one number the app already has; a ring with no data shows "–". */
function TodayRings({ date, onOpenFuel }: { date: string; onOpenFuel: () => void }) {
  const { state } = useData();
  const target = state.settings.targets?.kcal;
  const eaten = dayTotals(state.logs, date).kcal;
  const kcalLeft = target != null ? Math.round(target - eaten) : null;
  const g = state.recovery.find((r) => r.date === date);
  const training = state.items.filter((i) => i.kind === "session" && i.start === i.end && i.start === date && i.area !== "Morning" && !skippedOn(i, date));
  const trained = training.filter((i) => doneOn(i, date, state.logs)).length;
  const recover = g?.sleepScore ?? null;
  const steps = g?.steps ?? null;
  const pf = painFreeDays(state.logs, date, 7);
  const fmt = (n: number) => formatNum(n);
  return (
    <>
    <div className="rings" role="group" aria-label="Today at a glance">
      {/* Goal 1 first: pain free (readiness checks, last 7 days). */}
      <div className="ring-cell" aria-label={pf.checked ? `Pain free: ${pf.free} of ${pf.checked} days checked this week` : "Pain free: no readiness checks this week"}>
        <Ring frac={pf.checked ? pf.free / pf.checked : null} color="var(--good)"><b>{pf.checked ? `${pf.free}/${pf.checked}` : "–"}</b></Ring>
        <span className="ring-label">Pain free</span>
        <span className="ring-sub">last 7 days</span>
      </div>
      <div className="ring-cell" aria-label={recover != null ? `Recover: sleep score ${recover}${g?.sleepH ? `, ${formatNum(g.sleepH, 1)} h` : ""}` : "Recover: no sleep data yet"}>
        <Ring frac={recover != null ? recover / 100 : null} color="var(--q-mobility)"><b>{recover ?? "–"}</b></Ring>
        <span className="ring-label">Recover</span>
        <span className="ring-sub">{g?.sleepH ? `${formatNum(g.sleepH, 1)} h sleep` : "sleep score"}</span>
      </div>
      <div className="ring-cell" aria-label={training.length ? `Train: ${trained} of ${training.length} done` : "Train: rest day"}>
        <Ring frac={training.length ? trained / training.length : null} color="var(--q-strength)"><b>{training.length ? `${trained}/${training.length}` : "–"}</b></Ring>
        <span className="ring-label">Train</span>
        <span className="ring-sub">{training.length ? "sessions" : "rest day"}</span>
      </div>
      <button className="ring-cell" onClick={onOpenFuel} aria-label={target ? `Fuel: ${fmt(Math.round(eaten))} of ${fmt(target)} kcal eaten` : `Fuel: ${fmt(Math.round(eaten))} kcal eaten`}>
        <Ring frac={target ? eaten / target : null} color="var(--q-endurance)"><b className={(kcalLeft != null ? Math.abs(kcalLeft) : eaten) >= 1000 ? "long" : undefined}>{kcalLeft != null ? fmt(Math.abs(kcalLeft)) : fmt(Math.round(eaten))}</b></Ring>
        <span className="ring-label">Fuel</span>
        <span className="ring-sub">{kcalLeft == null ? "kcal" : kcalLeft >= 0 ? "kcal left" : "kcal over"}</span>
      </button>
    </div>
    {steps != null && (
      <p className="rings-steps muted" aria-label={`Steps: ${fmt(steps)}${g?.stepGoal ? ` of ${fmt(g.stepGoal)}` : ""}`}>
        {fmt(steps)} steps{g?.stepGoal ? ` of ${fmt(g.stepGoal)}` : ""}
      </p>
    )}
    </>
  );
}

/** Under the rings: when Garmin last updated, what's still missing, and Sync now (it used to be only in Settings). */
function GarminFresh({ date }: { date: string }) {
  const { state } = useData();
  const st = useGarminStatus();
  if (st.state === "not-connected" || (st.state === "idle" && !state.recovery.length)) return null;
  const g = state.recovery.find((r) => r.date === date);
  const runPlanned = state.items.some((i) => i.area === "Run" && i.start === date && i.end === date && i.status !== "skipped");
  const runIn = state.logs.some((l) => l.kind === "run" && l.date === date && l.source === "garmin");
  const runLogged = state.logs.some((l) => l.kind === "run" && l.date === date);
  const f = garminFreshness({ asOf: g?.asOf, fetchedAt: g?.fetchedAt, sleepMissing: !g?.sleepH, runMissing: runPlanned && runLogged && !runIn });
  return (
    <p className={f.waiting ? "garmin-fresh waiting" : "garmin-fresh muted"}>
      {st.state === "syncing" ? "Checking Garmin…" : f.line}{" "}
      <button className="link-btn" onClick={() => void requestGarminSync()} disabled={st.state === "syncing"}>
        Sync now
      </button>
    </p>
  );
}

function useSessionDone(item: PlanItem, date: string) {
  const { state, actions } = useData();
  const done = doneOn(item, date, state.logs);
  const multiDay = item.start !== item.end;
  const [busy, setBusy] = useState(false);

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
  return { done, busy, markDone, undo };
}

function SessionCard({ item, date, next, onCollapse }: { item: PlanItem; date: string; next: boolean; onCollapse?: () => void }) {
  const { state, actions } = useData();
  const { done, busy, markDone, undo } = useSessionDone(item, date);
  const skipped = skippedOn(item, date);
  // Done cards collapse to their header row; long session text is clamped to 3 lines.
  const [show, setShow] = useState(false);
  const [more, setMore] = useState(false);
  const collapsed = done && !show;
  const longDetail = (item.detail?.length ?? 0) > 160;

  const appendResult = (line: string) => (item.results ? `${item.results}\n${line}` : line);
  const future = dayRole(date, localToday()) === "future";
  // The screen session starts the screen; the day is done when a screen saves, not by Mark done (page review, Dec 18).
  const screenDay = isScreenSession(item.title);
  const [screening, setScreening] = useState(false);

  return (
    <article className={done ? "card session done" : next ? "card session next" : "card session"}>
      <div className="card-head">
        <Tags
          qualities={itemQualities(item, item.area === "Strength" ? exercisesForSession(item.title, state.exercises, item.exercises) : [])}
          area={item.area}
          extra={item.area === "Strength" && isTestSession(item.title) ? ["Max test"] : undefined}
        />
        <span className="head-actions">
          {done ? (
            <button className="status done" onClick={undo} disabled={busy} aria-pressed={true} title="Tap to undo">✓ Done</button>
          ) : (
            !future && !screenDay && <button className="status" onClick={() => markDone()} disabled={busy}>Mark done</button>
          )}
          {onCollapse && (
            <button className="icon-btn" onClick={onCollapse} aria-label={`Close ${item.title}`}><CloseIcon /></button>
          )}
        </span>
      </div>
      <h2>{sessionTitle(item)}</h2>
      {skipped && (
        <p className="muted">
          Skipped. <button className="link-btn" onClick={() => actions.updateItem(item.id, item.status === "skipped" ? { status: "todo" } : { skippedDays: (item.skippedDays ?? []).filter((x) => x !== date) })}>Restore</button>
        </p>
      )}
      {!skipped && item.area === "Strength" && <LocationSwitch item={item} />}
      {!skipped && !screenDay && <StartWorkout item={item} date={date} next={next && !done} done={done} />}
      {!skipped && screenDay && !done && !future && (
        <div className="actions">
          <button className={next ? "primary go" : "go secondary-go"} onClick={() => setScreening(true)}>Start the foundation screen</button>
        </div>
      )}
      {screening && (
        <ScreenFlow today={date} onClose={() => setScreening(false)} />
      )}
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

      {item.area === "Run" && (() => {
        const target = runTarget(item, state.settings.easyHrCap);
        const logged = state.logs.find((l) => l.kind === "run" && l.date === date && (l.itemId === item.id || l.source === "garmin"));
        const check = logged ? runCheck({ avgHr: logged.avgHr, title: item.title }, state.settings.easyHrCap) : null;
        if (check) return <p className={check.ok ? "run-target" : "run-target over"}>{check.line}</p>;
        const lighter = !done ? runAdvice(adviceForDay(state.logs, state.settings, date)) : null;
        return (
          <>
            {target && !done && <p className="run-target">{target}</p>}
            {lighter && <p className="run-target over">{lighter}</p>}
          </>
        );
      })()}

      {item.area === "Run" && !done && future && <p className="muted">Log it on the day you run it, or move it to today from Plan.</p>}
      {item.area === "Run" && !done && !future && (
        <RunForm
          settings={state.settings}
          primary={next}
          onSave={async (r) => {
            await actions.addLog({ date, kind: "run", itemId: item.id, title: runLogTitle(item.title, r.distanceMi, (mi) => showDistance(mi, state.settings)), ...r, note: r.note || undefined });
            const line = `${showDistance(r.distanceMi, state.settings)}${r.durationMin ? ` in ${minutesLabel(r.durationMin)} (${paceLabel(r.distanceMi, r.durationMin, state.settings)})` : ""}${r.note ? ` · ${r.note}` : ""}`;
            await markDone({ results: appendResult(line) });
          }}
        />
      )}

      {item.area === "Review" && !done && (
        <div className="actions">
          <button onClick={() => actions.addRequest(`Weekly check-in for the week ending ${date}: read my logs and set next week's numbers.`)}>
            Ask Claude for the weekly check-in
          </button>
        </div>
      )}

      {!collapsed && item.results && <pre className="results">{item.results}</pre>}
    </article>
  );
}

function StrengthBlock({ item, date }: { item: PlanItem; date: string; next?: boolean }) {
  const { state, actions } = useData();
  const [adding, setAdding] = useState(false);
  const ladderNow = useLadder(date);
  const exs = forLocation(exercisesForSession(item.title, state.exercises, item.exercises), state.exercises, item.location ?? "gym");
  const test = isTestSession(item.title);
  // The same workout Start workout opens (readiness and unit applied), so the card and the workout agree.
  const plan = useMemo(() => {
    const unit = state.settings.weightUnit;
    const w = roundPlanToUnit(applyAdvice(withAfterPain(withLadder(buildWorkout(item, exs, date, "", test), ladderNow, exs), afterPainCarry(state.workouts, state.exercises, date), exs), adviceForDay(state.logs, state.settings, date), exs, state.settings.weightUnit), unit);
    return new Map(w.blocks.filter((b): b is WorkoutLift => b.type === "lift").map((b) => [b.exerciseId, liftLine(b, unit)]));
  }, [item, exs, date, test, state.logs, state.settings]);
  // Add an exercise before the workout: it goes into the session's plan (and into the open workout, if any).
  const canAdd = item.status !== "done" && dayRole(date, localToday()) !== "past";
  const open = state.workouts.find((x) => x.id === workoutId(item.id, date) && x.status === "active");
  const addButton = canAdd && (
    <>
      <button className="add-exercise-btn" onClick={() => setAdding(true)}>+ Add exercise</button>
      {adding && (
        <AddExerciseSheet
          context={`${sessionTitle(item)} · ${date === localToday() ? "today" : formatDay(date, false)}`}
          exclude={exs.map((e) => e.id)}
          onClose={() => setAdding(false)}
          onLift={async (ex, created) => {
            if (created) await actions.saveExercise(ex);
            const current = exercisesForSession(item.title, state.exercises, item.exercises).map((e) => e.id);
            await actions.changePlan({ updates: [{ id: item.id, patch: planWithLift(current, ex.id) }] }, `Added ${ex.name} to ${item.title}`, true);
            if (open) await actions.saveWorkout(insertAfterLifts(open, preparedLift(open, ex, ladderNow, adviceForDay(state.logs, state.settings, date), state.settings.weightUnit)));
          }}
          onQuick={async (name, sets, reps) => {
            const id = `q${Math.random().toString(36).slice(2, 8)}`;
            await actions.changePlan({ updates: [{ id: item.id, patch: planWithQuickStep(item, name, sets, reps, id) }] }, `Added ${name.trim()} (${sets} × ${reps}) to ${item.title}`, true);
            if (open) await actions.saveWorkout(insertAfterLifts(open, quickStepBlock(name, sets, reps, id)));
          }}
        />
      )}
    </>
  );
  if (exs.length === 0) {
    return (
      <div className="lift-summary">
        <AddedSteps item={item} n={0} canEdit={canAdd} />
        {(item.steps ?? []).every((s) => !s.added) && <p className="muted">No lifts in this session yet.</p>}
        {addButton}
      </div>
    );
  }
  // The card names the lifts; Start workout is the one way to log them (sets, rest, readiness, test guards).
  return (
    <div className="lift-summary">
      <ul>
        {exs.map((ex, n) => {
          const logged = lastLogged(state.logs, ex, date, state.settings.weightUnit);
          return (
            <li key={ex.id} className={logged ? "done" : ""}>
              <span className="lift-n" aria-hidden="true">{String(n + 1).padStart(2, "0")}</span>
              <span className="lift-title">{ex.name}</span>
              <span className="mono muted">{logged ? `✓ ${logged}` : plan.get(ex.id) ?? liftPlanLine(ex, test, state.settings.weightUnit)}</span>
              {!logged && (() => {
                const why = liftWhy(ex, state.logs, date, test, ladderNow, state.settings.weightUnit);
                return why ? <span className="lift-why-line">{why}</span> : null;
              })()}
            </li>
          );
        })}
      </ul>
      {(() => {
        // Define each term the first time it shows: the test day itself, else the lines' max test / find your weight.
        const lines = exs.map((ex) => plan.get(ex.id) ?? liftPlanLine(ex, test, state.settings.weightUnit));
        if (test) return <WhatsThis term="testDay" />;
        return (
          <>
            {lines.includes("max test") && <WhatsThis term="maxTest" />}
            {lines.includes("find your weight") && <WhatsThis term="findWeight" />}
          </>
        );
      })()}
      <AddedSteps item={item} n={exs.length} canEdit={canAdd} />
      {addButton}
    </div>
  );
}

/** Exercises added from Today as sets × reps: listed under the lifts, removable until the session is done. */
function AddedSteps({ item, n, canEdit }: { item: PlanItem; n: number; canEdit: boolean }) {
  const { actions } = useData();
  const added = (item.steps ?? []).filter((s) => s.added);
  if (added.length === 0) return null;
  return (
    <ul className="added-steps">
      {added.map((s, i) => (
        <li key={s.id}>
          <span className="lift-n" aria-hidden="true">{String(n + i + 1).padStart(2, "0")}</span>
          <span className="lift-title">{s.name}</span>
          <span className="mono muted">{s.target}</span>
          {canEdit && (
            <button
              className="link-btn"
              aria-label={`Remove ${s.name}`}
              onClick={() => actions.changePlan({ updates: [{ id: item.id, patch: { steps: (item.steps ?? []).filter((x) => x.id !== s.id) } }] }, `Removed ${s.name} from ${item.title}`, true)}
            >
              Remove
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function lastLoggedEntry(logs: LogEntry[], ex: Exercise, date: string): LogEntry | undefined {
  return logs.filter((x) => x.exerciseId === ex.id && x.date === date).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

function lastLogged(logs: LogEntry[], ex: Exercise, date: string, unit: "lb" | "kg"): string | null {
  const l = lastLoggedEntry(logs, ex, date);
  return l ? doneSummary(l.sessionKind, l.sets ?? [], l.outcome ?? "Logged", unit) : null;
}

function FreeDay({ date }: { date: string }) {
  const { state, actions } = useData();
  const ladderNow = useLadder(date);
  const setOpen = useContext(OpenWorkout);
  const [mode, setMode] = useState<"none" | "run" | "strength">("none");
  const [picked, setPicked] = useState<string[]>([]);
  const role = dayRole(date, localToday());
  const planned = state.items.filter((i) => i.kind === "session");
  const started = planned.some((i) => i.start <= date);
  const firstStart = planned.map((i) => i.start).filter((d) => d > date).sort()[0];

  // An unplanned lift today runs in the same workout screen as planned ones (readiness, rest, test guards).
  async function startFree() {
    const exs = state.exercises.filter((e) => picked.includes(e.id));
    const item: PlanItem = { id: "free", kind: "session", area: "Strength", title: "Extra strength", start: date, end: date, status: "todo", owner: "me", detail: "", results: "", exercises: picked };
    const existing = state.workouts.find((w) => w.id === workoutId(item.id, date) && w.status === "active");
    if (existing) return setOpen(existing);
    const w = roundPlanToUnit(applyAdvice(withAfterPain(withLadder(withPostureWarmup(buildWorkout(item, exs, date, new Date().toISOString()), state.settings.postureWarmup ? postureWarmup(state.logs, date) : null), ladderNow, exs), afterPainCarry(state.workouts, state.exercises, date), exs), adviceForDay(state.logs, state.settings, date), exs, state.settings.weightUnit), state.settings.weightUnit);
    await actions.saveWorkout(w);
    setOpen(w);
  }

  return (
    <article className="card">
      {planned.length === 0 ? (
        <>
          <h2>Nothing planned</h2>
          <p className="muted">Make a plan with Get started, or log a run or lift you did today.</p>
        </>
      ) : !started && firstStart ? (
        <>
          <h2>Plan starts {formatDay(firstStart)}</h2>
          <p className="muted">Until then: walk, stretch, sleep. Log a run or lift if you do one.</p>
        </>
      ) : (
        <>
          <h2>Rest day</h2>
          <p className="muted">
            Walk, stretch, sleep. Recovery is when you get stronger.
            {role === "today" ? " Log something if you did it anyway." : role === "past" ? ` Log something if you did it on ${formatDay(date)}.` : ""}
          </p>
        </>
      )}
      {role !== "future" && (
        <div className="chips-row">
          {(["run", "strength"] as const).map((m) => (
            <button key={m} className={mode === m ? "chip on" : "chip"} aria-pressed={mode === m} onClick={() => setMode(mode === m ? "none" : m)}>
              {m === "run" ? "Run" : "Strength"}
            </button>
          ))}
        </div>
      )}
      {role !== "future" && mode === "run" && (
        <RunForm settings={state.settings} onSave={(r) => actions.addLog({ date, kind: "run", title: "Run", ...r, note: r.note || undefined })} />
      )}
      {role === "today" && mode === "strength" && (
        <>
          <p className="muted">Pick the lifts you're doing:</p>
          <div className="chips-row">
            {state.exercises.map((ex) => (
              <button
                key={ex.id}
                className={picked.includes(ex.id) ? "chip on" : "chip"}
                aria-pressed={picked.includes(ex.id)}
                onClick={() => setPicked(picked.includes(ex.id) ? picked.filter((x) => x !== ex.id) : [...picked, ex.id])}
              >
                {ex.name}
              </button>
            ))}
          </div>
          <div className="actions">
            <button className="go secondary-go" disabled={picked.length === 0} onClick={startFree}>Start workout</button>
          </div>
        </>
      )}
      {role === "past" &&
        mode === "strength" &&
        state.exercises.map((ex) => (
          <StrengthCard
            key={ex.id}
            emphasize={false}
            exercise={ex}
            forceTest={false}
            unit={state.settings.weightUnit}
            loggedToday={lastLogged(state.logs, ex, date, state.settings.weightUnit)}
            todayLog={lastLoggedEntry(state.logs, ex, date)}
            onSave={(kind, sets, note, replaceLogId) => actions.logStrength({ exercise: ex, kind, sets, date, note, replaceLogId })}
          />
        ))}
    </article>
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
        {/* The eyebrow names the card; a fixed "Scale" heading under it said nothing (removed Dec 6). */}
        <p className="eyebrow">Weigh-in · <span className="unit">15 s</span></p>
        <button className="link-btn" onClick={onOpenBody}>Body trends</button>
      </div>
      {todays && !again ? (
        <>
          <div className="weigh-done" style={{ marginTop: 10 }}>
            <span className="tick-box"><CheckIcon /></span>
            <div style={{ flex: 1 }}>
              <div>
                {showWeight(todays.weightLb!, s)}
                {todays.bodyFatPct != null ? ` · ${formatNum(todays.bodyFatPct, 1)}% body fat` : ""}
                {todays.waterPct != null ? ` · ${todays.waterPct}% water` : ""}
                {todays.muscleMassLb != null ? ` · ${showWeight(todays.muscleMassLb, s)} muscle` : ""}
                {todays.scale ? ` · ${todays.scale}` : ""}
              </div>
              <div className="mono muted">
                7-day avg {avg ? showWeight(avg.value, s) : "–"}
                {fatAvg ? ` · ${formatNum(fatAvg.value, 1)}% body fat` : ""}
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



/** TD-7: one 2-minute card a day, picked to match today's sessions. Done counts; it never blocks training. */
function useTodayLesson(date: string) {
  const { state } = useData();
  const learn = state.settings.learn ?? {};
  const read = learn.read ?? {};
  const forToday = lessonsForDay(state.lessons, state.items, date, (i) => (i.area === "Strength" ? exercisesForSession(i.title, state.exercises, i.exercises) : []));
  const lesson = dailyLesson(state.lessons, forToday, read, learn.assigned ?? {}, date);
  return { lesson, done: !!lesson && read[lesson.id] === date };
}

function DailyLesson({ date }: { date: string }) {
  const { actions } = useData();
  const openLearn = useOpenLearn();
  const [open, setOpen] = useState(false);
  const { lesson, done } = useTodayLesson(date);
  if (!lesson) return null;
  return (
    <article className={done ? "card session done" : "card"}>
      <div className="card-head">
        <span className="tags">
          <span className="tag plain">Learn · <span className="unit">{lesson.minutes ?? 2} min</span></span>
          <Tags qualities={lesson.qualities} />
        </span>
        {done ? (
          <button className="status done" onClick={() => actions.markLessonRead(lesson.id, date, false)} aria-pressed={true} title="Tap to undo">✓ Done</button>
        ) : (
          <button className="status" onClick={() => actions.markLessonRead(lesson.id, date, true)} aria-pressed={false}>Done</button>
        )}
      </div>
      <h2 style={{ fontSize: "var(--fs-xl)", marginTop: 10 }}>{lesson.title}</h2>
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
  // Switching mid-workout would leave the open workout on the other place's lifts.
  const active = state.workouts.some((w) => w.itemId === item.id && w.status === "active");
  return (
    <div className="segmented loc-switch" role="group" aria-label="Where you're training">
      <div>
        {(["garage", "gym"] as const).map((l) => (
          <button key={l} className={loc === l ? "on" : ""} aria-pressed={loc === l} disabled={active && loc !== l} onClick={() => actions.updateItem(item.id, { location: l })}>
            {l === "garage" ? "Garage" : "Gym"}
          </button>
        ))}
      </div>
      {active && <p className="muted">Finish or discard the workout to switch.</p>}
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
  const ladderNow = useLadder(date);
  const setOpen = useContext(OpenWorkout);
  const [confirmPast, setConfirmPast] = useState(false);
  const pickDay = useContext(PickDay);
  const existing = state.workouts.find((w) => w.id === workoutId(item.id, date));
  const hasContent = item.area === "Strength" || (item.steps?.length ?? 0) > 0;
  if (!hasContent && !existing) return null;
  const today = localToday();
  const role = dayRole(date, today);

  const [screening, setScreening] = useState(false);
  // After the gate's screen saves, the test starts by itself (page review, Dec 19) instead of a second tap on Start.
  const [startAfter, setStartAfter] = useState(false);
  useEffect(() => {
    if (startAfter && ladderNow.screened) {
      setStartAfter(false);
      void start();
    }
  }, [startAfter, ladderNow.screened]);
  // A test day waits for a saved foundation check: Start opens the screen first (page review, Dec 18, Plan fix 1).
  const gated = !existing && testNeedsScreen(item.title, ladderNow.screened);

  async function start() {
    if (existing && existing.status === "active") return setOpen(existing);
    if (gated) return setScreening(true);
    const exs = sessionExercises(item, state.exercises);
    // R4/R10: the day's readiness (or easy mode) makes lifts lighter, with the reason on each lift.
    const w = roundPlanToUnit(applyAdvice(withAfterPain(withLadder(withPostureWarmup(buildWorkout(item, exs, date, new Date().toISOString(), isTestSession(item.title)), state.settings.postureWarmup ? postureWarmup(state.logs, date) : null), ladderNow, exs), afterPainCarry(state.workouts, state.exercises, date), exs), adviceForDay(state.logs, state.settings, date), exs, state.settings.weightUnit), state.settings.weightUnit);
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
      ) : done ? null : existing || role === "today" ? (
        <div className="actions">
          <button className={next && role === "today" ? "primary go" : "go secondary-go"} onClick={start}>
            {existing ? `Resume workout · ${p?.done}/${p?.total}` : "Start workout"}
          </button>
          {gated && <p className="muted test-gate">No foundation check saved yet: Start opens it first, then the test.</p>}
          {screening && <ScreenFlow today={date} onClose={() => setScreening(false)} onSaved={() => setStartAfter(true)} />}
        </div>
      ) : role === "future" ? (
        // Logging on a future day would date the work wrong and move the next weights early.
        item.start === item.end && (
          <div className="actions">
            <button
              className="go secondary-go"
              onClick={async () => {
                await actions.changePlan({ updates: [{ id: item.id, patch: { start: today, end: today } }] }, `Moved ${item.title} from ${formatDay(item.start)} to today`, true);
                pickDay(today);
              }}
            >
              Move to today
            </button>
          </div>
        )
      ) : confirmPast ? (
        <div className="confirm-inline" role="alertdialog" aria-label={`Log ${item.title} for ${formatDay(date)}?`}>
          <p>Log this workout for {formatDay(date)}? It's saved on that day and sets your next weights.</p>
          <div className="actions">
            <button className="primary" onClick={start}>Log it for {formatDay(date)}</button>
            <button onClick={() => setConfirmPast(false)}>Keep</button>
          </div>
        </div>
      ) : (
        <div className="actions">
          <button className="go secondary-go" onClick={() => setConfirmPast(true)}>Log it for {formatDay(date)}</button>
        </div>
      )}
    </>
  );
}
