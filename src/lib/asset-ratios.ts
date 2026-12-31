/**
 * One asset priced in another, month by month. The history is world_instruments'
 * "what ₹1 lakh became" series (month-end, in rupees, from sync-world): scaled by
 * the last stored price it gives each month's price, so units cancel cleanly.
 * Figures only; nothing here says a level is high or low in price terms.
 */

export type StoredSeries = {
  symbol: string;
  last: number;
  lastInr: number | null;
  asOf: string;
  growth: { from: string; inr: number[] } | null;
};
export type DatedClose = { trade_date: string; close: number };
export type RatioInput = { instruments: StoredSeries[]; usdInr: DatedClose[]; nifty: DatedClose[] };
export type Point = { month: string; value: number };
export type RatioId = "gold-silver" | "nifty-gold" | "nifty-usd" | "brent-rupees" | "gold-copper";
export type Ratio = { id: RatioId; points: Point[]; asOf: string };
export type Range = { high: Point; low: Point; median: number; higherThan: number; since: string };

export const OUNCE_GRAMS = 31.1034768;
const POUND_KG = 0.45359237;

/** The instrument symbols each ratio reads, for showing it on one instrument's page. */
export const RATIO_SYMBOLS: Record<RatioId, string[]> = {
  "gold-silver": ["GC=F", "SI=F"],
  "nifty-gold": ["^NSEI", "GC=F"],
  "nifty-usd": ["^NSEI", "INR=X"],
  "brent-rupees": ["BZ=F", "INR=X"],
  "gold-copper": ["GC=F", "HG=F"],
};

export const monthLabel = (month: string) => new Date(`${month.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
const dayLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const addMonths = (month: string, n: number) => {
  const total = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
};

type Months = Map<string, number>;

/** Each month's price, from the growth series scaled to `price`; null unless the series ends in the price's month. */
function priceMonths(series: StoredSeries | undefined, price: number | null | undefined): Months | null {
  const growth = series?.growth;
  const end = growth?.inr.at(-1);
  if (!series || !growth || !end || !price || addMonths(growth.from, growth.inr.length - 1) !== series.asOf.slice(0, 7)) return null;
  return new Map(growth.inr.map((v, i) => [addMonths(growth.from, i), (price * v) / end]));
}

/** The earlier months both sides have, then today's value in today's month. */
function joined(a: Months, b: Months, today: Point, divide: (x: number, y: number) => number): Point[] {
  const past = [...a].flatMap(([month, x]) => {
    const y = b.get(month);
    return y && month < today.month ? [{ month, value: divide(x, y) }] : [];
  });
  return [...past, today];
}

const onOrBefore = (closes: DatedClose[], date: string) => closes.filter((c) => c.trade_date <= date).sort((a, b) => a.trade_date.localeCompare(b.trade_date)).at(-1);

function build(input: RatioInput): (Ratio | null)[] {
  const by = new Map(input.instruments.map((s) => [s.symbol, s]));
  const gold = by.get("GC=F"), silver = by.get("SI=F"), copper = by.get("HG=F"), brent = by.get("BZ=F"), nifty = by.get("^NSEI"), dollar = by.get("INR=X");
  const goldRs = priceMonths(gold, gold?.lastInr), silverRs = priceMonths(silver, silver?.lastInr);
  const copperRs = priceMonths(copper, copper?.lastInr), brentRs = priceMonths(brent, brent?.lastInr);
  const niftyPoints = priceMonths(nifty, nifty?.last);

  const perGramInCopper = (goldOz: number, copperLb: number) => goldOz / OUNCE_GRAMS / (copperLb / POUND_KG);
  const pair = (id: RatioId, x: StoredSeries | undefined, y: StoredSeries | undefined, xs: Months | null, ys: Months | null, divide: (a: number, b: number) => number): Ratio | null => {
    if (!x?.lastInr || !y?.lastInr || !xs || !ys) return null;
    const today = { month: x.asOf.slice(0, 7), value: divide(x.lastInr, y.lastInr) };
    const asOf = x.asOf === y.asOf ? `Prices of ${dayLabel(x.asOf)}` : `Prices of ${dayLabel(x.asOf)} and ${dayLabel(y.asOf)}`;
    return { id, points: joined(xs, ys, today, divide), asOf };
  };

  const niftyGold = (): Ratio | null => {
    const close = gold ? onOrBefore(input.nifty, gold.asOf) : undefined;
    if (!gold?.lastInr || !goldRs || !niftyPoints || !close) return null;
    const perGram = (points: number, oz: number) => points / (oz / OUNCE_GRAMS);
    const today = { month: gold.asOf.slice(0, 7), value: perGram(close.close, gold.lastInr) };
    return { id: "nifty-gold", points: joined(niftyPoints, goldRs, today, perGram), asOf: `Nifty 50 close of ${dayLabel(close.trade_date)}, gold price of ${dayLabel(gold.asOf)}` };
  };

  const niftyUsd = (): Ratio | null => {
    const close = dollar ? onOrBefore(input.nifty, dollar.asOf) : undefined;
    if (!dollar?.last || !niftyPoints || !close || input.usdInr.length === 0) return null;
    // Oldest first, so the last close written for a month is its month-end.
    const rates: Months = new Map([...input.usdInr].sort((a, b) => a.trade_date.localeCompare(b.trade_date)).map((r) => [r.trade_date.slice(0, 7), r.close]));
    const today = { month: dollar.asOf.slice(0, 7), value: close.close / dollar.last };
    return { id: "nifty-usd", points: joined(niftyPoints, rates, today, (n, r) => n / r), asOf: `Nifty 50 close of ${dayLabel(close.trade_date)}, dollar rate of ${dayLabel(dollar.asOf)}` };
  };

  const brentRupees = (): Ratio | null => {
    if (!brent?.lastInr || !brentRs) return null;
    const month = brent.asOf.slice(0, 7);
    const past = [...brentRs].filter(([m]) => m < month).map(([m, value]) => ({ month: m, value }));
    return { id: "brent-rupees", points: [...past, { month, value: brent.lastInr }], asOf: `Price of ${dayLabel(brent.asOf)}` };
  };

  return [
    pair("gold-silver", gold, silver, goldRs, silverRs, (g, s) => g / s),
    niftyGold(),
    niftyUsd(),
    brentRupees(),
    pair("gold-copper", gold, copper, goldRs, copperRs, perGramInCopper),
  ];
}

/** Ratios with at least one earlier month to stand beside; the rest are left out. */
export const buildRatios = (input: RatioInput): Ratio[] => build(input).filter((r): r is Ratio => r !== null && r.points.length > 1);

/** Ends, median and today's place. `higherThan` is the share of earlier months below today, in percent. */
export function rangeOf(points: Point[]): Range | null {
  if (points.length < 2) return null;
  const today = points[points.length - 1];
  const earlier = points.slice(0, -1);
  const sorted = points.map((p) => p.value).sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  const below = earlier.filter((p) => p.value < today.value).length;
  const share = Math.round((below / earlier.length) * 100);
  return {
    high: points.reduce((a, b) => (b.value > a.value ? b : a)),
    low: points.reduce((a, b) => (b.value < a.value ? b : a)),
    median: sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
    // 0 and 100 are kept for "every month".
    higherThan: below === 0 ? 0 : below === earlier.length ? 100 : Math.min(99, Math.max(1, share)),
    since: points[0].month,
  };
}

export function standingWords(range: Range): string {
  const since = monthLabel(range.since);
  if (range.higherThan === 100) return `Higher than in every month since ${since}.`;
  if (range.higherThan === 0) return `Lower than in every month since ${since}.`;
  return `Higher than in ${range.higherThan}% of the months since ${since}.`;
}
