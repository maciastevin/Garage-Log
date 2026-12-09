import type { LogEntry, PlanItem } from "../data/model";
import type { Exercise } from "./types";

/**
 * The ten training qualities (Q-1..Q-4, GL-1): Galpin's nine exercise adaptations plus mobility and agility,
 * with cardio = aerobic capacity (VO2 max) and endurance = muscular + long steady endurance.
 * See the Training Philosophy and Testing doc. Agility, hypertrophy and anaerobic added Dec 9, 2026.
 */
export const QUALITIES = ["strength", "hypertrophy", "gymnastics", "mobility", "power", "speed", "agility", "anaerobic", "cardio", "endurance"] as const;
export type Quality = (typeof QUALITIES)[number];

/** What a tag says. Most are the id; hypertrophy reads "muscle size". */
export const QUALITY_LABEL: Record<Quality, string> = {
  strength: "strength",
  hypertrophy: "muscle size",
  gymnastics: "gymnastics",
  mobility: "mobility",
  power: "power",
  speed: "speed",
  agility: "agility",
  anaerobic: "anaerobic",
  cardio: "cardio",
  endurance: "endurance",
};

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
