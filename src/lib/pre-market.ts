import { HOLIDAYS, isTradingDay, type Holiday } from "@/lib/market-holidays";

/** What the home card shows: the morning read, a compact session strip, or the days ahead. */
export type CardMode = "before-bell" | "session" | "week-ahead";

const DAY = 86_400_000;
const IST_MS = 5.5 * 3_600_000;
const OPEN_MIN = 9 * 60 + 15;
const CLOSE_MIN = 15 * 60 + 30;
/** Trading days listed in the week-ahead view. */
export const WEEK_AHEAD_DAYS = 5;

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** The IST calendar date and minute of day for an instant. */
export function istParts(now: Date): { date: string; minute: number } {
  const ist = new Date(now.getTime() + IST_MS);
  return { date: iso(ist.getTime()), minute: ist.getUTCHours() * 60 + ist.getUTCMinutes() };
}

/** Before 09:15 on a trading day, the session itself until 15:30, otherwise (after close, weekends, holidays) the week ahead. */
export function cardMode(now: Date, holidays: Holiday[] = HOLIDAYS): CardMode {
  const { date, minute } = istParts(now);
  if (!isTradingDay(date, "NSE", holidays)) return "week-ahead";
  if (minute < OPEN_MIN) return "before-bell";
  return minute <= CLOSE_MIN ? "session" : "week-ahead";
}

/** The next `count` NSE trading days strictly after `date`. */
export function weekAheadDays(date: string, count = WEEK_AHEAD_DAYS, holidays: Holiday[] = HOLIDAYS): string[] {
  const out: string[] = [];
  for (let t = Date.parse(`${date}T00:00:00Z`) + DAY; out.length < count; t += DAY) {
    if (isTradingDay(iso(t), "NSE", holidays)) out.push(iso(t));
  }
  return out;
}

/** Events per listed day, in the order of `days`; days with none count 0. */
export function countByDay(events: { event_date: string }[], days: string[]): { date: string; count: number }[] {
  return days.map((date) => ({ date, count: events.filter((e) => e.event_date === date).length }));
}

/** Exchange holidays on weekdays between the first and last listed day. */
export function holidaysAmong(days: string[], holidays: Holiday[] = HOLIDAYS): Holiday[] {
  if (days.length === 0) return [];
  const [first, last] = [days[0], days[days.length - 1]];
  return holidays.filter((h) => h.date >= first && h.date <= last && h.exchanges.includes("NSE") && ![0, 6].includes(new Date(`${h.date}T00:00:00Z`).getUTCDay()));
}
