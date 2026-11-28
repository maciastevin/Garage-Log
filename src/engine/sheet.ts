import type { LogEntry } from "../data/model";

export const SHEET_HEADER = [
  "Date",
  "Type",
  "What",
  "Sets / detail",
  "Distance (mi)",
  "Duration (min)",
  "Avg HR",
  "Weight (lb)",
  "Body fat %",
  "Outcome",
  "Note",
  "Source",
];

/** One spreadsheet row per log, oldest first. Values are plain strings/numbers. */
export function logsToRows(logs: LogEntry[]): (string | number)[][] {
  return [...logs]
    .sort((a, b) => (a.date + a.createdAt).localeCompare(b.date + b.createdAt))
    .map((l) => [
      l.date,
      l.kind,
      l.exerciseName ?? l.title ?? "",
      l.sessionKind === "test"
        ? `test: ${l.sets?.[0]?.reps ?? 0}`
        : (l.sets ?? []).map((s) => (s.weightKg ? `${s.reps}@${s.weightKg}kg` : String(s.reps))).join(", "),
      l.distanceMi ?? "",
      l.durationMin ?? "",
      l.avgHr ?? "",
      l.weightLb ?? "",
      l.bodyFatPct ?? "",
      l.outcome ?? "",
      l.note ?? "",
      l.source,
    ]);
}

export function toCsv(rows: (string | number)[][]): string {
  return rows
    .map((r) =>
      r
        .map((v) => {
          const s = String(v);
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(",")
    )
    .join("\n");
}
