/**
 * Before and after: compares two moments of posture checks (app feature, not from the program).
 *
 * A "moment" is a date: for each view (front, side, back, feet) it takes the latest check on or before that date,
 * so a front check on Monday and a side check on Wednesday read as one picture of you by Wednesday.
 * Every measured value is a distance from the textbook line (0 = aligned), so smaller is better.
 * Rules: docs/barseagle-rules.md, "Before and after".
 */
import type { LogEntry } from "../data/model";
import { planeSource } from "./anatomy";

export type CheckView = "front" | "side" | "back" | "feet";
type Posture = NonNullable<LogEntry["posture"]>;
type Finding = Posture["findings"][number];

export interface Moment {
  /** Date of the moment (YYYY-MM-DD). */
  date: string;
  /** The check used for each view, with the date it was actually taken. */
  views: Partial<Record<CheckView, { date: string; posture: Posture }>>;
}

/** Days with at least one posture check, newest first. */
export function checkDays(logs: LogEntry[]): string[] {
  return [...new Set(logs.filter((l) => l.kind === "posture" && l.posture).map((l) => l.date))].sort().reverse();
}

/** The latest check of each view on or before `date`. */
export function momentAt(logs: LogEntry[], date: string): Moment {
  const views: Moment["views"] = {};
  const sorted = logs
    .filter((l) => l.kind === "posture" && l.posture && l.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  for (const l of sorted) {
    const v = l.posture!.view as CheckView;
    if (!views[v]) views[v] = { date: l.date, posture: l.posture! };
  }
  return { date, views };
}

/** Saved 3D joints per standing view in a moment (feet has none). */
export function momentWorlds(m: Moment): { front?: number[]; back?: number[]; side?: number[] } {
  const out: { front?: number[]; back?: number[]; side?: number[] } = {};
  for (const v of ["front", "back", "side"] as const) {
    const p = m.views[v] && planeSource(m.views[v]!.posture);
    if (p) out[v] = p;
  }
  return out;
}

/** Every flagged finding in a moment (for colouring the 3D figure). */
export function momentFindings(m: Moment): Finding[] {
  return Object.values(m.views).flatMap((v) => v!.posture.findings.filter((f) => f.severity !== "ok"));
}

const RANK = { ok: 0, mild: 1, notable: 2 } as const;
const ARCH_RANK: Record<string, number> = { flat: 3, low: 2, normal: 0, high: 2, "heel leans in": 1, "heel leans out": 1, "heel straight": 0 };

/**
 * Size of a measured value: the first number in it ("3.4°" → 3.4, "22° out" → 22). Feet-check ratings have no
 * number, so they score by how far from a normal arch and straight heel ("flat arch, heel leans in" → 4).
 */
export function magnitude(value: string): number | null {
  const m = value.match(/-?\d+(\.\d+)?/);
  if (m) return Math.abs(parseFloat(m[0]));
  const parts = value.split(",").map((s) => s.trim().replace(/ arch$/, ""));
  const known = parts.filter((p) => p in ARCH_RANK);
  return known.length ? known.reduce((s, p) => s + ARCH_RANK[p], 0) : null;
}

/** flipped: same size, other side of the line (turned out → in). unmeasured: only one of the two dates has this view. */
export type Change = "better" | "worse" | "same" | "new" | "gone" | "flipped" | "unmeasured";
export interface CompareRow {
  view: CheckView;
  key: string;
  label: string;
  before?: { value: string; severity: Finding["severity"] };
  after?: { value: string; severity: Finding["severity"] };
  change: Change;
  /** after − before in the value's own unit, when both are numbers with the same unit. */
  delta?: number;
  unit?: string;
}

/** Two values this close count as the same: below what a phone photo can tell apart. */
export const SAME_WITHIN = { "°": 1, "%": 1, cm: 0.5 } as const;

const unitOf = (v: string) => (v.includes("°") ? "°" : v.includes("%") ? "%" : v.includes("cm") ? "cm" : "");

/**
 * Row by row: each finding measured in both moments, matched by view, key family and label. A severity
 * that moves (OK → mild) decides the change; otherwise the size of the value does, past the noise floor.
 * A finding seen only after (a foot that now turns in, where it turned out before) is matched by label.
 */
export function compareMoments(before: Moment, after: Moment): CompareRow[] {
  const rows: CompareRow[] = [];
  for (const view of ["front", "side", "back", "feet"] as CheckView[]) {
    const b = before.views[view], a = after.views[view];
    if (!a && !b) continue;
    // The same check twice (no newer one of this view) tells nothing.
    if (a && b && a.date === b.date) continue;
    const bf = b?.posture.findings ?? [], af = a?.posture.findings ?? [];
    const labels = [...new Set([...bf, ...af].map((f) => f.label))];
    for (const label of labels) {
      const x = bf.find((f) => f.label === label), y = af.find((f) => f.label === label);
      const row: CompareRow = { view, key: (y ?? x)!.key, label, before: x && { value: x.value, severity: x.severity }, after: y && { value: y.value, severity: y.severity }, change: "same" };
      if (!x || !y) {
        if (!a || !b) row.change = "unmeasured"; // only one moment has this view
        else row.change = !x ? (y!.severity === "ok" ? "same" : "new") : x.severity === "ok" ? "same" : "gone";
      } else {
        const mb = magnitude(x.value), ma = magnitude(y.value);
        const u = unitOf(x.value), sameUnit = u === unitOf(y.value) && x.key === y.key;
        if (mb != null && ma != null && sameUnit && u) { row.unit = u; row.delta = Math.round((ma - mb) * 10) / 10; }
        if (RANK[x.severity] !== RANK[y.severity]) {
          row.change = RANK[y.severity] < RANK[x.severity] ? "better" : "worse";
        } else if (mb != null && ma != null && sameUnit) {
          const floor = u ? SAME_WITHIN[u as keyof typeof SAME_WITHIN] : 0.5;
          // Values are distances from the line (smaller = better), except the neck angle, where bigger is better.
          const better = x.key === "cva" ? ma > mb : ma < mb;
          row.change = Math.abs(ma - mb) < floor ? "same" : better ? "better" : "worse";
        }
        // Switched sides of the line (turned out → in, left → right): a real change even at the same size.
        if (row.change === "same" && RANK[y.severity] > 0) {
          const db = sideOf(x.value), da = sideOf(y.value);
          if (db && da && db !== da) row.change = "flipped";
        }
      }
      rows.push(row);
    }
  }
  const order: Record<Change, number> = { better: 0, worse: 1, flipped: 2, new: 3, gone: 4, same: 5, unmeasured: 6 };
  return rows.sort((p, q) => order[p.change] - order[q.change]);
}

/** "3 better, 1 worse, 4 about the same". */
export function compareSummary(rows: CompareRow[]): string {
  const n = (c: Change[]) => rows.filter((r) => c.includes(r.change)).length;
  const better = n(["better", "gone"]), worse = n(["worse", "new"]), flipped = n(["flipped"]), same = n(["same"]);
  const parts = [better && `${better} better`, worse && `${worse} worse`, flipped && `${flipped} switched side`, same && `${same} about the same`].filter(Boolean);
  return parts.length ? parts.join(", ") : "Nothing measured in both";
}

/** Plain-text summary to share or send (a note, a message to a coach). */
export function compareText(before: Moment, after: Moment, rows: CompareRow[], day: (d: string) => string): string {
  const lines = [`Posture: ${day(before.date)} → ${day(after.date)}`, compareSummary(rows), ""];
  for (const r of rows) {
    if (r.change === "unmeasured" || (r.change === "same" && (r.after?.severity ?? "ok") === "ok")) continue;
    const word = { better: "better", worse: "worse", new: "new", gone: "fixed", same: "same", flipped: "switched side", unmeasured: "" }[r.change];
    lines.push(`- ${r.label} (${r.view}): ${r.before?.value ?? "OK"} → ${r.after?.value ?? (r.change === "gone" ? "OK" : "–")}, ${word}`);
  }
  const missing = unmeasured(before, after, day);
  if (missing.length) lines.push("", ...missing.map((m) => `Not measured on ${m.date}: ${m.views.join(", ")}`));
  return lines.join("\n").trim();
}

/** Which side of the line a value is on ("4° out" → "out"), or null when it doesn't say. */
export function sideOf(value: string): string | null {
  const m = value.toLowerCase().match(/\b(in|out|left|right|forward|back)\b/);
  return m ? m[1] : null;
}

/** Views checked on one date but not the other: they can't be compared, so they're listed apart. */
export function unmeasured(before: Moment, after: Moment, day: (d: string) => string = (d) => d): { date: string; views: CheckView[] }[] {
  const all: CheckView[] = ["front", "side", "back", "feet"];
  const out: { date: string; views: CheckView[] }[] = [];
  const noB = all.filter((v) => after.views[v] && !before.views[v]);
  const noA = all.filter((v) => before.views[v] && !after.views[v]);
  if (noB.length) out.push({ date: day(before.date), views: noB });
  if (noA.length) out.push({ date: day(after.date), views: noA });
  return out;
}

/** Straight-line blend of two point sets (0 = a, 1 = b). */
export function lerpPoints<T extends number[]>(a: T[], b: T[], t: number): T[] {
  return a.map((p, i) => p.map((v, k) => v + (b[i][k] - v) * t) as T);
}
