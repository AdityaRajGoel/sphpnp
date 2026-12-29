import { SECTOR_PAIRS, type SectorPair } from "@/data/sector-pairs";
import { abroadByUs } from "@/data/shares-abroad";
import { priceSession } from "@/lib/price-session";
import { METRIC_BY_ID, type MetricRow } from "@/lib/screener-metrics";
import { sectorFigures } from "@/lib/sector-page";
import { median } from "@/lib/stock-peers";
import { listStocks, type ListedStock } from "@/lib/world-stocks";

export const FOREIGN_SHOWN = 5;
const INDIAN_LISTINGS_ABROAD_SPARE = 5;

export const pairForIndia = (sector: string): SectorPair | undefined => SECTOR_PAIRS.find((p) => p.india === sector);
export const pairsForWorld = (sector: string): SectorPair[] => SECTOR_PAIRS.filter((p) => p.world === sector);

export type IndianMedians = { companies: number; pe: number | null; year: number | null; dividendYield: number | null; pricedOn: string | null };

/** The same medians the world's sectors are summed up by, over our Indian companies. */
export function indianMedians(rows: MetricRow[], now: Date = new Date()): IndianMedians {
  const figures = sectorFigures(rows, now);
  const yields = rows.map((r) => METRIC_BY_ID.get("dividend_yield")!.get(r)).filter((v): v is number => v !== null);
  return {
    companies: rows.length,
    pe: figures.pe?.value ?? null,
    year: figures.year?.value ?? null,
    dividendYield: yields.length ? median(yields) : null,
    pricedOn: figures.stamp ? priceSession(figures.stamp) : null,
  };
}

export const rowsOfSector = (universe: Iterable<MetricRow>, sector: string): MetricRow[] =>
  [...universe].filter((r) => r.quote?.sector === sector);

/** The largest, without the New York listings of Indian companies: they are not foreign. */
export const foreignOnly = (stocks: ListedStock[]): ListedStock[] => stocks.filter((s) => !abroadByUs(s.symbol)).slice(0, FOREIGN_SHOWN);

export async function loadLargestForeign(sector: string): Promise<ListedStock[]> {
  const { rows } = await listStocks({ sector, sort: "cap_usd", count: FOREIGN_SHOWN + INDIAN_LISTINGS_ABROAD_SPARE });
  return foreignOnly(rows);
}
