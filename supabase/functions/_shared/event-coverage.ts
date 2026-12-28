/**
 * How far back the announcements collected from NSE go. They are read newest first and the history is
 * filled in a few weeks a night, so until a year is in, a yearly count says from when it counts.
 */
const DAY_MS = 86_400_000;
/** A year for the counts, and a month to spare. */
const HISTORY_DAYS = 400;
/** Some 500 filings: what NSE's archive gives in one night without complaint. */
const STEP_DAYS = 21;

const ms = (day: string): number => Date.parse(`${day}T00:00:00Z`);
const minus = (day: string, days: number): string => new Date(ms(day) - days * DAY_MS).toISOString().slice(0, 10);
const words = (day: string): string => new Date(ms(day)).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** "in 12 months", or "since 25 Dec 2026" while the collection is younger than a year. Days as yyyy-mm-dd. */
export const countedOver = (since: string | null, today: string): string => (since === null || since <= minus(today, 365) ? "in 12 months" : `since ${words(since)}`);

/** The next stretch of history to list, ending on the oldest day held, or null once there is enough. */
export function olderWindow(oldest: string, today: string): { from: string; to: string } | null {
  return oldest <= minus(today, HISTORY_DAYS) ? null : { from: minus(oldest, STEP_DAYS), to: oldest };
}
