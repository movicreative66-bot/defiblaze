/** UTC date helpers. Every date in the data files is a `YYYY-MM-DD` UTC day. */

const DAY_MS = 86_400_000;

export function toDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function parseDay(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

export function addDays(day: string, n: number): string {
  return toDay(new Date(parseDay(day).getTime() + n * DAY_MS));
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / DAY_MS);
}

/** Last *complete* UTC day before `now` (yesterday in UTC). */
export function lastFullUtcDay(now: Date): string {
  return addDays(toDay(now), -1);
}

/** Inclusive list of days from `from` to `to`. */
export function dayRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function yearOf(day: string): number {
  return Number(day.slice(0, 4));
}

/** Monday (UTC) of the ISO week containing `day`. */
export function weekStart(day: string): string {
  const dow = parseDay(day).getUTCDay(); // 0 = Sunday
  return addDays(day, -((dow + 6) % 7));
}

export function monthKey(day: string): string {
  return day.slice(0, 7);
}
