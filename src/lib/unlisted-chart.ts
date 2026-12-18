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

/**
 * X-axis ticks: the first date of each month, at most `max` of them, never two in one month
 * (a tick per date label repeated "Aug 26, Aug 26" when ticks were picked by pixel gap).
 */
export function uniqueMonthTicks(dates: string[], max: number): string[] {
  const firsts = dates.filter((d, i) => i === 0 || d.slice(0, 7) !== dates[i - 1].slice(0, 7));
  const step = Math.max(1, Math.ceil(firsts.length / Math.max(1, max)));
  return firsts.filter((_, i) => i % step === 0);
}

/**
 * Month ticks with room between them: no two closer than `minGap` of the width (a sixth by default),
 * at most `max`. A partial first month ("Jul 26" two weeks before "Aug 26") gives way to the next label.
 */
export function spacedMonthTicks(dates: string[], max: number, minGap = 1 / 6): string[] {
  if (dates.length === 0) return [];
  const span = Math.max(1, dates.length - 1);
  const kept: number[] = [];
  dates.forEach((d, i) => {
    if (i !== 0 && d.slice(0, 7) === dates[i - 1].slice(0, 7)) return;
    const last = kept[kept.length - 1];
    if (last === undefined) { kept.push(i); return; }
    if ((i - last) / span >= minGap) { kept.push(i); return; }
    if (last === 0) kept[0] = i; // the first label is only a partial month: the later one stays
  });
  const step = Math.max(1, Math.ceil(kept.length / Math.max(1, max)));
  return kept.filter((_, n) => n % step === 0).map((i) => dates[i]);
}

/**
 * The series ending at the page's current estimate: it replaces the last point on the same date
 * and is appended when later, so the chart's "last" agrees with the price panel.
 */
export function endWithEstimate(series: PricePoint[], estimate: { date: string; price: number } | null): PricePoint[] {
  if (!estimate || !ISO_DATE.test(estimate.date) || !(estimate.price > 0) || series.length === 0) return series;
  const last = series[series.length - 1];
  if (estimate.date === last[0]) return [...series.slice(0, -1), [estimate.date, estimate.price]];
  if (estimate.date > last[0]) return [...series, [estimate.date, estimate.price]];
  return series;
}
