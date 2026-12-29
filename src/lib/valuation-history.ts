/**
 * A share's price to earnings, week by week: that week's close over the earnings
 * per share of the last four quarters that had been filed by then. Pure.
 */
import { sharesPerOldShare } from "../../supabase/functions/_shared/price-adjust";
import { median } from "@/lib/stock-peers";

export type Quarter = { end: string; known: string; eps: number | null };
export type Close = { date: string; close: number };
export type PePoint = { date: string; pe: number | null };
export type Extreme = { date: string; pe: number };
export type ValuationHistory = {
  points: PePoint[];
  /** Weeks with a P/E, and about how many months they make. */
  weeks: number;
  months: number;
  median: number;
  low: Extreme;
  high: Extreme;
  latest: number | null;
  losses: { from: string; to: string }[];
};

type Grid = { period_ends: (string | null)[]; rows: { label: string; values: (number | null)[] }[] };
type Filed = { period_end: string; filed_at: string };
type Action = { ex_date: string; description: string | null };

const DAY_MS = 86_400_000;
const IST_MS = 5.5 * 3_600_000;
const DEFAULT_DELAY_DAYS = 60;
/** A filing dated later than this is a re-filing, not the first announcement. */
const MAX_DELAY_DAYS = 90;
export const MIN_WEEKS = 40;
/** How far the last week may sit from the P/E the page quotes before the two are on different earnings. */
const MAX_PAGE_GAP = 0.15;
const WEEKS_PER_MONTH = 52.18 / 12;

const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);

function knownOn(end: string, filed: readonly Filed[]): string {
  const at = filed.find((f) => f.period_end === end)?.filed_at;
  const day = at ? new Date(Date.parse(at) + IST_MS).toISOString().slice(0, 10) : null;
  return day && day <= addDays(end, MAX_DELAY_DAYS) ? day : addDays(end, DEFAULT_DELAY_DAYS);
}

/**
 * The results table normally restates old quarters after a bonus or split. Net profit over EPS
 * gives the share count each quarter was worked on, which shows the ones it did not.
 */
function onTodaysCount(quarters: Quarter[], shares: (number | null)[], actions: readonly Action[], fetched: string): Quarter[] {
  const exDates = [...new Set(actions.map((a) => a.ex_date))];
  return exDates.reduce((series, exDate) => {
    const ratio = sharesPerOldShare(actions.filter((a) => a.ex_date === exDate).map((a) => ({ ...a, description: a.description ?? "" })));
    if (ratio === 1) return series;
    const before = median(series.map((q, i) => (q.end < exDate ? shares[i] : null)));
    const after = median(series.map((q, i) => (q.end >= exDate ? shares[i] : null)));
    const stale = exDate > fetched || (before !== null && after !== null && before / after < 1 / Math.sqrt(ratio));
    if (!stale) return series;
    return series.map((q) => (q.end < exDate && q.eps !== null ? { ...q, eps: q.eps / ratio } : q));
  }, quarters);
}

export function epsQuarters(grid: Grid, filed: readonly Filed[], actions: readonly Action[], fetched: string): Quarter[] {
  const row = (pattern: RegExp) => grid.rows.find((r) => pattern.test(r.label))?.values ?? [];
  const eps = row(/^EPS/i);
  const profit = row(/^Net (Profit|income)$/i);
  const columns = grid.period_ends.flatMap((end, i) => (end ? [{ end, i }] : [])).sort((a, b) => a.end.localeCompare(b.end));
  const quarters = columns.map(({ end, i }) => ({ end, known: knownOn(end, filed), eps: eps[i] ?? null }));
  const shares = columns.map(({ i }) => {
    const e = eps[i];
    const p = profit[i];
    return e && p && p / e > 0 ? p / e : null;
  });
  return onTodaysCount(quarters, shares, actions, fetched);
}

const monday = (date: string) => addDays(date, -((new Date(date).getUTCDay() + 6) % 7));

/** The last close of each week, oldest first. */
export function weeklyCloses(closes: readonly Close[]): Close[] {
  const sorted = [...closes].filter((c) => c.close > 0).sort((a, b) => a.date.localeCompare(b.date));
  return [...new Map(sorted.map((c) => [monday(c.date), c])).values()];
}

/** Earnings per share of the four quarters known before `date`: null when four in a row are not held. */
function trailingEps(quarters: readonly Quarter[], date: string): number | null {
  const last = quarters.reduce((found, q, i) => (q.known < date ? i : found), -1);
  if (last < 3) return null;
  const four = quarters.slice(last - 3, last + 1);
  // Four quarter ends in a row are about nine months apart, first to last.
  if (Date.parse(four[3].end) - Date.parse(four[0].end) > 290 * DAY_MS) return null;
  if (four.some((q) => q.eps === null)) return null;
  return four.reduce((sum, q) => sum + q.eps!, 0);
}

type Week = PePoint & { loss: boolean };

const lossStretches = (weeks: readonly Week[]) =>
  weeks.reduce<{ open: boolean; found: { from: string; to: string }[] }>(({ open, found }, w) => {
    if (!w.loss) return { open: false, found };
    const next = open ? [...found.slice(0, -1), { from: found[found.length - 1].from, to: w.date }] : [...found, { from: w.date, to: w.date }];
    return { open: true, found: next };
  }, { open: false, found: [] }).found;

/** Null when there are too few weeks, or the latest week disagrees with the P/E the page quotes. */
export function buildValuationHistory(quarters: readonly Quarter[], closes: readonly Close[], pagePe: number | null): ValuationHistory | null {
  const all: Week[] = weeklyCloses(closes).map(({ date, close }) => {
    const eps = trailingEps(quarters, date);
    return { date, pe: eps !== null && eps > 0 ? close / eps : null, loss: eps !== null && eps <= 0 };
  });
  const start = all.findIndex((w) => w.pe !== null || w.loss);
  const weeks = start < 0 ? [] : all.slice(start);
  const valued = weeks.filter((w): w is Week & { pe: number } => w.pe !== null);
  if (valued.length < MIN_WEEKS) return null;

  const latest = weeks[weeks.length - 1].pe;
  const quoted = pagePe !== null && pagePe > 0 ? pagePe : null;
  if ((latest === null) !== (quoted === null)) return null;
  if (latest !== null && quoted !== null && Math.abs(latest / quoted - 1) > MAX_PAGE_GAP) return null;

  const extreme = (better: (a: number, b: number) => boolean) => {
    const w = valued.reduce((a, b) => (better(b.pe, a.pe) ? b : a));
    return { pe: w.pe, date: w.date };
  };
  return {
    points: weeks.map(({ date, pe }) => ({ date, pe })),
    weeks: valued.length,
    months: Math.round(valued.length / WEEKS_PER_MONTH),
    median: median(valued.map((w) => w.pe))!,
    low: extreme((a, b) => a < b),
    high: extreme((a, b) => a > b),
    latest,
    losses: lossStretches(weeks),
  };
}
