import type { LogEntry, PlanItem } from "../data/model";
import type { Exercise } from "./types";

/** The seven training qualities (Q-1..Q-4, GL-1). */
export const QUALITIES = ["strength", "gymnastics", "mobility", "power", "speed", "cardio", "endurance"] as const;
export type Quality = (typeof QUALITIES)[number];

/** Used only when the data carries no qualities: the plan area's main quality. Never guessed from titles. */
const AREA_DEFAULT: Record<string, Quality[]> = {
  Strength: ["strength"],
  Run: ["endurance"],
  Morning: ["mobility"],
  Mobility: ["mobility"],
};

function uniq(qs: Quality[]): Quality[] {
  return QUALITIES.filter((q) => qs.includes(q));
}

export function exerciseQualities(ex: Exercise): Quality[] {
  return ex.qualities?.length ? uniq(ex.qualities) : ["strength"];
}

/**
 * Qualities of a plan item: its own `qualities`, else (for a strength session) the union of its exercises',
 * else the area default. Non-training items (review, race, plan, app) have none.
 */
export function itemQualities(item: PlanItem, sessionExercises: Exercise[] = []): Quality[] {
  if (item.qualities?.length) return uniq(item.qualities);
  if (item.area === "Strength" && sessionExercises.length) return uniq(sessionExercises.flatMap(exerciseQualities));
  return AREA_DEFAULT[item.area] ?? [];
}

/** Qualities of a log entry: from its exercise, else its plan item, else its kind. Weigh-ins and meals have none. */
export function logQualities(log: LogEntry, exercises: Exercise[], items: PlanItem[]): Quality[] {
  if (log.exerciseId) {
    const ex = exercises.find((e) => e.id === log.exerciseId);
    if (ex) return exerciseQualities(ex);
  }
  if (log.itemId) {
    const it = items.find((i) => i.id === log.itemId);
    if (it?.qualities?.length) return uniq(it.qualities);
  }
  if (log.kind === "strength") return ["strength"];
  if (log.kind === "run") return ["endurance"];
  if (log.kind === "mobility") return ["mobility"];
  return [];
}
