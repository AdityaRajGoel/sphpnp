/**
 * Exchange trading holidays and the F&O expiry calendar derived from them.
 *
 * The 2026 holidays are the exchanges' published 2026 list. The 2027
 * holidays were not yet published by NSE, BSE or MCX as of 12 December 2026
 * (NSE's holiday master showed no 2027 dates); they follow the Government of
 * India's 2027 gazetted list (DoPT O.M. 12/2/2023-JCA, 16 July 2026) and the
 * festivals the exchanges observed in 2026, with Holi on the Maharashtra
 * Dhulivandan date as in 2026. Confirm them against the exchanges' 2027
 * circulars, usually issued between 5 and 20 December, and replace any date
 * that differs. Still uncertain until those circulars land: Muharram
 * (15 vs 16 Jun 2027), Ram Navami (15 vs 16 Apr), Mahavir Jayanti
 * (19 vs 20 Apr), and whether Buddha Purnima on Thu 20 May 2027 is observed
 * (the exchanges did not list it in 2026, so it is not listed here).
 * Expiry rules follow SEBI's 2025 change (effective 1 September 2025): NSE
 * index and stock derivatives expire on Tuesday - weekly only on Nifty 50,
 * monthly on the last Tuesday - and BSE's on Thursday - weekly only on
 * Sensex, monthly on the last Thursday. An expiry that lands on a holiday
 * moves to the previous trading day.
 */

export type Exchange = "NSE" | "BSE" | "MCX";
export type Holiday = { date: string; name: string; exchanges: Exchange[] };

export const HOLIDAY_YEAR = 2027;

export const HOLIDAYS: Holiday[] = [
  { date: "2026-01-26", name: "Republic Day", exchanges: ["NSE", "BSE", "MCX"] },
  { date: "2026-03-03", name: "Holi", exchanges: ["NSE", "BSE", "MCX"] },
  { date: "2026-03-26", name: "Shri Ram Navami", exchanges: ["NSE", "BSE"] },
  { date: "2026-03-31", name: "Shri Mahavir Jayanti", exchanges: ["NSE", "BSE"] },
  { date: "2026-04-03", name: "Good Friday", exchanges: ["NSE", "BSE", "MCX"] },
  { date: "2026-04-14", name: "Dr. Ambedkar Jayanti", exchanges: ["NSE", "BSE"] },
  { date: "2026-05-01", name: "Maharashtra Day", exchanges: ["NSE", "BSE"] },
  { date: "2026-05-28", name: "Bakri Id", exchanges: ["NSE", "BSE"] },
  { date: "2026-06-26", name: "Muharram", exchanges: ["NSE", "BSE"] },
  { date: "2026-09-14", name: "Ganesh Chaturthi", exchanges: ["NSE", "BSE"] },
  { date: "2026-10-02", name: "Mahatma Gandhi Jayanti", exchanges: ["NSE", "BSE", "MCX"] },
  { date: "2026-10-20", name: "Dussehra", exchanges: ["NSE", "BSE", "MCX"] },
  { date: "2026-11-10", name: "Diwali Balipratipada", exchanges: ["NSE", "BSE"] },
  { date: "2026-11-24", name: "Guru Nanak Jayanti", exchanges: ["NSE", "BSE"] },
  { date: "2026-12-25", name: "Christmas", exchanges: ["NSE", "BSE", "MCX"] },
  { date: "2027-01-26", name: "Republic Day", exchanges: ["NSE", "BSE", "MCX"] },
  { date: "2027-03-10", name: "Id-ul-Fitr", exchanges: ["NSE", "BSE"] },
  { date: "2027-03-22", name: "Holi", exchanges: ["NSE", "BSE", "MCX"] },
  { date: "2027-03-26", name: "Good Friday", exchanges: ["NSE", "BSE", "MCX"] },
  { date: "2027-04-14", name: "Dr. Ambedkar Jayanti", exchanges: ["NSE", "BSE"] },
  { date: "2027-04-15", name: "Shri Ram Navami", exchanges: ["NSE", "BSE"] },
  { date: "2027-04-19", name: "Shri Mahavir Jayanti", exchanges: ["NSE", "BSE"] },
  { date: "2027-05-17", name: "Bakri Id", exchanges: ["NSE", "BSE"] },
  { date: "2027-06-16", name: "Muharram", exchanges: ["NSE", "BSE"] },
  { date: "2027-10-29", name: "Diwali Laxmi Pujan", exchanges: ["NSE", "BSE"] },
];

const DAY = 86_400_000;
/** ISO date (YYYY-MM-DD) as a UTC midnight timestamp; all arithmetic here is on whole days. */
const ts = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const weekday = (t: number) => new Date(t).getUTCDay();

export function isTradingDay(date: string, exchange: Exchange = "NSE", holidays: Holiday[] = HOLIDAYS): boolean {
  const d = weekday(ts(date));
  if (d === 0 || d === 6) return false;
  return !holidays.some((h) => h.date === date && h.exchanges.includes(exchange));
}

/** The date itself if it trades, otherwise the nearest earlier trading day. */
export function previousTradingDay(date: string, exchange: Exchange = "NSE", holidays: Holiday[] = HOLIDAYS): string {
  let t = ts(date);
  while (!isTradingDay(iso(t), exchange, holidays)) t -= DAY;
  return iso(t);
}

/** Trading sessions strictly after `from` up to and including `to`. */
export function tradingDaysBetween(from: string, to: string, exchange: Exchange = "NSE", holidays: Holiday[] = HOLIDAYS): number {
  let count = 0;
  for (let t = ts(from) + DAY; t <= ts(to); t += DAY) if (isTradingDay(iso(t), exchange, holidays)) count++;
  return count;
}

/**
 * Trading sessions strictly after `today` until the end of today's own
 * calendar year. Deliberately uses the year of `today` (the caller's IST
 * date), not HOLIDAY_YEAR: counting to next year's 31 Dec in December would
 * report a whole extra year of sessions.
 */
export function sessionsLeftInYear(today: string, exchange: Exchange = "NSE", holidays: Holiday[] = HOLIDAYS): number {
  return tradingDaysBetween(today, `${today.slice(0, 4)}-12-31`, exchange, holidays);
}

/**
 * The holidays inside the year of `today` (the caller's IST date), the same
 * year-scoping as sessionsLeftInYear: a stat that counts "left this year"
 * must not mix in holidays from other years (HOLIDAY_YEAR's list covers
 * more than one year).
 */
export function holidaysInYear(today: string, holidays: Holiday[] = HOLIDAYS): Holiday[] {
  return holidays.filter((h) => h.date.startsWith(`${today.slice(0, 4)}-`));
}

export type Expiry = {
  date: string;
  /** The weekday the rule names, before any holiday shift. */
  scheduled: string;
  exchange: "NSE" | "BSE";
  kind: "weekly" | "monthly";
  contracts: string;
  shifted: boolean;
};

const lastWeekdayOfMonth = (year: number, month: number, day: number): number => {
  let t = Date.UTC(year, month + 1, 0);
  while (weekday(t) !== day) t -= DAY;
  return t;
};

/**
 * Every NSE and BSE expiry from `from` for `days` days. A weekly expiry that
 * falls on the monthly date is reported once, as the monthly.
 */
export function expiryCalendar(from: string, days = 60, holidays: Holiday[] = HOLIDAYS): Expiry[] {
  const out: Expiry[] = [];
  const start = ts(from);
  const end = start + days * DAY;
  const rules = [
    { exchange: "NSE" as const, day: 2, weekly: "Nifty 50", monthly: "Nifty 50, Bank Nifty, Fin Nifty, Midcap Nifty and stock F&O" },
    { exchange: "BSE" as const, day: 4, weekly: "Sensex", monthly: "Sensex, Bankex and stock F&O" },
  ];
  for (const rule of rules) {
    for (let t = start - 7 * DAY; t <= end + 7 * DAY; t += DAY) {
      if (weekday(t) !== rule.day) continue;
      const d = new Date(t);
      const monthly = lastWeekdayOfMonth(d.getUTCFullYear(), d.getUTCMonth(), rule.day) === t;
      const actual = previousTradingDay(iso(t), rule.exchange, holidays);
      if (ts(actual) < start || ts(actual) > end) continue;
      out.push({
        date: actual,
        scheduled: iso(t),
        exchange: rule.exchange,
        kind: monthly ? "monthly" : "weekly",
        contracts: monthly ? rule.monthly : rule.weekly,
        shifted: actual !== iso(t),
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.exchange.localeCompare(b.exchange));
}

/** NSE session timings, IST. */
export const SESSIONS = [
  { name: "Pre-open", start: "09:00", end: "09:15", note: "Order entry 09:00-09:08, matching after" },
  { name: "Normal market", start: "09:15", end: "15:30", note: "Continuous trading, equity and F&O" },
  { name: "Closing session", start: "15:40", end: "16:00", note: "Trades at the closing price" },
  { name: "MCX commodities", start: "09:00", end: "23:30", note: "Evening session runs to 23:55 for some contracts during US daylight saving" },
];

export type MarketStatusNow = {
  isOpen: boolean;
  lastTradingDate: string;
  statusText: "Market Open" | "Pre-Market" | "After Hours" | "Market Holiday" | "Market Closed";
  holiday: string | null;
  nextMarketOpenISO: string | null;
  marketCloseISO: string | null;
};

const OPEN_MIN = 9 * 60 + 15;
const CLOSE_MIN = 15 * 60 + 30;
const IST_MS = 5.5 * 3_600_000;
const istInstant = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+05:30`).toISOString();

/**
 * NSE's cash session as of `now`: open 09:15-15:30 IST on a trading day. Reads
 * HOLIDAYS, so it is only as good as that list - ponytail: add each year's
 * list before its 1 January.
 */
export function nseMarketStatus(now: Date = new Date(), holidays: Holiday[] = HOLIDAYS): MarketStatusNow {
  const ist = new Date(now.getTime() + IST_MS);
  const today = iso(ist.getTime());
  const minute = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const trading = isTradingDay(today, "NSE", holidays);
  const isOpen = trading && minute >= OPEN_MIN && minute <= CLOSE_MIN;
  const holiday = holidays.find((h) => h.date === today && h.exchanges.includes("NSE"))?.name ?? null;

  let next = trading && minute < OPEN_MIN ? today : iso(ts(today) + DAY);
  while (!isTradingDay(next, "NSE", holidays)) next = iso(ts(next) + DAY);

  return {
    isOpen,
    lastTradingDate: trading && minute >= OPEN_MIN ? today : previousTradingDay(iso(ts(today) - DAY), "NSE", holidays),
    statusText: isOpen ? "Market Open" : holiday ? "Market Holiday" : !trading ? "Market Closed" : minute < OPEN_MIN ? "Pre-Market" : "After Hours",
    holiday,
    nextMarketOpenISO: isOpen ? null : istInstant(next, "09:15"),
    marketCloseISO: isOpen ? istInstant(today, "15:30") : null,
  };
}
