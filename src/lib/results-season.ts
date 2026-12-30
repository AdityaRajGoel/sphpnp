import { supabase } from "@/integrations/supabase/client";
import { addDays } from "@/lib/results-calendar";

/**
 * "The results season, added up": the results_season view, stored and refreshed hourly (migration
 * 20261231110000), which holds the rules (same companies in both quarters, one basis, mergers left out). Crore.
 */

export type SeasonRow = {
  quarter: string; sector: string; lender: boolean;
  expected: number; filed: number; compared: number; jumped: number;
  sales_now: number | null; sales_before: number | null; profit_now: number | null; profit_before: number | null;
  profit_up: number; profit_down: number;
  top_symbol: string | null; top_now: number | null; top_before: number | null;
  fetched_at: string | null;
};

export type Totals = {
  expected: number; filed: number; compared: number; jumped: number;
  /** Filed, but on another basis than a year before, or without a sales or profit figure. */
  otherOut: number;
  salesNow: number | null; salesBefore: number | null; profitNow: number | null; profitBefore: number | null;
  up: number; down: number;
  top: { symbol: string; now: number; before: number } | null;
};
export type SectorLine = { sector: string; totals: Totals };
export type Quarter = { quarter: string; all: Totals; companies: Totals; lenders: Totals; companyLines: SectorLine[]; lenderLines: SectorLine[] };
/** `shown` is the newest quarter, or the one before it while the newest is mostly unfiled. */
export type Season = { newest: Quarter; shown: Quarter; early: boolean; asOf: string | null };

const MOSTLY_FILED = 0.8;
const LARGE_SHARE = 0.25;
const DAYS_READ = 400;

const num = (v: number | null): number | null => (v === null || !Number.isFinite(Number(v)) ? null : Number(v));
const sum = (list: (number | null)[]): number | null => {
  const known = list.map(num).filter((v): v is number => v !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
};
const count = (rows: SeasonRow[], pick: (r: SeasonRow) => number): number => rows.reduce((n, r) => n + pick(r), 0);

function topOf(rows: SeasonRow[]): Totals["top"] {
  const list = rows.flatMap((r) => (r.top_symbol && r.top_now !== null && r.top_before !== null ? [{ symbol: r.top_symbol, now: Number(r.top_now), before: Number(r.top_before) }] : []));
  return [...list].sort((a, b) => Math.abs(b.now - b.before) - Math.abs(a.now - a.before))[0] ?? null;
}

export function addUp(rows: SeasonRow[]): Totals {
  const filed = count(rows, (r) => r.filed), compared = count(rows, (r) => r.compared), jumped = count(rows, (r) => r.jumped);
  return {
    expected: count(rows, (r) => r.expected), filed, compared, jumped, otherOut: filed - compared - jumped,
    salesNow: sum(rows.map((r) => r.sales_now)), salesBefore: sum(rows.map((r) => r.sales_before)),
    profitNow: sum(rows.map((r) => r.profit_now)), profitBefore: sum(rows.map((r) => r.profit_before)),
    up: count(rows, (r) => r.profit_up), down: count(rows, (r) => r.profit_down), top: topOf(rows),
  };
}

/** Largest sector first by the year-before sales; companies outside the site's sectors go last. */
function lines(rows: SeasonRow[]): SectorLine[] {
  return [...new Set(rows.map((r) => r.sector))]
    .map((sector) => ({ sector, totals: addUp(rows.filter((r) => r.sector === sector)) }))
    .sort((a, b) => Number(!a.sector) - Number(!b.sector) || (b.totals.salesBefore ?? 0) - (a.totals.salesBefore ?? 0) || a.sector.localeCompare(b.sector));
}

function quarterOf(all: SeasonRow[], quarter: string): Quarter {
  const rows = all.filter((r) => r.quarter === quarter);
  const companies = rows.filter((r) => !r.lender), lenders = rows.filter((r) => r.lender);
  return { quarter, all: addUp(rows), companies: addUp(companies), lenders: addUp(lenders), companyLines: lines(companies), lenderLines: lines(lenders) };
}

export function readSeason(rows: SeasonRow[]): Season | null {
  const quarters = [...new Set(rows.map((r) => r.quarter))].sort().reverse();
  if (quarters.length === 0) return null;
  const newest = quarterOf(rows, quarters[0]);
  const early = newest.all.filed < newest.all.expected * MOSTLY_FILED;
  const shown = early && quarters[1] ? quarterOf(rows, quarters[1]) : newest;
  const asOf = rows.flatMap((r) => (r.fetched_at ? [r.fetched_at] : [])).sort().at(-1) ?? null;
  return { newest, shown, early, asOf };
}

/** No percentage over a loss or from nothing. */
export const growth = (now: number | null, before: number | null): number | null =>
  now === null || before === null || now <= 0 || before <= 0 ? null : (now / before - 1) * 100;

export const changeText = (now: number | null, before: number | null): string | null => {
  const g = growth(now, before);
  if (g === null) return null;
  const size = Math.abs(g).toFixed(1);
  return size === "0.0" ? "no change" : `${g > 0 ? "up" : "down"} ${size}%`;
};

const LAKH = 100_000;
export function crores(value: number): string {
  const size = Math.abs(value);
  const text = size >= LAKH
    ? `${(size / LAKH).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} lakh crore`
    : `${size.toLocaleString("en-IN", { maximumFractionDigits: 0 })} crore`;
  return `${value < 0 ? "−" : ""}₹${text}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const quarterName = (iso: string): string => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

export const largestChange = (t: Totals): boolean =>
  t.top !== null && t.profitBefore !== null && Math.abs(t.top.now - t.top.before) > LARGE_SHARE * Math.abs(t.profitBefore);
export const rangeText = (before: number, now: number): string => `${crores(before)} to ${crores(now)}`;

export async function fetchSeason(today: string): Promise<Season | null> {
  // At most five quarters by seventeen sectors by two kinds, well under the 1,000-row cap.
  const view = supabase.from("results_season" as never) as ReturnType<typeof supabase.from>;
  const { data, error } = await view.select("*").gte("quarter", addDays(today, -DAYS_READ));
  if (error) throw error;
  return readSeason((data ?? []) as unknown as SeasonRow[]);
}
