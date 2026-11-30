import { KG_PER_LB, type LogEntry } from "../data/model";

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
  "Water %",
  "Muscle (lb)",
  "Calories",
  "Protein (g)",
  "Scale",
];

/** A lift weight (stored in kg) in the user's unit, with the unit attached: "135lb" or "61.5kg". */
export function sheetLift(kg: number, unit: "lb" | "kg"): string {
  return unit === "lb" ? `${Math.round(kg / KG_PER_LB)}lb` : `${Math.round(kg * 2) / 2}kg`;
}

/** One spreadsheet row per log, oldest first. Values are plain strings/numbers. Lift weights use `liftUnit`. */
export function logsToRows(logs: LogEntry[], liftUnit: "lb" | "kg" = "kg"): (string | number)[][] {
  return [...logs]
    .sort((a, b) => (a.date + a.createdAt).localeCompare(b.date + b.createdAt))
    .map((l) => [
      l.date,
      l.kind,
      l.exerciseName ?? l.title ?? "",
      l.sessionKind === "test"
        ? `test: ${l.sets?.[0]?.reps ?? 0}`
        : (l.sets ?? []).map((s) => (s.weightKg ? `${s.reps}@${sheetLift(s.weightKg, liftUnit)}` : String(s.reps))).join(", "),
      l.distanceMi ?? "",
      l.durationMin ?? "",
      l.avgHr ?? "",
      l.weightLb ?? "",
      l.bodyFatPct ?? "",
      l.outcome ?? "",
      l.note ?? "",
      l.source,
      l.waterPct ?? "",
      l.muscleMassLb ?? "",
      l.kcal ?? "",
      l.proteinG ?? "",
      l.scale ?? "",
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
