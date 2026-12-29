import { supabase } from "@/integrations/supabase/client";
import { listSlug } from "@/lib/market-lists";
import { NSDL_SECTORS } from "@/lib/sector-page";
import { allPages } from "../../supabase/functions/_shared/paging";

/**
 * NSDL's fortnightly sector-wise report over time: net equity bought or sold, and the value held.
 * The value held moves with prices too, so only the net figure is ever called buying or selling.
 */

export type HistoryRow = { fortnight_end: string; sector: string; equity_net_cr: number | null; equity_auc_cr: number | null };

/** The report's grand total, and two lines in it that are not sectors. */
const TOTAL = "Total";
const NOT_SECTORS = [TOTAL, "Sovereign", "Others"];
export const GRID_FORTNIGHTS = 12;
export const PERIODS = [
  { key: "3m", label: "3 months", fortnights: 6 },
  { key: "6m", label: "6 months", fortnights: 12 },
  { key: "12m", label: "12 months", fortnights: 24 },
  { key: "all", label: "All", fortnights: null },
] as const;

export type Run = { side: "bought" | "sold" | "flat" | "missing"; count: number };
export type SectorLine = {
  sector: string;
  /** One per grid column, oldest first. */
  cells: (number | null)[];
  /** Null when a fortnight of the period is missing: a part sum would read as the whole. */
  total: number | null;
  held: number | null; share: number | null; shareBefore: number | null;
  /** Of the grid's fortnights: how many had net buying, out of how many are given. */
  bought: number; given: number;
  run: Run;
};
export type SectorHistory = {
  columns: string[]; period: string[]; last: string; yearBefore: string;
  lines: SectorLine[];
  /** NSDL's own grand total, which also holds the lines left out above. */
  all: SectorLine;
  /** The "Others" line's value held at the last fortnight. */
  others: number | null;
};

const monthEnd = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const iso = (year: number, month: number, day: number) => `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

/** Every fortnight end from `first` to `last`: the 15th and the last day of each month. */
export function fortnightsBetween(first: string, last: string): string[] {
  const [fromYear, fromMonth] = first.split("-").map(Number);
  const [toYear, toMonth] = last.split("-").map(Number);
  const months = (toYear - fromYear) * 12 + toMonth - fromMonth + 1;
  return Array.from({ length: months }, (_, i) => {
    const year = fromYear + Math.floor((fromMonth - 1 + i) / 12);
    const month = ((fromMonth - 1 + i) % 12) + 1;
    return [iso(year, month, 15), iso(year, month, monthEnd(year, month))];
  }).flat().filter((d) => d >= first && d <= last);
}

export const fortnightStart = (end: string): string => `${end.slice(0, 8)}${end.endsWith("-15") ? "01" : "16"}`;

function yearEarlier(end: string): string {
  const [year, month, day] = end.split("-").map(Number);
  return iso(year - 1, month, day === 15 ? 15 : monthEnd(year - 1, month));
}

const sideOf = (net: number | null): Run["side"] => (net === null ? "missing" : net > 0 ? "bought" : net < 0 ? "sold" : "flat");

function currentRun(nets: (number | null)[]): Run {
  const side = sideOf(nets.at(-1) ?? null);
  if (side === "missing" || side === "flat") return { side, count: 0 };
  const broke = [...nets].reverse().findIndex((n) => sideOf(n) !== side);
  return { side, count: broke === -1 ? nets.length : broke };
}

const numberOrNull = (v: number | null | undefined): number | null => (v === null || v === undefined ? null : Number(v));
const percent = (part: number | null, whole: number | null) => (part === null || !whole ? null : (part / whole) * 100);

/** `fortnights` is the length of the period added up; null takes every one on record. */
export function sectorHistory(rows: readonly HistoryRow[], fortnights: number | null): SectorHistory | null {
  const ends = rows.map((r) => r.fortnight_end).sort();
  if (ends.length === 0) return null;
  const last = ends[ends.length - 1];
  const calendar = fortnightsBetween(ends[0], last);
  const period = fortnights === null ? calendar : calendar.slice(-fortnights);
  const columns = calendar.slice(-GRID_FORTNIGHTS);
  const yearBefore = yearEarlier(last);
  const byKey = new Map(rows.map((r) => [`${r.sector}|${r.fortnight_end}`, r]));
  const net = (sector: string, f: string) => numberOrNull(byKey.get(`${sector}|${f}`)?.equity_net_cr);
  const held = (sector: string, f: string) => numberOrNull(byKey.get(`${sector}|${f}`)?.equity_auc_cr);

  const line = (sector: string): SectorLine => {
    const cells = columns.map((f) => net(sector, f));
    const summed = period.map((f) => net(sector, f));
    return {
      sector, cells,
      total: summed.includes(null) ? null : (summed as number[]).reduce((a, b) => a + b, 0),
      held: held(sector, last),
      share: percent(held(sector, last), held(TOTAL, last)),
      shareBefore: percent(held(sector, yearBefore), held(TOTAL, yearBefore)),
      bought: cells.filter((n) => n !== null && n > 0).length,
      given: cells.filter((n) => n !== null).length,
      run: currentRun(calendar.map((f) => net(sector, f))),
    };
  };
  const sectors = [...new Set(rows.map((r) => r.sector))].filter((s) => !NOT_SECTORS.includes(s));
  const order = (l: SectorLine) => l.total ?? -Infinity;
  return {
    columns, period, last, yearBefore,
    lines: sectors.map(line).sort((a, b) => order(b) - order(a) || a.sector.localeCompare(b.sector)),
    all: line(TOTAL),
    others: held("Others", last),
  };
}

/** ₹ crore with its sign: "+1,234", "−20", "0". */
export function signedNet(v: number | null): string {
  if (v === null) return "Not given";
  const whole = Math.round(Math.abs(v));
  const sign = whole === 0 ? "" : v > 0 ? "+" : "−";
  return `${sign}${whole.toLocaleString("en-IN")}`;
}

export function runText({ side, count }: Run): string {
  if (side === "missing") return "Latest fortnight not given";
  if (side === "flat") return "No net buying or selling in the latest fortnight";
  const did = side === "bought" ? "Bought" : "Sold";
  return count === 1 ? `${did} in the latest fortnight` : `${did} in each of the last ${count} fortnights`;
}

/** Our sector page for an NSDL sector, where that sector is the same or wholly part of ours. */
export function sectorPageFor(nsdl: string): string | null {
  const ours = Object.keys(NSDL_SECTORS).find((name) => NSDL_SECTORS[name].includes(nsdl));
  return ours ? `/sectors/${listSlug(ours)}` : null;
}

type Page = PromiseLike<{ data: HistoryRow[] | null; error: { message: string } | null }>;
type Query = ReturnType<typeof supabase.from>;

export function loadSectorHistory(): Promise<HistoryRow[]> {
  return allPages<HistoryRow>((from, to) =>
    (supabase.from("fpi_sector_fortnightly" as never) as Query).select("fortnight_end,sector,equity_net_cr,equity_auc_cr")
      .order("fortnight_end").order("sector").range(from, to) as unknown as Page);
}
