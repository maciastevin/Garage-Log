import type { Lesson } from "../data/lessons";
import type { PlanItem } from "../data/model";
import { inRange } from "./dates";
import type { Exercise } from "./types";

/** Lessons in pack order. */
export function sortLessons(lessons: Lesson[]): Lesson[] {
  return [...lessons].sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.title.localeCompare(b.title));
}

/**
 * LN-4 "For today": cards that match the day's sessions, by exercise first, then by area.
 * `sessionExercises` maps a session id to its exercises.
 */
export function lessonsForDay(lessons: Lesson[], items: PlanItem[], date: string, sessionExercises: (item: PlanItem) => Exercise[]): Lesson[] {
  const sessions = items.filter((i) => i.kind === "session" && inRange(date, i.start, i.end));
  const exIds = new Set(sessions.flatMap((s) => sessionExercises(s).map((e) => e.id)));
  const areas = new Set<string>(sessions.map((s) => s.area));
  const score = (l: Lesson) => {
    const byEx = l.exerciseIds.filter((id) => exIds.has(id)).length;
    // A card about exactly these lifts beats a general one that lists every lift.
    const focus = byEx > 0 ? byEx / l.exerciseIds.length : 0;
    // A card written for other lifts ("hack squat first") is wrong for a day without them, even in the same area.
    if (l.exerciseIds.length > 0 && byEx === 0) return 0;
    const byArea = (l.areas ?? []).some((a) => areas.has(a)) ? 0.5 : 0;
    return focus + byArea;
  };
  return sortLessons(lessons)
    .map((l) => ({ l, s: score(l) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || (a.l.order ?? 999) - (b.l.order ?? 999))
    .map((x) => x.l);
}

/**
 * TD-7: one card per day, picked from today's matches without repeats until all are read.
 * A day keeps the card it was given (`assigned[date]`).
 * Order: first unread match for today → first unread card anywhere → the card read longest ago.
 */
export function dailyLesson(
  lessons: Lesson[],
  forToday: Lesson[],
  read: Record<string, string>,
  assigned: Record<string, string>,
  date: string
): Lesson | null {
  if (lessons.length === 0) return null;
  const byId = new Map(lessons.map((l) => [l.id, l]));
  const kept = assigned[date] && byId.get(assigned[date]);
  if (kept) return kept;
  const unreadToday = forToday.find((l) => !read[l.id]);
  if (unreadToday) return unreadToday;
  const unread = sortLessons(lessons).find((l) => !read[l.id]);
  if (unread) return unread;
  // Everything read: start over with today's match read longest ago, else the oldest read overall.
  const oldest = (ls: Lesson[]) => [...ls].sort((a, b) => (read[a.id] ?? "").localeCompare(read[b.id] ?? ""))[0];
  return oldest(forToday.length ? forToday : lessons) ?? null;
}

/** TD-6: the card for an exercise's How link: the most specific card that lists it. */
export function howLesson(lessons: Lesson[], exerciseId: string): Lesson | null {
  const matches = lessons.filter((l) => l.exerciseIds.includes(exerciseId));
  if (!matches.length) return null;
  return [...matches].sort((a, b) => a.exerciseIds.length - b.exerciseIds.length || (a.order ?? 999) - (b.order ?? 999))[0];
}

/** LN-3: filter by quality and search text (title, summary, exercise names). */
export function searchLessons(lessons: Lesson[], quality: string | null, text: string, exercises: Exercise[]): Lesson[] {
  const q = text.trim().toLowerCase();
  const names = new Map(exercises.map((e) => [e.id, e.name.toLowerCase()]));
  return sortLessons(lessons).filter((l) => {
    if (quality && !l.qualities.includes(quality as Lesson["qualities"][number])) return false;
    if (!q) return true;
    const hay = [l.title, l.summary, ...l.exerciseIds.map((id) => names.get(id) ?? id)].join(" ").toLowerCase();
    return hay.includes(q);
  });
}

/**
 * Page review (Dec 18), Learn fix 1: each card shows once, at the right rung. "For today" leaves out a card written
 * for an area (`areaLessons`) unless that area is at Correct, and any card already shown above it; the Library then
 * leaves out everything shown above (only when those sections show, i.e. no filter or search).
 */
export function forTodayCards(
  forDay: Lesson[],
  opts: { areaLessons: Record<string, string>; correctAreas: string[]; shownAbove: Iterable<string>; max?: number },
): Lesson[] {
  return libraryCards(forDay, opts).slice(0, opts.max ?? 4);
}

/** The Library without the cards already shown above it, or area cards for areas not at Correct (search still finds them). */
export function libraryCards(list: Lesson[], opts: { areaLessons: Record<string, string>; correctAreas: string[]; shownAbove: Iterable<string> }): Lesson[] {
  const shown = new Set(opts.shownAbove);
  const offRung = new Set(Object.entries(opts.areaLessons).filter(([area]) => !opts.correctAreas.includes(area)).map(([, id]) => id));
  return list.filter((l) => !shown.has(l.id) && !offRung.has(l.id));
}
