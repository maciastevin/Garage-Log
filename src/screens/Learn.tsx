import { DialogKeys } from "../components/DialogKeys";
import { createContext, useContext, useMemo, useState } from "react";
import { Tags } from "../components/Brand";
import { BodyIcon, BookIcon, CheckIcon, ChevronRight, CloseIcon, SpineIcon } from "../components/Icons";
import type { Lesson } from "../data/lessons";
import { useData } from "../data/store";
import { localToday } from "../engine/dates";
import { forTodayCards, lessonsForDay, libraryCards, searchLessons } from "../engine/learn";
import { QUALITIES, QUALITY_LABEL } from "../engine/qualities";
import { exercisesForSession } from "../engine/session";
import "./Learn.css";
import { AREA_LESSONS, PHILOSOPHY_SERIES } from "../data/philosophyLessons";
import { ScreenFlow, useLadder } from "../components/Foundation";
import { areaFindings, retestStatus } from "../engine/foundation";

/** Opens Learn from anywhere (menu, How links, Today's lesson). */
export const LearnNav = createContext<(lessonId?: string) => void>(() => {});
export const useOpenLearn = () => useContext(LearnNav);

/** One lesson card (LN-2): rules, cues, mistakes, the exercises it covers. */
export function LessonBody({ lesson }: { lesson: Lesson }) {
  const { state } = useData();
  const names = lesson.exerciseIds.map((id) => state.exercises.find((e) => e.id === id)?.name).filter(Boolean) as string[];
  return (
    <div className="lesson-body">
      <h3 className="sub">Key rules</h3>
      <ol className="lesson-list">
        {lesson.keyRules.map((r, i) => <li key={i}>{r}</li>)}
      </ol>
      {lesson.cues.length > 0 && (
        <>
          <h3 className="sub">Form cues</h3>
          <ul className="lesson-list">{lesson.cues.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </>
      )}
      {lesson.mistakes.length > 0 && (
        <>
          <h3 className="sub">Common mistakes</h3>
          <ul className="lesson-list mistakes">{lesson.mistakes.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </>
      )}
      {names.length > 0 && <p className="mono muted">Applies to: {names.join(" · ")}</p>}
    </div>
  );
}

/** LN-1..LN-4: the library, with "For today" on top, quality filter and search. */

export default function Learn({ focus, onClose }: { focus?: string; onClose: () => void }) {
  const { state, actions } = useData();
  const today = localToday();
  const [quality, setQuality] = useState<string | null>(null);
  const [text, setText] = useState("");
  // Open state is keyed by section ("today:ph-squat-waits"), so one tap opens one card even if it were listed twice.
  const [open, setOpen] = useState<string | null>(focus ? `how:${focus}` : null);
  const read = state.settings.learn?.read ?? {};
  const ladderNow = useLadder(today);
  const [screening, setScreening] = useState<null | "screen" | "retest">(null);

  const forToday = useMemo(
    () => lessonsForDay(state.lessons, state.items, today, (i) => (i.area === "Strength" ? exercisesForSession(i.title, state.exercises, i.exercises) : [])),
    [state.lessons, state.items, state.exercises, today]
  );
  const list = searchLessons(state.lessons, quality, text, state.exercises);
  const focused = focus ? state.lessons.find((l) => l.id === focus) : undefined;
  // Page review (Dec 18), Learn fix 1: each card once, at the right rung.
  const top = !focused && !quality && !text;
  const correctAreas = ladderNow.areas.filter((a) => a.stage === 2).map((a) => a.area);
  const aboveIds = top ? [...PHILOSOPHY_SERIES, ...correctAreas.map((a) => AREA_LESSONS[a as keyof typeof AREA_LESSONS])] : [];
  const todayCards = top ? forTodayCards(forToday, { areaLessons: AREA_LESSONS, correctAreas, shownAbove: aboveIds }) : [];
  const libraryList = top ? libraryCards(list, { areaLessons: AREA_LESSONS, correctAreas, shownAbove: [...aboveIds, ...todayCards.map((l) => l.id)] }) : list;

  // Design C: the library is one list of short rows; a row opens into the full card in place.
  const row = (section: string) => (l: Lesson) => {
    const isOpen = open === `${section}:${l.id}`;
    if (isOpen) return <li key={l.id} className="lesson-open">{card(section)(l)}</li>;
    const q = l.qualities[0];
    return (
      <li key={l.id}>
        <button className="lesson-row" onClick={() => setOpen(`${section}:${l.id}`)} aria-expanded={false}>
          <span className="lesson-row-text">
            <span className="lesson-row-title">{l.title}</span>
            <span className="lesson-row-sub">{[q ? q[0].toUpperCase() + q.slice(1) : null, l.minutes ? `${l.minutes} min` : null].filter(Boolean).join(" · ")}</span>
          </span>
          {read[l.id] ? <span className="read-pill">Read</span> : <ChevronRight />}
        </button>
      </li>
    );
  };
  const card = (section: string) => (l: Lesson) => {
    const key = `${section}:${l.id}`;
    const isOpen = open === key;
    return (
      <article key={l.id} className={isOpen ? "card lesson open" : "card lesson"}>
        <button className="lesson-head" onClick={() => setOpen(isOpen ? null : key)} aria-expanded={isOpen}>
          <span className="lesson-title">
            {read[l.id] && <span className="tick" aria-label="read"><CheckIcon /></span>}
            {l.title}
          </span>
          <span className="muted">{l.summary}</span>
          <Tags qualities={l.qualities} />
        </button>
        {isOpen && (
          <>
            <LessonBody lesson={l} />
            <div className="actions">
              <button onClick={() => actions.markLessonRead(l.id, today, !read[l.id])}>{read[l.id] ? "Mark unread" : "Mark read"}</button>
            </div>
          </>
        )}
      </article>
    );
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Learn">
        <DialogKeys onClose={onClose} />
      <header className="overlay-head">
        <div>
          <p className="eyebrow">{state.lessons.length} cards · {Object.keys(read).length} read</p>
          <h2>Learn</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="overlay-body scroll">
        {focused && (
          <>
            <h3 className="sub" style={{ marginTop: 0 }}>How</h3>
            {card("how")(focused)}
          </>
        )}
        {!focused && !quality && !text && (() => {
          // The philosophy series first, then cards for areas at Correct.
          const series = PHILOSOPHY_SERIES.map((id) => state.lessons.find((l) => l.id === id)).filter((l): l is Lesson => !!l);
          const done = series.filter((l) => read[l.id]).length;
          const mine = ladderNow.areas
            .filter((a) => a.stage === 2)
            .map((a) => ({ a, l: state.lessons.find((x) => x.id === AREA_LESSONS[a.area]) }))
            .filter((x): x is { a: typeof x.a; l: Lesson } => !!x.l);
          // Page review (Dec 17), Learn fix 1: reading leads to one next step — the screen, or the retest that's due.
          const firstDue = mine.find(({ a }) => retestStatus(a, today)?.due)?.a.area;
          return (
            <>
              {!ladderNow.screened && (
                <article className="card learn-next">
                  <p className="eyebrow">Evaluate first</p>
                  <p>The foundation check decides where each part of you starts, so these cards can speak to your own results.</p>
                  <button className="primary" onClick={() => setScreening("screen")}>Start the foundation check</button>
                </article>
              )}
              <h3 className="sub" style={ladderNow.screened ? { marginTop: 0 } : undefined}>The philosophy · {done} of {series.length} read</h3>
              <ul className="lesson-list">{series.map(row("series"))}</ul>
              {mine.length > 0 && (
                <>
                  <h3 className="sub">For where you are: {ladderNow.areas.filter((a) => a.stage === 2).map((a) => a.label.toLowerCase()).join(" and ")} at Correct</h3>
                  {mine.map(({ a, l }) => {
                    const r = retestStatus(a, today);
                    const found = areaFindings(a);
                    return (
                      <div key={l.id} className="learn-area">
                        <div className="learn-area-head">
                          <span className="learn-area-name">{a.label}</span>
                          {found && <span className="mono">{found}</span>}
                          {r && !(r.due && a.area === firstDue) && <span className={r.due ? "learn-retest due" : "learn-retest"}>{r.text}</span>}
                          {r?.due && a.area === firstDue && <button className="primary" onClick={() => setScreening("retest")}>{r.text}</button>}
                        </div>
                        {card("area")(l)}
                      </div>
                    );
                  })}
                </>
              )}
            </>
          );
        })()}
        {todayCards.length > 0 && (
          <>
            <h3 className="sub" style={{ marginTop: 0 }}>For today</h3>
            {todayCards.map(card("today"))}
          </>
        )}
        <h3 className="sub">Library</h3>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search by exercise or topic" aria-label="Search lessons" />
        <div className="chips-row scroll">
          <button aria-pressed={quality == null} className={quality == null ? "chip on" : "chip"} onClick={() => setQuality(null)}>All</button>
          {QUALITIES.filter((q) => state.lessons.some((l) => l.qualities.includes(q))).map((q) => (
            <button key={q} aria-pressed={quality === q} className={quality === q ? "chip on" : "chip"} onClick={() => setQuality(quality === q ? null : q)}>{QUALITY_LABEL[q][0].toUpperCase() + QUALITY_LABEL[q].slice(1)}</button>
          ))}
        </div>
        {list.length === 0 ? <p className="muted">No cards match.</p> : <ul className="lesson-list">{libraryList.map(row("library"))}</ul>}
        <SuggestTopic initial={list.length === 0 ? text : ""} />
      </div>
      {screening && <ScreenFlow today={today} retest={screening === "retest"} onClose={() => setScreening(null)} />}
    </div>
  );
}

export const TOPIC_PREFIX = "Learn topic: ";

/** Ask Claude for a new card. Sends a request; topics already asked for show as "Asked". */
function SuggestTopic({ initial }: { initial: string }) {
  const { state, actions } = useData();
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const pending = state.requests
    .filter((r) => r.status !== "done" && r.text.startsWith(TOPIC_PREFIX))
    .map((r) => r.text.slice(TOPIC_PREFIX.length).split(". Write")[0]);

  async function send() {
    const t = topic.trim();
    if (!t) return;
    setBusy(true);
    try {
      await actions.addRequest(`${TOPIC_PREFIX}${t}. Write a Learn card for the app from my knowledge base and plan.`);
      setSent(t);
      setTopic("");
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="card suggest-topic">
      <div className="row-between">
        <div>
          <p className="eyebrow">Missing something?</p>
          <h3 className="suggest-title">Suggest a topic</h3>
        </div>
        {!open && <button onClick={() => { setOpen(true); setTopic(initial); }}>Suggest</button>}
      </div>
      {open && (
        <form className="suggest-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <input autoFocus value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. rope climb technique, eating before a race" aria-label="Topic" />
          <div className="actions">
            <button type="submit" disabled={busy || !topic.trim()}>{busy ? "Saving…" : "Save for Claude"}</button>
            <button type="button" className="link-btn" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
      {sent && <p className="saved">Saved. Claude adds the card next time it checks the Garage Log.</p>}
      {pending.length > 0 && (
        <ul className="suggest-pending">
          {pending.map((p, i) => <li key={i}><span className="mono muted">Asked</span> {p}</li>)}
        </ul>
      )}
    </article>
  );
}

/** Top-bar hamburger menu: Learn first (decided Nov 30), then Body and Posture check. Settings lives on the profile icon only. */
export function MenuSheet({ onClose, onLearn, onBody, onPosture }: { onClose: () => void; onLearn: () => void; onBody: () => void; onPosture: () => void }) {
  // Design C: icon square, name and hint, chevron.
  const item = (label: string, hint: string, fn: () => void, icon: React.ReactNode) => (
    <button className="menu-item" onClick={() => { onClose(); fn(); }}>
      <span className="menu-icon" aria-hidden="true">{icon}</span>
      <span className="menu-text">
        <span className="menu-label">{label}</span>
        <span className="muted">{hint}</span>
      </span>
      <ChevronRight />
    </button>
  );
  return (
    <div className="menu-scrim" onClick={onClose}>
      <nav className="menu-sheet" role="dialog" aria-modal="true" aria-label="Menu" onClick={(e) => e.stopPropagation()}>
        <DialogKeys onClose={onClose} />
        {item("Learn", "Lesson cards: how and why", onLearn, <BookIcon />)}
        {item("Body", "Weigh-ins, trends, progress photos", onBody, <BodyIcon />)}
        {item("Posture check", "Photo of how you stand, with exercises", onPosture, <SpineIcon />)}
      </nav>
    </div>
  );
}
