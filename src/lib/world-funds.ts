/** The exchange-traded funds of /global-markets/etfs: what is stored about each and how it reads. sync-world writes it. */
import { supabase } from "@/integrations/supabase/client";
import type { Figure } from "@/components/world/Figures";
import { shortDate } from "@/lib/market-data";
import { instrumentPath } from "@/lib/market-pages";
import { bigDollars, plain, type Fund } from "@/lib/world-instruments";

export type FundRow = { symbol: string; name: string; fund: Fund };

/** The funds that have been read so far, in the order asked for. */
export async function getFundRows(symbols: string[]): Promise<FundRow[]> {
  const { data, error } = await supabase.from("world_instruments" as never).select("symbol,name,fund:extra->fund").in("symbol", symbols);
  if (error) throw new Error(error.message);
  const found = new Map(((data ?? []) as unknown as (Omit<FundRow, "fund"> & { fund: Fund | null })[]).map((r) => [r.symbol, r]));
  return symbols.flatMap((s) => { const row = found.get(s); return row?.fund ? [{ ...row, fund: row.fund }] : []; });
}

export type FundSort = "cost" | "assets" | "yield" | "since";
/** Each column opens on the end a reader looks for: the cheapest, the largest, the highest, the oldest. */
export const FUND_SORTS: { key: FundSort; label: string; title: string; order: "ascending" | "descending" }[] = [
  { key: "cost", label: "Cost a year", title: "Share of the money invested that the fund takes each year", order: "ascending" },
  { key: "assets", label: "Size", title: "Money in the fund, in US dollars", order: "descending" },
  { key: "yield", label: "Yield", title: "Paid out over the past year against the price", order: "descending" },
  { key: "since", label: "Started", title: "The day the fund opened", order: "ascending" },
];
const VALUE: Record<FundSort, (f: Fund) => number | null> = {
  cost: (f) => f.cost, assets: (f) => f.assets, yield: (f) => f.yield_pct, since: (f) => (f.since ? Date.parse(f.since) : null),
};
/** Sorted by a column, with funds that lack the figure last. */
export function sortFunds(rows: FundRow[], by: FundSort): FundRow[] {
  const up = FUND_SORTS.find((s) => s.key === by)!.order === "ascending" ? 1 : -1;
  const value = VALUE[by];
  return [...rows].sort((a, b) => {
    const [x, y] = [value(a.fund), value(b.fund)];
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return (x - y) * up;
  });
}

/** What a fund's cost comes to on a lakh of rupees, which is easier to picture than 0.09%. */
export const costOnLakh = (cost: number): string => `₹${Math.round(cost * 1000).toLocaleString("en-IN")}`;

export function fundFigures(fund: Fund): Figure[] {
  return [
    { label: "Cost a year", value: plain(fund.cost, "%", 2), note: fund.cost === null ? undefined : `${costOnLakh(fund.cost)} on every ₹1 lakh` },
    { label: "Money in the fund", value: bigDollars(fund.assets), note: "Every share class together" },
    { label: "Yield", value: plain(fund.yield_pct, "%", 2), note: "Paid out over the past year" },
    { label: "Price to earnings (P/E)", value: plain(fund.pe), note: "Of the companies it holds" },
    { label: "Run by", value: fund.family },
    { label: "Kind", value: fund.category, note: "Yahoo's grouping" },
    { label: "Started", value: fund.since ? shortDate(fund.since) : null },
  ];
}

/** A holding's page, from the symbol alone: an Indian share's, or a foreign company's that the catalog names. */
export function holdingPath(symbol: string): string | null {
  const indian = /^(.+)\.(?:NS|BO)$/.exec(symbol);
  return indian ? `/stock/${encodeURIComponent(indian[1])}` : instrumentPath(symbol);
}
