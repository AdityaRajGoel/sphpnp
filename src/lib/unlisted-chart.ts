/** A daily estimated price: ["2026-12-18", 244]. */
export type PricePoint = [string, number];

export type ChartRange = "1y" | "3y" | "all";

export const CHART_RANGES: { id: ChartRange; label: string; years: number | null }[] = [
  { id: "1y", label: "1Y", years: 1 },
  { id: "3y", label: "3Y", years: 3 },
  { id: "all", label: "All", years: null },
];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The date `years` before an ISO date, as an ISO date. */
function yearsBefore(iso: string, years: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
}

/**
 * The points of a price series inside a range, counted back from its own latest date (not
 * today: a company whose quotes stopped still shows its last year). Points that are not an
 * ISO date with a positive price are dropped.
 */
export function priceRange(series: PricePoint[], range: ChartRange): PricePoint[] {
  const clean = series.filter(([date, price]) => ISO_DATE.test(date) && Number.isFinite(price) && price > 0);
  if (clean.length === 0) return [];
  const years = CHART_RANGES.find((r) => r.id === range)?.years ?? null;
  if (years === null) return clean;
  const from = yearsBefore(clean[clean.length - 1][0], years);
  return clean.filter(([date]) => date >= from);
}

type Dated = { date: string; price: number };

export type RangeSummary = { first: Dated; last: Dated; changePct: number; high: Dated; low: Dated };

/** First and last price, the change between them, and the range's high and low (first occurrence). */
export function rangeSummary(points: PricePoint[]): RangeSummary | null {
  if (points.length < 2) return null;
  const dated = points.map(([date, price]) => ({ date, price }));
  const first = dated[0];
  const last = dated[dated.length - 1];
  const high = dated.reduce((a, b) => (b.price > a.price ? b : a));
  const low = dated.reduce((a, b) => (b.price < a.price ? b : a));
  return { first, last, changePct: ((last.price - first.price) / first.price) * 100, high, low };
}
