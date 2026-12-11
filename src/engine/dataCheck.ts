import type { LogEntry, PlanItem } from "../data/model";
import { addDays } from "./dates";
import { likelyDuplicates } from "./fuel";
import type { Workout } from "./workout";

/**
 * D3: find records that are broken or suspicious, with a fix where one is safe.
 * Pure: the Settings card runs it and carries out the fix the user taps.
 */

export type Fix =
  | { type: "item-patch"; id: string; patch: Partial<PlanItem>; label: string }
  | { type: "log-patch"; id: string; patch: Partial<LogEntry>; label: string }
  | { type: "log-remove"; id: string; label: string }
  | { type: "workout-finish"; id: string; label: string }
  | { type: "ask"; text: string; label: string };

export interface Issue {
  key: string;
  what: string;
  fixes: Fix[];
}

const SHEET_ERROR = /#(ERROR!|REF!|VALUE!|NAME\?|N\/A|DIV\/0!|NUM!|NULL!)/;
const isDate = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const ask = (what: string): Fix => ({ type: "ask", text: `Data check: ${what} Please look at it and fix it.`, label: "Ask Claude to fix" });

export function dataCheck(items: PlanItem[], logs: LogEntry[], workouts: Workout[], today: string): Issue[] {
  const out: Issue[] = [];
  const itemIds = new Set(items.map((i) => i.id));

  for (const i of items) {
    const name = i.title || i.id;
    for (const f of ["title", "detail", "results"] as const) {
      if (typeof i[f] === "string" && SHEET_ERROR.test(i[f] as string)) {
        const what = `Plan "${name}" (${i.start}) has a spreadsheet error in its ${f}.`;
        out.push({ key: `err-${i.id}-${f}`, what, fixes: [ask(what)] });
      }
    }
    if (!isDate(i.start) || !isDate(i.end)) {
      const what = `Plan "${name}" has a date that isn't YYYY-MM-DD (${i.start} – ${i.end}).`;
      out.push({ key: `date-${i.id}`, what, fixes: [ask(what)] });
    } else if (i.end < i.start) {
      out.push({ key: `range-${i.id}`, what: `Plan "${name}" ends (${i.end}) before it starts (${i.start}).`, fixes: [{ type: "item-patch", id: i.id, patch: { end: i.start }, label: "End it the same day" }] });
    }
  }

  for (const l of logs) {
    const name = l.exerciseName ?? l.title ?? l.kind;
    if (!isDate(l.date)) {
      const what = `A ${l.kind} log (${name}) has no valid date.`;
      out.push({ key: `ldate-${l.id}`, what, fixes: [ask(what)] });
      continue;
    }
    if (l.kind === "strength") {
      const bad = (l.sets ?? []).find((s) => s.reps < 0 || s.reps > 100 || (s.weightKg ?? 0) < 0 || (s.weightKg ?? 0) > 400);
      if (bad) {
        const what = `${name} on ${l.date} has a set that looks like a typo (${bad.reps} reps${bad.weightKg != null ? ` at ${Math.round(bad.weightKg)} kg` : ""}).`;
        out.push({ key: `set-${l.id}`, what, fixes: [ask(what)] });
      }
    }
    if (l.kind === "meal" && ((l.kcal ?? 0) < 0 || (l.kcal ?? 0) > 4000 || (l.proteinG ?? 0) > 300)) {
      const what = `Meal "${name}" on ${l.date} looks off (${l.kcal} kcal, ${l.proteinG} g protein).`;
      out.push({ key: `meal-${l.id}`, what, fixes: [ask(what)] });
    }
    if (l.kind === "weigh-in" && ((l.weightLb != null && (l.weightLb < 80 || l.weightLb > 500)) || (l.bodyFatPct != null && (l.bodyFatPct <= 2 || l.bodyFatPct > 60)))) {
      const what = `Weigh-in on ${l.date} looks off (${l.weightLb ?? "–"} lb, ${l.bodyFatPct ?? "–"}% body fat).`;
      out.push({ key: `weigh-${l.id}`, what, fixes: [ask(what)] });
    }
    // Quality tests compare like with like only when their conditions were saved (engine/tests).
    if (l.kind === "benchmark" && l.benchmarkId?.startsWith("t-") && !l.test?.conditions?.length) {
      const what = `${name} on ${l.date} has no test conditions saved, so a retest can't be compared like with like.`;
      out.push({ key: `cond-${l.id}`, what, fixes: [ask(what)] });
    }
    if (l.kind === "screen" && l.screen && !l.screen.retest && Object.keys(l.screen.scores).length < 13) {
      const what = `The foundation screen on ${l.date} is missing ${13 - Object.keys(l.screen.scores).length} checks; those areas stay at Evaluate.`;
      out.push({ key: `screen-${l.id}`, what, fixes: [ask(what)] });
    }
    if (l.itemId && !itemIds.has(l.itemId)) {
      out.push({ key: `orphan-${l.id}`, what: `${name} on ${l.date} points to a plan session that no longer exists.`, fixes: [{ type: "log-patch", id: l.id, patch: { itemId: null as unknown as undefined }, label: "Unlink it" }] });
    }
  }

  for (const d of likelyDuplicates(logs)) {
    out.push({
      key: `dup-${d.meal.id}`,
      what: `"${d.meal.title}" on ${d.meal.date} matches ${d.matches.date} exactly (same time and calories).`,
      fixes: [
        { type: "log-remove", id: d.meal.id, label: `Delete the ${d.meal.date} copy` },
        { type: "log-patch", id: d.meal.id, patch: { dupOk: true }, label: "Both are right" },
      ],
    });
  }

  for (const w of workouts) {
    if (w.status === "active" && w.date < addDays(today, -1)) {
      out.push({ key: `wk-${w.id}`, what: `The ${w.title} workout from ${w.date} was never finished.`, fixes: [{ type: "workout-finish", id: w.id, label: "Close it (logs nothing more)" }] });
    }
  }
  return out;
}

/** H6: the at-a-glance rows under What's new (Settings → About). */
export interface HealthRow { label: string; value: string; ok: boolean }

export function healthRows(o: {
  items: PlanItem[];
  logs: LogEntry[];
  workouts: Workout[];
  today: string;
  screened: boolean;
  missingChecks: number;
  garminAt?: string | null;
  backupAt?: string | null;
}): HealthRow[] {
  const issues = dataCheck(o.items, o.logs, o.workouts, o.today).length;
  const noConds = o.logs.filter((l) => l.kind === "benchmark" && l.benchmarkId?.startsWith("t-") && !l.test?.conditions?.length);
  const day = (iso: string) => iso.slice(0, 10);
  const backupOld = !o.backupAt || day(o.backupAt) < addDays(o.today, -8);
  return [
    { label: "Data check", value: issues ? `${issues} to look at` : "OK", ok: !issues },
    { label: "Screen results for every area", value: !o.screened ? "No screen yet" : o.missingChecks ? `${o.missingChecks} checks missing` : "OK", ok: o.screened && !o.missingChecks },
    { label: "Test conditions saved", value: noConds.length ? `${noConds.length} missing · ${noConds.map((l) => l.date).sort().pop()}` : "OK", ok: !noConds.length },
    { label: "Garmin", value: o.garminAt ? `Synced ${day(o.garminAt)}` : "Not synced yet", ok: !!o.garminAt },
    { label: "Backup", value: o.backupAt ? `Last ${day(o.backupAt)}` : "No backup yet", ok: !backupOld },
  ];
}
