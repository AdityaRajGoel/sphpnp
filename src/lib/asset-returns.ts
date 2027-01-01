/** What shares, bonds, metals, oil and bitcoin returned in each calendar year, in rupees. */
import { monthByMonth, unfinishedMonth } from "@/lib/month-by-month";
import type { Series } from "@/lib/moves-together";
import { NSE_PREFIX, USD, type Stored } from "@/lib/moves-together-data";

export type YearAsset = { symbol: string; name: string; note: string };
export type AssetYears = YearAsset & { years: ReadonlyMap<number, number>; yearly: Record<Span, number | null> };
export type Span = 3 | 5;
export type YearRank = { year: number; best: AssetYears; worst: AssetYears };
export const SPANS: Span[] = [3, 5];

const nse = (index: string, name: string, note: string): YearAsset => ({ symbol: `${NSE_PREFIX}${index}`, name, note });
export const YEAR_ASSETS: YearAsset[] = [
  nse("Nifty 50", "Large companies", "Nifty 50"),
  nse("Nifty Midcap 150", "Mid-size companies", "Nifty Midcap 150"),
  nse("Nifty Smallcap 250", "Small companies", "Nifty Smallcap 250"),
  nse("Nifty Composite G-sec Index", "Government bonds", "Nifty Composite G-Sec, interest included"),
  { symbol: "GC=F", name: "Gold", note: "World price" },
  { symbol: "SI=F", name: "Silver", note: "World price" },
  { symbol: "^GSPC", name: "US shares", note: "S&P 500" },
  { symbol: "^IXIC", name: "US technology shares", note: "Nasdaq Composite" },
  { symbol: "BZ=F", name: "Crude oil", note: "Brent" },
  { symbol: "BTC-USD", name: "Bitcoin", note: "World price" },
  { symbol: USD, name: "US dollar", note: "Against the rupee" },
];
/** An asset outside these would make a year's first and last place about one thing only. */
const LEAST_ASSETS = 6;

/** Growth a year over the last `span` full years of months, or null without a level at both ends. */
function yearlyGrowth(series: Series, lastMonth: string, span: Span): number | null {
  const start = `${Number(lastMonth.slice(0, 4)) - span}${lastMonth.slice(4)}`;
  const [from, to] = [series.get(start), series.get(lastMonth)];
  return from && to ? ((to / from) ** (1 / span) - 1) * 100 : null;
}

/** Each asset's calendar years. One without two years of months is left out. */
export function assetYears(stored: ReadonlyMap<string, Stored>, today: string): AssetYears[] {
  return YEAR_ASSETS.flatMap((asset) => {
    const held = stored.get(asset.symbol);
    const table = held && monthByMonth(held.series, null);
    if (!held || !table) return [];
    const running = unfinishedMonth(held.asOf, today);
    const lastMonth = [...held.series.keys()].filter((m) => m !== running).sort().at(-1)!;
    return [{
      ...asset,
      years: new Map(table.years.flatMap((y): [number, number][] => (y.total === null ? [] : [[y.year, y.total]]))),
      yearly: { 3: yearlyGrowth(held.series, lastMonth, 3), 5: yearlyGrowth(held.series, lastMonth, 5) },
    }];
  });
}

/** Years most of the assets have a figure for, newest first. */
export function sharedYears(assets: readonly AssetYears[]): number[] {
  const all = [...new Set(assets.flatMap((a) => [...a.years.keys()]))].sort((a, b) => b - a);
  return all.filter((y) => assets.filter((a) => a.years.has(y)).length >= LEAST_ASSETS);
}

export function rankYears(assets: readonly AssetYears[], years: readonly number[]): YearRank[] {
  return years.map((year) => {
    const ranked = assets.filter((a) => a.years.has(year)).sort((a, b) => b.years.get(year)! - a.years.get(year)!);
    return { year, best: ranked[0], worst: ranked.at(-1)! };
  });
}

export type SortKey = number | `${Span}y`;
const valueOf = (a: AssetYears, key: SortKey) => (typeof key === "number" ? a.years.get(key) ?? null : a.yearly[key === "3y" ? 3 : 5]);

/** Highest first; an asset without the figure goes last. */
export function sortAssets(assets: readonly AssetYears[], key: SortKey): AssetYears[] {
  return [...assets].sort((a, b) => (valueOf(b, key) ?? -Infinity) - (valueOf(a, key) ?? -Infinity));
}
