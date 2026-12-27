import { MARKETS, instrumentPath, marketHref } from "@/lib/market-pages";
import { NIFTY, type LongReturns, type LongRow } from "@/lib/world-instruments";

/** One market or asset on the comparison page, stood for by its main index or price. */
export type Compared = { symbol: string; label: string; index: string; href: string; indexHref: string | null; row: LongRow };

/** An index can lose its history at the source, so each market's second one is read too. */
const CANDIDATES_EACH = 2;
const countries = MARKETS.filter((m) => m.type === "country").map((m) => ({
  market: m,
  items: (m.groups.find((g) => g.id === "indices")?.items ?? []).filter((i) => instrumentPath(i.symbol)).slice(0, CANDIDATES_EACH),
}));
const ASSETS: { symbol: string; market: string }[] = [
  { symbol: "GC=F", market: "commodities" }, { symbol: "SI=F", market: "commodities" }, { symbol: "BZ=F", market: "commodities" }, { symbol: "BTC-USD", market: "crypto" },
];
export const COMPARE_SYMBOLS: string[] = [...new Set([NIFTY, ...countries.flatMap((c) => c.items.map((i) => i.symbol)), ...ASSETS.map((a) => a.symbol)])];

const hasHistory = (row: LongRow | undefined): row is LongRow => !!row?.returns && (row.returns.y1 !== null || row.returns.y5 !== null);

/** India first, then every market in the switcher's order, then gold, silver, oil and Bitcoin. A market nobody has figures for is left out. */
export function comparedRows(rows: LongRow[]): Compared[] {
  const bySymbol = new Map(rows.map((r) => [r.symbol, r]));
  const nifty = bySymbol.get(NIFTY);
  return [
    ...(hasHistory(nifty) ? [{ symbol: NIFTY, label: "India", index: "Nifty 50", href: marketHref("india"), indexHref: "/indices/nifty-50", row: nifty }] : []),
    ...countries.flatMap(({ market, items }): Compared[] => {
      const item = items.find((i) => hasHistory(bySymbol.get(i.symbol)));
      return item ? [{ symbol: item.symbol, label: market.label, index: item.name, href: marketHref(market.slug), indexHref: instrumentPath(item.symbol), row: bySymbol.get(item.symbol)! }] : [];
    }),
    ...ASSETS.flatMap(({ symbol, market }): Compared[] => {
      const row = bySymbol.get(symbol);
      const path = instrumentPath(symbol);
      return hasHistory(row) ? [{ symbol, label: row.name, index: market === "crypto" ? "Price in US dollars" : "Futures in US dollars", href: path ?? marketHref(market), indexHref: null, row }] : [];
    }),
  ];
}

/** Returns in rupees or in the market's own currency. India's are the same either way. */
export const comparedReturns = (c: Compared, inRupees: boolean): LongReturns | null => (inRupees && c.symbol !== NIFTY ? c.row.inr : c.row.returns);
export function comparedYears(c: Compared, inRupees: boolean): Map<number, number | null> {
  const pick = inRupees && c.symbol !== NIFTY ? 2 : 1;
  return new Map((c.row.years ?? []).map((y) => [y[0], y[pick]]));
}
