import type { GarminActivity, LogEntry, PlanItem } from "../data/model";
import type { Workout } from "./workout";

/**
 * Item 2: Garmin activities land on the matching Garage Log session instead of becoming duplicate entries.
 * - Runs: a Garmin run on a day with a planned run marks that session done (log.itemId), and a run you
 *   already logged by hand that day (similar distance) is updated with Garmin's numbers instead of added twice.
 * - Everything else (strength, yoga, walks…): kept aside and attached to that day's workout.
 */

export const isRunType = (t: string) => /run/i.test(t);

/** Which plan areas a Garmin activity type fits. */
export function areasFor(typeKey: string): string[] {
  const t = typeKey.toLowerCase();
  if (isRunType(t)) return ["Run"];
  if (/strength|hiit|indoor_cardio|cardio|fitness_equipment|training/.test(t)) return ["Strength"];
  if (/yoga|pilates|breath|mobility|flexibility|stretch/.test(t)) return ["Morning", "Mobility"];
  if (/walk|hik/.test(t)) return ["Run", "Mobility", "Morning"];
  return [];
}

export interface RunImportPlan {
  /** New run logs to write (already linked to a run session when one fits). */
  create: LogEntry[];
  /** Manual run logs to update with Garmin's numbers (no second entry). */
  merge: { logId: string; patch: Partial<LogEntry> }[];
  /** Run sessions to mark done. */
  complete: string[];
}

const close = (a: number | undefined, b: number | undefined, tol = 0.15) => a != null && b != null && b > 0 && Math.abs(a - b) / b <= tol;

/** The Garmin ids a deleted log stands for (its own id when it came from Garmin, and any merged activity). */
export function garminIdsOf(log: Pick<LogEntry, "id" | "source" | "garminActivityId">): string[] {
  return [log.source === "garmin" ? log.id : "", log.garminActivityId ?? ""].filter(Boolean);
}

/**
 * Decide what each synced Garmin run does. `runs` are Garmin run logs (id garmin-…); already-known ids are skipped,
 * and ids in `deleted` (runs you deleted) are never re-created.
 */
export function planRunImport(runs: LogEntry[], logs: LogEntry[], items: PlanItem[], deleted: string[] = []): RunImportPlan {
  const known = new Set(logs.map((l) => l.id).concat(logs.map((l) => l.garminActivityId ?? "").filter(Boolean)));
  const gone = new Set(deleted);
  const plan: RunImportPlan = { create: [], merge: [], complete: [] };
  const usedManual = new Set<string>();
  const usedItems = new Set<string>();
  const byId = new Map(logs.map((l) => [l.id, l]));
  for (const r of [...runs].sort((a, b) => a.id.localeCompare(b.id))) {
    if (gone.has(r.id)) continue; // you deleted it: a sync never brings it back
    if (known.has(r.id)) {
      // Runs saved before moving time was used kept elapsed time; correct them unless edited by hand.
      const old = byId.get(r.id);
      if (old && old.source === "garmin" && !old.updatedAt && r.durationMin != null && old.durationMin != null && Math.abs(old.durationMin - r.durationMin) >= 0.5) {
        plan.merge.push({ logId: old.id, patch: { durationMin: r.durationMin } });
      }
      continue;
    }
    // A run you logged by hand the same day, similar distance, not yet from Garmin: merge into it.
    const open = (l: LogEntry) => l.kind === "run" && l.source !== "garmin" && !l.garminActivityId && l.date === r.date && !usedManual.has(l.id);
    // Typed distances are rough, so a planned run you logged by hand also matches on time (within 25%): the watch
    // syncs late, and its run should update yours, not sit next to it (Dec 2026).
    const manual =
      logs.find((l) => open(l) && close(l.distanceMi, r.distanceMi)) ??
      logs.find((l) => open(l) && !!l.itemId && close(l.durationMin, r.durationMin, 0.25));
    if (manual) {
      usedManual.add(manual.id);
      plan.merge.push({
        logId: manual.id,
        // The watch's numbers win; a "(ran 1.7 mi)" note from the typed distance would now be stale.
        patch: { distanceMi: r.distanceMi, durationMin: r.durationMin, avgHr: r.avgHr, garminActivityId: r.id, title: (manual.title ?? r.title)?.replace(/ \(ran [^)]*\)$/, "") },
      });
      continue;
    }
    // A planned run that day: link and complete it.
    const session = items.find(
      (i) => i.kind === "session" && i.area === "Run" && i.start === r.date && i.end === r.date && i.status !== "done" && i.status !== "skipped" && !usedItems.has(i.id) && !logs.some((l) => l.itemId === i.id)
    );
    if (session) {
      usedItems.add(session.id);
      plan.complete.push(session.id);
      plan.create.push({ ...r, itemId: session.id });
    } else plan.create.push(r);
  }
  return plan;
}

/** Garmin activities (not runs) that could belong to this workout: same day, a fitting type, not linked elsewhere. */
export function candidatesFor(w: Pick<Workout, "id" | "date" | "area">, activities: GarminActivity[]): GarminActivity[] {
  return activities
    .filter((a) => a.date === w.date && !isRunType(a.typeKey) && (!a.linkedTo || a.linkedTo === w.id) && a.linkedTo !== "ignored")
    .sort((a, b) => {
      const fit = (x: GarminActivity) => (areasFor(x.typeKey).includes(w.area) ? 0 : 1);
      return fit(a) - fit(b) || a.startTimeLocal.localeCompare(b.startTimeLocal);
    });
}

/** Unlinked non-run activities, newest first (for Log: "from Garmin, not attached yet"). */
export function unlinked(activities: GarminActivity[]): GarminActivity[] {
  return activities.filter((a) => !isRunType(a.typeKey) && !a.linkedTo).sort((a, b) => b.startTimeLocal.localeCompare(a.startTimeLocal));
}
