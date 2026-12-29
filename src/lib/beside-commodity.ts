/**
 * A share beside the commodity of its BSE line and the dollar rate. Correlation
 * is of weekly moves, on dates every series has; it says nothing about cause.
 */
import { linesFor } from "@/lib/commodity-companies";

export type Close = { date: string; close: number };
export type Commodity = { symbol: string; ticker: string; name: string; source: string };

/** Only commodities whose daily closes we store (global_markets_daily). Sugar, aluminium and edible oil have none. */
export const DAILY_COMMODITIES: Commodity[] = [
  { symbol: "BZ=F", ticker: "BRENT.SPOT", name: "Brent crude", source: "Brent spot price in US dollars, US Energy Information Administration via FRED" },
  { symbol: "NG=F", ticker: "NATGAS.SPOT", name: "US natural gas", source: "Henry Hub natural gas spot price in US dollars, US Energy Information Administration via FRED" },
  { symbol: "GC=F", ticker: "XAUUSD.FOREX", name: "Gold", source: "Spot gold in US dollars, EODHD" },
  { symbol: "HG=F", ticker: "COPPER.FUT", name: "Copper", source: "COMEX copper futures in US dollars, Yahoo Finance" },
];

export const MIN_WEEKS = 40;
const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;

export const commodityFor = (line: string | null | undefined): Commodity | null =>
  (line ? DAILY_COMMODITIES.find((c) => linesFor(c.symbol).includes(line)) : undefined) ?? null;

/** The Monday of a date's week, as a timestamp. */
const monday = (iso: string) => {
  const t = Date.parse(`${iso}T00:00:00Z`);
  return t - ((new Date(t).getUTCDay() + 6) % 7) * DAY_MS;
};

export type Week = { date: string; closes: number[] };

/** One row a week: the last day of that week on which every series has a close. */
export function sharedWeeks(series: Close[][]): Week[] {
  const [first, ...rest] = series.map((s) => new Map(s.filter((c) => c.close > 0).map((c) => [c.date, c.close])));
  if (!first) return [];
  const weeks = new Map<number, Week>();
  for (const date of [...first.keys()].sort()) {
    const others = rest.map((m) => m.get(date));
    if (others.every((v) => v !== undefined)) weeks.set(monday(date), { date, closes: [first.get(date)!, ...(others as number[])] });
  }
  return [...weeks.values()];
}

export type Correlation = { value: number; weeks: number };

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Between the first series and series `column`, over moves from one week to the very next. */
export function correlationWith(weeks: Week[], column: number): Correlation | null {
  const moves = weeks.slice(1).flatMap((w, i): [number, number][] => {
    const before = weeks[i];
    return monday(w.date) - monday(before.date) === WEEK_MS ? [[w.closes[0] / before.closes[0] - 1, w.closes[column] / before.closes[column] - 1]] : [];
  });
  if (moves.length < MIN_WEEKS) return null;
  const mx = mean(moves.map((m) => m[0])), my = mean(moves.map((m) => m[1]));
  const covariance = mean(moves.map(([x, y]) => (x - mx) * (y - my)));
  const spread = Math.sqrt(mean(moves.map(([x]) => (x - mx) ** 2)) * mean(moves.map(([, y]) => (y - my) ** 2)));
  return spread > 0 ? { value: covariance / spread, weeks: moves.length } : null;
}

export type Comparison = {
  from: string;
  to: string;
  chart: { date: string; share: number; commodity: number }[];
  commodity: Correlation;
  dollar: Correlation | null;
};

/** Null under 40 shared weekly moves of the share and the commodity. The dollar is measured on its own shared dates. */
export function compareWithCommodity(share: Close[], commodity: Close[], usdInr: Close[]): Comparison | null {
  const weeks = sharedWeeks([share, commodity]);
  const link = correlationWith(weeks, 1);
  if (!link) return null;
  const [s0, c0] = weeks[0].closes;
  return {
    from: weeks[0].date,
    to: weeks[weeks.length - 1].date,
    chart: weeks.map((w) => ({ date: w.date, share: (w.closes[0] / s0) * 100, commodity: (w.closes[1] / c0) * 100 })),
    commodity: link,
    dollar: correlationWith(sharedWeeks([share, usdInr]), 1),
  };
}

/** The words of src/components/world/Figures.tsx, so one number reads the same across the site. */
export function linkWords(correlation: number): string {
  const size = Math.abs(correlation);
  const strength = size >= 0.7 ? "Moves closely with it" : size >= 0.4 ? "Moves partly with it" : "Moves mostly on its own";
  return correlation <= -0.4 ? "Tends to move the other way" : strength;
}
