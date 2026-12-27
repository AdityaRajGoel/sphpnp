import type { TradingHours } from "../../supabase/functions/_shared/market-catalog";

/** An exchange's regular hours in its own time, in India and wherever the reader is. */

export const INDIA_ZONE = "Asia/Kolkata";
const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
/** Trading should show within an hour of the open, even on a delayed feed. */
const HOLIDAY_GRACE_MS = 60 * MINUTE_MS;

type Wall = { year: number; month: number; day: number; weekday: number; minutes: number };

/** The wall clock in a time zone at an instant. */
export function wallClock(at: number, timeZone: string): Wall {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(at).map((p) => [p.type, Number(p.value)]),
  );
  const weekday = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
  return { year: parts.year, month: parts.month, day: parts.day, weekday, minutes: parts.hour * 60 + parts.minute };
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** The instant a wall-clock time falls in a zone. Exchanges open and close clear of the clock changes. */
export function instantOf(day: Pick<Wall, "year" | "month" | "day">, minutes: number, timeZone: string): number {
  const asUtc = Date.UTC(day.year, day.month - 1, day.day) + minutes * MINUTE_MS;
  const seen = wallClock(asUtc, timeZone);
  const offset = Date.UTC(seen.year, seen.month - 1, seen.day) + seen.minutes * MINUTE_MS - asUtc;
  return asUtc - offset;
}

const clock = (at: number, timeZone: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone, hour: "numeric", minute: "2-digit", hour12: true }).format(at).replace(/\s/g, " ").toLowerCase();

type Session = { open: number; close: number };
const FRIDAY = 5;

/** New York is an hour further from UTC in winter: the difference tells which side of its clock change a date is. */
const newYorkSummer = (at: number): boolean => {
  const ny = wallClock(at, "America/New_York");
  return Math.round((at - (Date.UTC(ny.year, ny.month - 1, ny.day) + ny.minutes * MINUTE_MS)) / 3_600_000) === 4;
};

/** The timetable that applies on the local day around an instant. */
function timetable(hours: TradingHours, at: number, weekday: number): [string, string][] {
  if (hours.friday && weekday === FRIDAY) return hours.friday;
  if (hours.usSummer && newYorkSummer(at)) return hours.usSummer;
  return hours.sessions;
}

/** The sessions of the local calendar day that is `ahead` days after `now`'s; empty on a non-trading weekday. */
function sessionsOn(hours: TradingHours, now: number, ahead: number): Session[] {
  const today = wallClock(now, hours.timeZone);
  const date = new Date(Date.UTC(today.year, today.month - 1, today.day) + ahead * DAY_MS);
  if (!hours.days.includes(date.getUTCDay())) return [];
  const day = { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
  // Noon UTC falls inside the trading day of every exchange west of Tokyo and safely after any clock change.
  return timetable(hours, date.getTime() + DAY_MS / 2, date.getUTCDay()).map(([open, close]) => ({ open: instantOf(day, toMinutes(open), hours.timeZone), close: instantOf(day, toMinutes(close), hours.timeZone) }));
}

export type MarketStatus = {
  state: "open" | "break" | "closed" | "holiday";
  /** When the state next changes by the regular timetable. */
  changesAt: number;
};

/**
 * Open or shut by the regular timetable. There is no holiday list for sixteen
 * exchanges, so a market that should have been trading for an hour but whose
 * last quote is from before today's open is reported as a likely holiday.
 */
export function marketStatus(hours: TradingHours, now: number, quotedAt: string | null = null): MarketStatus {
  const today = sessionsOn(hours, now, 0);
  const nextOpen = () => {
    for (let ahead = 0; ahead <= 7; ahead++) {
      const next = sessionsOn(hours, now, ahead).find((s) => s.open > now);
      if (next) return next.open;
    }
    return now + DAY_MS;
  };
  const current = today.find((s) => now >= s.open && now < s.close);
  const noTrades = today.length > 0 && now - today[0].open > HOLIDAY_GRACE_MS && quotedAt !== null && Date.parse(quotedAt) < today[0].open;
  if (current) return noTrades ? { state: "holiday", changesAt: current.close } : { state: "open", changesAt: current.close };
  const later = today.find((s) => s.open > now);
  if (later && today[0].close <= now && !noTrades) return { state: "break", changesAt: later.open };
  return { state: "closed", changesAt: nextOpen() };
}

/** "9:30 am to 4:00 pm", the first open to the last close of an ordinary day, in a given zone. */
function span(hours: TradingHours, on: number, timeZone: string): string {
  const day = wallClock(on, hours.timeZone);
  const sessions = timetable(hours, on, FRIDAY - 1);
  const open = instantOf(day, toMinutes(sessions[0][0]), hours.timeZone);
  const close = instantOf(day, toMinutes(sessions[sessions.length - 1][1]), hours.timeZone);
  return `${clock(open, timeZone)} to ${clock(close, timeZone)}`;
}

/** The midday stop in exchange time ("12:00 pm to 1:00 pm"), or null when it trades straight through. */
export function middayBreak(hours: TradingHours): string | null {
  if (hours.sessions.length < 2) return null;
  const at = (hhmm: string) => clock(Date.UTC(2026, 0, 15) + toMinutes(hhmm) * MINUTE_MS, "UTC");
  return `${at(hours.sessions[0][1])} to ${at(hours.sessions[1][0])}`;
}

export const localHours = (hours: TradingHours, now: number): string => span(hours, now, hours.timeZone);
export const hoursIn = (hours: TradingHours, now: number, timeZone: string): string => span(hours, now, timeZone);

/** Indian times in January and July: two values only where the exchange's country changes its clocks. */
export function indiaHoursBySeason(hours: TradingHours, year: number): { january: string; july: string } {
  return {
    january: span(hours, Date.UTC(year, 0, 15, 12), INDIA_ZONE),
    july: span(hours, Date.UTC(year, 6, 15, 12), INDIA_ZONE),
  };
}

/** "Mon 7:45 pm", or just the time when it is later the same day. */
export function momentLabel(at: number, now: number, timeZone: string): string {
  const time = clock(at, timeZone);
  if (wallClock(at, timeZone).day === wallClock(now, timeZone).day && at - now < DAY_MS) return time;
  return `${new Intl.DateTimeFormat("en-IN", { timeZone, weekday: "short" }).format(at)} ${time}`;
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const tradingDays = (hours: TradingHours): string => `${DAY_NAMES[hours.days[0]]} to ${DAY_NAMES[hours.days[hours.days.length - 1]]}`;
