/**
 * Posture warm-up (app rule, not from the program): turns your latest posture checks into a short block at the
 * start of every workout's warm-up, so the corrective drills get done three or more times a week without a
 * separate session. Turned on from the posture result or Plan (settings.postureWarmup).
 *
 * Rules: docs/barseagle-rules.md, "Posture warm-up".
 */
import type { LogEntry } from "../data/model";
import { momentAt } from "./compare";
import { DRILLS, type FindingKey } from "@sunbranch/posture-check";
import type { Workout, WorkoutStepEntry } from "./workout";
import { addDays } from "./dates";

/** At most this many drills: about 5–6 minutes, short enough to keep. */
export const WARMUP_DRILLS = 3;
/**
 * Re-check posture every 2 weeks, every view (Tevin, Dec 21: 14 days, matching the knowledge base and the area
 * retest). Older checks ask for a re-check (the drills may be fixing something already fixed).
 */
export const RECHECK_DAYS = 14;

export interface WarmupDrill { id: string; name: string; dose: string; cue: string; forLabel: string }
export interface PostureWarmup {
  drills: WarmupDrill[];
  /** Oldest check the drills come from (YYYY-MM-DD). */
  from: string;
  /** True when that check is older than RECHECK_DAYS. */
  recheck: boolean;
}

const RANK = { notable: 0, mild: 1, ok: 2 } as const;

/**
 * The warm-up from the latest check of each view on or before `today`: flagged lines, "work on this" first, one
 * drill each (the first drill not already picked for an earlier line), up to WARMUP_DRILLS. Null when nothing is
 * flagged.
 */
export function postureWarmup(logs: LogEntry[], today: string): PostureWarmup | null {
  const m = momentAt(logs, today);
  const flagged = Object.values(m.views)
    .flatMap((v) => v!.posture.findings.filter((f) => f.severity !== "ok" && f.key in DRILLS).map((f) => ({ f, date: v!.date })))
    .sort((a, b) => RANK[a.f.severity] - RANK[b.f.severity] || b.date.localeCompare(a.date));
  const drills: WarmupDrill[] = [];
  const used = new Set<string>();
  const dates: string[] = [];
  for (const { f, date } of flagged) {
    if (drills.length >= WARMUP_DRILLS) break;
    const d = DRILLS[f.key as FindingKey].drills.find((x) => !used.has(x.name));
    if (!d) continue;
    used.add(d.name);
    dates.push(date);
    drills.push({ id: `posture-${d.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`, name: d.name, dose: d.dose, cue: d.cue, forLabel: f.label });
  }
  if (!drills.length) return null;
  const from = dates.sort()[0];
  return { drills, from, recheck: addDays(from, RECHECK_DAYS) < today };
}

/** The warm-up as workout check-off steps, first in the warm-up section. Adds nothing twice. */
export function withPostureWarmup(w: Workout, warm: PostureWarmup | null): Workout {
  if (!warm) return w;
  const have = new Set(w.blocks.map((b) => (b.type === "step" ? b.id : "")));
  const steps: WorkoutStepEntry[] = warm.drills
    .filter((d) => !have.has(d.id))
    .map((d) => ({ type: "step", id: d.id, name: `Posture: ${d.name}`, section: "warmup", target: d.dose, done: false }));
  return steps.length ? { ...w, blocks: [...steps, ...w.blocks] } : w;
}
