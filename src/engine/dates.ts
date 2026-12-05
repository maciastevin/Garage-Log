/** Date helpers on YYYY-MM-DD strings, timezone-safe (UTC day math). */

export function toDays(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function fromDays(days: number): string {
  return new Date(days * 86_400_000).toISOString().slice(0, 10);
}

export function addDays(iso: string, n: number): string {
  return fromDays(toDays(iso) + n);
}

export function daysBetween(a: string, b: string): number {
  return toDays(b) - toDays(a);
}

/** Monday of the week containing iso. */
export function weekStart(iso: string): string {
  const days = toDays(iso);
  const dow = (new Date(days * 86_400_000).getUTCDay() + 6) % 7; // Mon=0
  return fromDays(days - dow);
}

export function localToday(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatDay(iso: string, withDow = true): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dow = DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${withDow ? dow + " " : ""}${MON[m - 1]} ${d}`;
}

export function inRange(iso: string, start: string, end: string): boolean {
  return iso >= start && iso <= end;
}

/** "week 2 of 4" for a phase made of whole weeks, otherwise "day 10 of 30". */
export function phaseProgress(start: string, end: string, date: string): string {
  const total = daysBetween(start, end) + 1;
  const day = daysBetween(start, date) + 1;
  return total % 7 === 0 ? `week ${Math.ceil(day / 7)} of ${total / 7}` : `day ${day} of ${total}`;
}

/**
 * Where a day sits against today, for logging: workouts start only today; a past day logs only after a confirm
 * (it changes the next weights); a future day can't log, only move its session to today.
 */
export function dayRole(date: string, today: string): "today" | "past" | "future" {
  return date === today ? "today" : date < today ? "past" : "future";
}

/** The local calendar day of an ISO timestamp (a 9 pm Central save is that day, not tomorrow in UTC). */
export function localDayOf(iso: string): string {
  return localToday(new Date(iso));
}
