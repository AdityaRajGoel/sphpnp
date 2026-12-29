/**
 * Long-run figures for an instrument page under /global-markets: returns over
 * one month to ten years, calendar years, risk, and what ₹1 lakh became. Pure;
 * sync-world does the network and stores the result once a night.
 *
 * Two series go in: a year of daily closes and ten years of monthly ones. A
 * Yahoo monthly bar carries the date of the month's first day and the close of
 * its last, so months are keyed by "2026-12", never by the bar's date.
 */
import { priceReturns, yieldChanges, type MarketRow, type Sessions } from "./market-board.ts";
import type { ItemKind } from "./market-catalog.ts";
import { soundFrom } from "./sound-months.ts";
import { inOneUnit, SPIKE_TIMES, timesApart, type DailyPoint } from "./world-markets.ts";

/** One month to one year as total change; three years and longer as change a year, compounded. */
export type LongReturns = { m1: number | null; m3: number | null; m6: number | null; y1: number | null; y3: number | null; y5: number | null; y10: number | null };
export type LongStats = {
  as_of: string;
  last: number;
  currency: string | null;
  returns: LongReturns;
  /** The same in rupees; null for what has no price in money. */
  inr: LongReturns | null;
  /** Calendar years, oldest first: year, own currency, rupees. The last one is the year so far. */
  years: [year: number, own: number | null, inr: number | null][];
  risk: {
    /** Annualised, from a year of daily moves, in percent. */
    volatility: number | null;
    /** Deepest fall from a peak: daily closes over a year, month-end closes over ten. */
    worst_year: number | null;
    worst_decade: Drawdown | null;
    best_day: [date: string, pct: number] | null;
    worst_day: [date: string, pct: number] | null;
    /** Against the market's own index, and against the Nifty 50, over up to 60 months. */
    home: Link | null;
    nifty: Link | null;
  };
  /** What ₹1,00,000 became, month by month from `from`, before dividends. */
  growth: { from: string; inr: number[] } | null;
};
/** What sync-world stores: the long run, the latest row as a market page shows it, and the price in whole rupees. */
export type StoredStats = LongStats & { row: MarketRow | null; last_inr: number | null };
export type Drawdown = { pct: number; peak: string; low: string };
export type Link = { symbol: string; beta: number; correlation: number; months: number };

/** Month ("2026-12") to closing level. */
export type MonthCloses = ReadonlyMap<string, number>;

const DAY_MS = 86_400_000;
const NONE: LongReturns = { m1: null, m3: null, m6: null, y1: null, y3: null, y5: null, y10: null };
const LAKH = 100_000;
/** Too short a year of days says little about a normal year. */
const MIN_DAYS = 120;
const MIN_LINK_MONTHS = 36;
const LINK_MONTHS = 60;
const MIN_GROWTH_MONTHS = 36;
const SESSIONS_A_YEAR = 252;
const DAYS_A_YEAR = 365;

const round = (value: number | null, digits = 2): number | null => (value === null || !Number.isFinite(value) ? null : Number(value.toFixed(digits)));
const monthOf = (iso: string) => iso.slice(0, 7);
const monthNumber = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
const monthName = (n: number) => `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
/** The last day of a month as a timestamp: what a month's close is dated. */
const monthEnd = (month: string) => Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0);

/** Whether a month is absent between two others. Yahoo leaves out of a futures contract's history every month that begins on a Sunday. */
export function hasMissingMonth(monthly: DailyPoint[]): boolean {
  const numbers = monthly.map((p) => monthNumber(monthOf(p.date)));
  return numbers.some((n, i) => i > 0 && n - numbers[i - 1] > 1);
}

/** The same monthly bars with each absent month taken from its last daily close. Months it already had are kept as they were. */
export function fillMonths(monthly: DailyPoint[], daily: DailyPoint[]): DailyPoint[] {
  const months = new Map([...daily, ...monthly].map((p) => [monthOf(p.date), { ...p, date: `${monthOf(p.date)}-01` }]));
  return [...months.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Monthly bars as closes by month, with the current month taken from the newest daily close, and a month far from its own last day from that day. */
export function monthCloses(monthly: DailyPoint[], daily: DailyPoint[]): Map<string, number> {
  const months = new Map(inOneUnit(monthly).map((p) => [monthOf(p.date), p.close]));
  const days = inOneUnit(daily);
  for (const [month, close] of new Map(days.map((p) => [monthOf(p.date), p.close]))) {
    const bar = months.get(month);
    if (bar !== undefined && timesApart(bar, close) > SPIKE_TIMES) months.set(month, close);
  }
  const last = days.at(-1);
  if (last) months.set(monthOf(last.date), last.close);
  return new Map([...months].sort(([a], [b]) => a.localeCompare(b)));
}

/** A currency's monthly value in rupees: units per dollar against rupees per dollar. Null is the dollar itself. */
export function monthsInRupees(closes: MonthCloses, unitsPerDollar: MonthCloses | null, usdInr: MonthCloses): Map<string, number> {
  return new Map([...closes].flatMap(([month, close]): [string, number][] => {
    const units = unitsPerDollar ? unitsPerDollar.get(month) : 1;
    const rupees = usdInr.get(month);
    return units && rupees ? [[month, (close / units) * rupees]] : [];
  }));
}

/** Change a year, compounded, over `years` to the latest close. A history that starts one month late still counts. */
function annualisedMonths(closes: MonthCloses, years: number, asOf: string): number | null {
  const last = closes.get(monthOf(asOf));
  if (!last) return null;
  const anchor = monthNumber(monthOf(asOf)) - years * 12;
  const from = [anchor, anchor + 1].map(monthName).find((m) => closes.has(m));
  if (!from) return null;
  const span = (Date.parse(`${asOf}T00:00:00Z`) - monthEnd(from)) / (DAYS_A_YEAR + 0.25) / DAY_MS;
  return span > 0 ? ((last / closes.get(from)!) ** (1 / span) - 1) * 100 : null;
}

function sixMonths(daily: DailyPoint[], kind: ItemKind): number | null {
  const last = daily.at(-1);
  if (!last) return null;
  const cutoff = new Date(Date.parse(`${last.date}T00:00:00Z`) - 182 * DAY_MS).toISOString().slice(0, 10);
  const base = daily.filter((p) => p.date <= cutoff).at(-1);
  if (!base) return null;
  return kind === "yield" ? last.close - base.close : (last.close / base.close - 1) * 100;
}

/** Changes in a yield are points, over any period; a yield has no compound growth. */
const pointsSince = (closes: MonthCloses, years: number, asOf: string): number | null => {
  const last = closes.get(monthOf(asOf));
  const base = closes.get(monthName(monthNumber(monthOf(asOf)) - years * 12));
  return last !== undefined && base !== undefined ? last - base : null;
};

function longReturns(daily: DailyPoint[], months: MonthCloses, kind: ItemKind, sessions?: Sessions): LongReturns {
  const points = inOneUnit(daily);
  const asOf = points.at(-1)?.date;
  if (!asOf) return NONE;
  const short = kind === "yield" ? yieldChanges(points) : priceReturns(points, sessions);
  const over = (years: number) => (kind === "yield" ? pointsSince(months, years, asOf) : annualisedMonths(months, years, asOf));
  return {
    m1: round(short.month), m3: round(short.quarter), m6: round(sixMonths(points, kind)), y1: round(short.year),
    y3: round(over(3)), y5: round(over(5)), y10: round(over(10)),
  };
}

/** Change over each calendar year, December to December; the running year is to the latest close. */
export function calendarYears(closes: MonthCloses, kind: ItemKind): Map<number, number> {
  const latest = [...closes.keys()].at(-1);
  if (!latest) return new Map();
  const thisYear = Number(latest.slice(0, 4));
  return new Map([...closes.keys()].flatMap((month): [number, number][] => {
    const year = Number(month.slice(0, 4));
    if (month !== (year === thisYear ? latest : `${year}-12`)) return [];
    const base = closes.get(`${year - 1}-12`);
    const close = closes.get(month)!;
    return base ? [[year, kind === "yield" ? close - base : (close / base - 1) * 100]] : [];
  }));
}

/** The deepest fall from any earlier high, or null when it never fell. */
export function deepestFall(series: [at: string, close: number][]): Drawdown | null {
  let peak = series[0];
  let worst: Drawdown | null = null;
  for (const point of series) {
    if (point[1] > peak[1]) peak = point;
    const pct = (point[1] / peak[1] - 1) * 100;
    if (pct < (worst?.pct ?? 0)) worst = { pct, peak: peak[0], low: point[0] };
  }
  return worst && { ...worst, pct: round(worst.pct)! };
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** How two monthly series move together: beta and correlation over the months both have. */
export function linkBetween(own: MonthCloses, other: MonthCloses, symbol: string): Link | null {
  const shared = [...own.keys()].filter((m) => other.has(m)).slice(-(LINK_MONTHS + 1));
  // Only neighbouring months make a monthly return.
  const pairs = shared.slice(1).flatMap((month, i): [number, number][] => {
    const before = shared[i];
    return monthNumber(month) - monthNumber(before) === 1 ? [[own.get(month)! / own.get(before)! - 1, other.get(month)! / other.get(before)! - 1]] : [];
  });
  if (pairs.length < MIN_LINK_MONTHS) return null;
  const [mx, my] = [mean(pairs.map((p) => p[0])), mean(pairs.map((p) => p[1]))];
  const covariance = mean(pairs.map(([x, y]) => (x - mx) * (y - my)));
  const [vx, vy] = [mean(pairs.map(([x]) => (x - mx) ** 2)), mean(pairs.map(([, y]) => (y - my) ** 2))];
  if (!(vx > 0) || !(vy > 0)) return null;
  return { symbol, beta: round(covariance / vy)!, correlation: round(covariance / Math.sqrt(vx * vy))!, months: pairs.length };
}

function dailyRisk(daily: DailyPoint[], everyDay: boolean): Pick<LongStats["risk"], "volatility" | "worst_year" | "best_day" | "worst_day"> {
  const points = inOneUnit(daily);
  const moves = points.slice(1).map((p, i): [string, number] => [p.date, (p.close / points[i].close - 1) * 100]);
  if (moves.length < MIN_DAYS) return { volatility: null, worst_year: null, best_day: null, worst_day: null };
  const logs = points.slice(1).map((p, i) => Math.log(p.close / points[i].close));
  const centre = mean(logs);
  const deviation = Math.sqrt(logs.reduce((a, x) => a + (x - centre) ** 2, 0) / (logs.length - 1));
  const day = (pick: (a: number, b: number) => boolean): [string, number] => {
    const [date, pct] = moves.reduce((a, b) => (pick(b[1], a[1]) ? b : a));
    return [date, round(pct)!];
  };
  return {
    volatility: round(deviation * Math.sqrt(everyDay ? DAYS_A_YEAR : SESSIONS_A_YEAR) * 100, 1),
    worst_year: deepestFall(points.map((p) => [p.date, p.close]))?.pct ?? null,
    best_day: day((a, b) => a > b),
    worst_day: day((a, b) => a < b),
  };
}

/** ₹1 lakh month by month, over the longest unbroken run of up to ten years to now. */
export function growthOfLakh(rupees: MonthCloses): LongStats["growth"] {
  const months = [...rupees.keys()];
  const start = months.reduce((from, m, i) => (i > 0 && monthNumber(m) - monthNumber(months[i - 1]) !== 1 ? i : from), 0);
  const run = months.slice(start).slice(-121);
  if (run.length <= MIN_GROWTH_MONTHS) return null;
  const base = rupees.get(run[0])!;
  return { from: run[0], inr: run.map((m) => Math.round((rupees.get(m)! / base) * LAKH)) };
}

export type SeriesInput = {
  kind: ItemKind;
  currency: string | null;
  daily: DailyPoint[];
  monthly: DailyPoint[];
  /** Daily closes already in rupees, and the monthly rates; null when there is no rupee view. */
  rupees: { daily: DailyPoint[]; unitsPerDollar: MonthCloses | null; usdInr: MonthCloses } | null;
  home: { symbol: string; months: MonthCloses } | null;
  nifty: { symbol: string; months: MonthCloses } | null;
  everyDay?: boolean;
  sessions?: Sessions;
  /** An exchange rate in rupees: the series is its own rupee view. */
  quotedInRupees?: boolean;
};

/** Every stored figure for one instrument, or null when it has no history to work from. */
export function longStats(input: SeriesInput): LongStats | null {
  const daily = inOneUnit(input.daily);
  const last = daily.at(-1);
  if (!last || daily.length < 2) return null;
  const { kind } = input;
  const every = monthCloses(input.monthly, daily);
  // A yield near zero can change many times over; only a price or a level has a fault to look for.
  const months = kind === "yield" ? every : new Map([...every].slice(soundFrom([...every.values()])));
  const inMoney = input.rupees && (kind === "price" || kind === "index") ? input.rupees : null;
  const rupeeMonths = inMoney ? monthsInRupees(months, inMoney.unitsPerDollar, inMoney.usdInr) : new Map<string, number>();
  const own = calendarYears(months, kind);
  const inr = calendarYears(rupeeMonths, kind);
  const comparable = kind !== "yield";
  return {
    as_of: last.date,
    last: last.close,
    currency: input.currency,
    returns: longReturns(daily, months, kind, input.sessions),
    inr: inMoney && rupeeMonths.size > 0 ? longReturns(inMoney.daily, rupeeMonths, kind, input.sessions) : null,
    years: [...own].map(([year, pct]) => [year, round(pct), round(inr.get(year) ?? null)]),
    risk: {
      ...(comparable ? dailyRisk(daily, input.everyDay ?? false) : { volatility: null, worst_year: null, best_day: null, worst_day: null }),
      worst_decade: comparable && months.size > MIN_GROWTH_MONTHS ? deepestFall([...months]) : null,
      home: comparable && input.home ? linkBetween(months, input.home.months, input.home.symbol) : null,
      nifty: comparable && input.nifty ? linkBetween(months, input.nifty.months, input.nifty.symbol) : null,
    },
    growth: growthOfLakh(input.quotedInRupees ? months : rupeeMonths),
  };
}
