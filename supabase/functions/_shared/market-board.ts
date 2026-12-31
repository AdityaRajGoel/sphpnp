/**
 * One market's rows from Yahoo chart responses: returns in the market's own
 * currency and in rupees, the 52-week range, and the US Treasury curve. Pure;
 * fetch-market does the network.
 */
import { CURRENCIES, type LiveRate } from "./currency-list.ts";
import type { ItemKind, MarketItem } from "./market-catalog.ts";
import { chartPoints, fxSymbol, inDollars, inOneUnit, withoutSpikes, type DailyPoint } from "./world-markets.ts";

export type Returns = { day: number | null; week: number | null; month: number | null; quarter: number | null; year: number | null };
export type MarketRow = Returns & {
  symbol: string;
  name: string;
  kind: ItemKind;
  unit: string | null;
  last: number;
  currency: string | null;
  as_of: string;
  high52: number | null;
  low52: number | null;
  spark: number[];
  /** False when the source gives the latest day only, so there is nothing to chart. */
  history: boolean;
  inr: Returns | null;
};
export type CurrencyRate = { code: string; inr: number; as_of: string; year: number | null };
export type CurvePoint = { label: string; months: number; latest: number; month_ago: number | null; year_ago: number | null };
export type TreasuryCurve = { as_of: string; month_ago: string | null; year_ago: string | null; points: CurvePoint[] };
export type MarketBoard = {
  slug: string;
  generated_at: string;
  /** When the newest listed quote was made, for spotting an exchange holiday. */
  quoted_at: string | null;
  rows: MarketRow[];
  currency: CurrencyRate | null;
  curve: TreasuryCurve | null;
  failed: string[];
};

const DAY_MS = 86_400_000;
const NO_RETURNS: Returns = { day: null, week: null, month: null, quarter: null, year: null };
/** A year's request often starts a few days inside the year (weekends, holidays). */
const YEAR_SLACK_DAYS = 7;
/** Longer than any exchange's holiday (China closes for up to ten days): an older quote is a dead symbol, not a price. */
const MAX_QUOTE_AGE_DAYS = 14;
/** Fewer sessions than this is not a 52-week range. */
const MIN_RANGE_SESSIONS = 200;
/** Sessions back for week, month and quarter, as on the world board. */
export type Sessions = { day: number; week: number; month: number; quarter: number };
const SESSIONS: Sessions = { day: 1, week: 5, month: 21, quarter: 62 };
/** Crypto trades every day, so its closes back are calendar days. */
export const EVERY_DAY_SESSIONS: Sessions = { day: 1, week: 7, month: 30, quarter: 91 };

const shiftDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const usable = (points: DailyPoint[]) => points.filter((p) => Number.isFinite(p.close) && p.close > 0);

/** The close a year before the latest one, allowing for a series that starts a few days late. */
function yearBase(points: DailyPoint[]): number | null {
  const last = points[points.length - 1];
  if (!last) return null;
  const cutoff = shiftDays(last.date, -365);
  const before = points.filter((p) => p.date <= cutoff);
  if (before.length > 0) return before[before.length - 1].close;
  return points[0].date <= shiftDays(cutoff, YEAR_SLACK_DAYS) ? points[0].close : null;
}

/** Percentage returns of a price series, oldest first. */
export function priceReturns(points: DailyPoint[], sessions: Sessions = SESSIONS): Returns {
  const series = usable(points);
  const closes = series.map((p) => p.close);
  const last = closes[closes.length - 1];
  const since = (base: number | null | undefined) => (base ? (last / base - 1) * 100 : null);
  const back = (n: number) => since(closes[closes.length - 1 - n]);
  return closes.length < 2 ? NO_RETURNS : { day: back(sessions.day), week: back(sessions.week), month: back(sessions.month), quarter: back(sessions.quarter), year: since(yearBase(series)) };
}

/** Changes of a yield in percentage points: "up 2%" would be wrong for a move from 5.0% to 5.1%. */
export function yieldChanges(points: DailyPoint[]): Returns {
  const closes = usable(points).map((p) => p.close);
  const last = closes[closes.length - 1];
  const back = (n: number) => (closes.length > n ? last - closes[closes.length - 1 - n] : null);
  const base = yearBase(usable(points));
  return { day: back(SESSIONS.day), week: back(SESSIONS.week), month: back(SESSIONS.month), quarter: back(SESSIONS.quarter), year: base ? last - base : null };
}

/** A dollar series in rupees, at the USD/INR close on or before each date. */
export function dollarsInRupees(points: DailyPoint[], usdInr: DailyPoint[]): DailyPoint[] {
  const inverse = usdInr.filter((r) => r.close > 0).map((r) => ({ ...r, close: 1 / r.close }));
  return inDollars(points, inverse);
}

/** A local-currency series in rupees, through the dollar. `unitsPerDollar` is null for a dollar series. */
export function inRupees(points: DailyPoint[], unitsPerDollar: DailyPoint[] | null, usdInr: DailyPoint[]): DailyPoint[] {
  return dollarsInRupees(unitsPerDollar ? inDollars(points, unitsPerDollar) : points, usdInr);
}

type ChartMeta = { chartPreviousClose?: number; regularMarketTime?: number; regularMarketPrice?: number };
const chartMeta = (raw: unknown): ChartMeta =>
  ((raw as { chart?: { result?: { meta?: ChartMeta }[] } })?.chart?.result?.[0]?.meta) ?? {};

/** When a chart's last trade was made, or null. */
export function quotedAt(raw: unknown): string | null {
  const t = chartMeta(raw).regularMarketTime;
  return typeof t === "number" && t > 0 ? new Date(t * 1000).toISOString() : null;
}

export type FxSeries = { unitsPerDollar: DailyPoint[] | null; usdInr: DailyPoint[] };

/**
 * One instrument's row, or null when the response has no recent close. With a
 * single bar (the Gulf indices) the day's change comes from the close before
 * it, which Yahoo sends as chartPreviousClose, and the longer periods stay null.
 */
export function marketRow(item: MarketItem, raw: unknown, fx: FxSeries | null, now: number = Date.now(), sessions: Sessions = SESSIONS): MarketRow | null {
  const { points: all, currency } = chartPoints(raw);
  // The chart is mended the same way: Yahoo has sent part of a year in shekels and the rest in agorot, which read
  // as a gain of 10,000% (30 Dec 2026). A yield can really be a fiftieth of an earlier one.
  const points = withoutSpikes(item.kind === "yield" ? usable(all) : inOneUnit(usable(all)));
  const last = points[points.length - 1];
  if (!last || now - Date.parse(`${last.date}T00:00:00Z`) > MAX_QUOTE_AGE_DAYS * DAY_MS) return null;

  const kind = item.kind ?? "price";
  const isYield = kind === "yield";
  const history = points.length > 1;
  const previous = chartMeta(raw).chartPreviousClose;
  const single: Returns = { ...NO_RETURNS, day: !history && typeof previous === "number" && previous > 0 ? (last.close / previous - 1) * 100 : null };
  const returns = !history ? single : isYield ? yieldChanges(points) : priceReturns(points, sessions);

  const closes = points.map((p) => p.close);
  const fullYear = closes.length >= MIN_RANGE_SESSIONS;
  const rupees = fx && history && (kind === "price" || kind === "index") ? inRupees(points, fx.unitsPerDollar, fx.usdInr) : [];
  return {
    symbol: item.symbol,
    name: item.name,
    kind,
    unit: item.unit ?? null,
    last: last.close,
    currency: item.currency ?? currency,
    as_of: last.date,
    ...returns,
    high52: fullYear ? Math.max(...closes) : null,
    low52: fullYear ? Math.min(...closes) : null,
    spark: history ? closes.slice(-22) : [],
    history,
    inr: rupees.length > 1 ? priceReturns(rupees, sessions) : null,
  };
}

/** Rupees for one unit of `code`, with the year's change, from the dollar series of both. */
export function rupeeRate(code: string, unitsPerDollar: DailyPoint[] | null, usdInr: DailyPoint[]): CurrencyRate | null {
  const rates = usable(usdInr);
  // One unit held every day: a series of 1s in the currency, valued in rupees.
  const series = inRupees(rates.map((r) => ({ ...r, close: 1 })), unitsPerDollar, rates);
  const last = series[series.length - 1];
  return last ? { code, inr: last.close, as_of: last.date, year: priceReturns(series).year } : null;
}

/** The converter's rates from one-day chart responses keyed by Yahoo symbol; a currency that did not answer is left out. */
export function liveRates(charts: ReadonlyMap<string, unknown>): Record<string, LiveRate> {
  return Object.fromEntries(CURRENCIES.flatMap(({ code }): [string, LiveRate][] => {
    const symbol = fxSymbol(code);
    if (symbol === null) return [[code, { per_usd: 1, previous: 1, at: null }]];
    const meta = chartMeta(charts.get(symbol));
    const price = meta.regularMarketPrice;
    if (typeof price !== "number" || !(price > 0)) return [];
    const previous = meta.chartPreviousClose;
    return [[code, { per_usd: price, previous: typeof previous === "number" && previous > 0 ? previous : null, at: quotedAt(charts.get(symbol)) }]];
  }));
}

const MATURITY = /^"?\s*([\d.]+)\s*(Mo|Month|Yr|Year)s?\s*"?$/i;
const isoDate = (us: string) => us.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3-$1-$2");

/** One day's par yields by maturity from treasury.gov's yearly CSV (newest first), oldest first here. */
export function parseTreasuryCsv(csv: string): { date: string; yields: Map<string, number> }[] {
  const [head = "", ...lines] = csv.trim().split(/\r?\n/);
  const labels = head.split(",").map((h) => h.replaceAll('"', "").trim());
  return lines.flatMap((line) => {
    const cells = line.split(",");
    const date = isoDate(cells[0]?.replaceAll('"', "").trim() ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
    const yields = new Map(labels.flatMap((label, i) => {
      const v = Number(cells[i]);
      return i > 0 && cells[i]?.trim() && Number.isFinite(v) ? [[label, v] as [string, number]] : [];
    }));
    return yields.size > 0 ? [{ date, yields }] : [];
  }).sort((a, b) => a.date.localeCompare(b.date));
}

/** The latest curve beside the ones a month and a year earlier. */
export function treasuryCurve(csvs: string[]): TreasuryCurve | null {
  const days = csvs.flatMap(parseTreasuryCsv).sort((a, b) => a.date.localeCompare(b.date));
  const latest = days[days.length - 1];
  if (!latest) return null;
  const onOrBefore = (cutoff: string) => {
    const before = days.filter((d) => d.date <= cutoff);
    return before[before.length - 1] ?? null;
  };
  const month = onOrBefore(shiftDays(latest.date, -30));
  const year = onOrBefore(shiftDays(latest.date, -365));
  const points = [...latest.yields].flatMap(([label, value]) => {
    const m = MATURITY.exec(label);
    if (!m) return [];
    const years = /^y/i.test(m[2]);
    const n = Number(m[1]);
    return [{
      label: `${n} ${years ? "yr" : "mo"}`,
      months: years ? n * 12 : n,
      latest: value,
      month_ago: month?.yields.get(label) ?? null,
      year_ago: year?.yields.get(label) ?? null,
    }];
  }).sort((a, b) => a.months - b.months);
  return points.length > 0 ? { as_of: latest.date, month_ago: month?.date ?? null, year_ago: year?.date ?? null, points } : null;
}
