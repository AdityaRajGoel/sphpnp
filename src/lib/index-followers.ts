import { supabase } from "@/integrations/supabase/client";
import { onePerFund, type FundRow } from "@/lib/fund-page";
import { INDEX_NAMES } from "@/lib/market-lists";
import { cleanFundName } from "@/lib/mutual-funds";
import { allPages } from "../../supabase/functions/_shared/paging";

/** Which ETFs and index funds follow an index. Matched on the whole name only: "Nifty 50" is not "Nifty 500". */

/** AMFI's categories that can follow a share index. Debt and hybrid index funds follow none of ours. */
export const INDEX_FUND_CATEGORIES = ["Index funds", "Equity index funds"];
const STOCK_LIMIT = 6;
const PER_INDEX = 2;

const key = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]/g, "");
const BY_KEY = new Map(INDEX_NAMES.map((n) => [key(n), n]));

/** The index an ETF's `tracks` names, among the indices with a page. */
export const indexForTracks = (tracks: string | null): string | null => (tracks ? BY_KEY.get(key(tracks)) ?? null : null);

type Tracking = { symbol: string; tracks: string | null; value: number | null };
const mostTraded = <T extends Tracking>(a: T, b: T) => (b.value ?? -1) - (a.value ?? -1) || a.symbol.localeCompare(b.symbol);

export const etfsOnIndex = <T extends Tracking>(etfs: readonly T[], indexName: string): T[] =>
  etfs.filter((e) => indexForTracks(e.tracks) === indexName).sort(mostTraded);

/** Words a scheme name carries beside its index. */
const FILLER = new Set(["index", "fund", "plan", "direct", "regular", "growth", "option", "mf", "nse"]);
/** Brands a fund house uses that its AMFI name does not. */
const BRAND_ALSO: Record<string, string[]> = { "Franklin Templeton Mutual Fund": ["india"] };

/** "HDFC NIFTY50 Index Fund" -> hdfc nifty 50 index fund. */
const words = (text: string): string[] =>
  text.toLowerCase().replace(/([a-z])(\d)/g, "$1 $2").replace(/(\d)([a-z])/g, "$1 $2").split(/[^a-z0-9&]+/).filter((w) => w && w !== "&");
const INDEX_BY_WORDS = new Map(INDEX_NAMES.map((n) => [words(n).join(" "), n]));

/**
 * The index a fund's name says it follows, or null when anything is left over after the fund
 * house, the index and the filler words: an "Equal Weight" or a "Value 50" is another index.
 */
export function indexOfFundName(schemeName: string, amc: string | null): string | null {
  const brand = new Set([...words(amc ?? ""), ...words((BRAND_ALSO[amc ?? ""] ?? []).join(" "))].filter((w) => w !== "mutual" && w !== "fund"));
  const all = words(cleanFundName(schemeName));
  let start = 0;
  while (start < all.length && brand.has(all[start])) start++;
  return INDEX_BY_WORDS.get(all.slice(start).filter((w) => !FILLER.has(w)).join(" ")) ?? null;
}

/** Each index fund on an index once, by name. A listed ETF is left to the ETF list. */
export function fundsOnIndex(rows: readonly FundRow[], indexName: string): FundRow[] {
  const open = rows.filter((r) => !r.nse_symbol && INDEX_FUND_CATEGORIES.includes(r.fund_category));
  return onePerFund(open)
    .filter((f) => indexOfFundName(f.scheme_name, f.amc) === indexName)
    .sort((a, b) => cleanFundName(a.scheme_name).localeCompare(cleanFundName(b.scheme_name)));
}

/** How many companies an index holds, as its own name says; a sector index has a few dozen and carries no number. */
const membersOf = (indexName: string): number => (indexName === "NIFTY TOTAL MARKET" ? 750 : Number(/\d+$/.exec(indexName)?.[0] ?? 0));

/** ETFs on the indices a company is in: sector indices first, then from narrow to broad, the two most traded of each. */
export function stockEtfs<T extends Tracking>(indices: readonly string[], etfs: readonly T[]): { etf: T; index: string }[] {
  return [...indices]
    .sort((a, b) => membersOf(a) - membersOf(b) || a.localeCompare(b))
    .flatMap((index) => etfsOnIndex(etfs, index).slice(0, PER_INDEX).map((etf) => ({ etf, index })))
    .slice(0, STOCK_LIMIT);
}

export async function loadIndexFunds(): Promise<FundRow[]> {
  const table = supabase.from("mf_schemes" as never) as ReturnType<typeof supabase.from>;
  return allPages<FundRow>((from, to) =>
    table.select("scheme_code,scheme_name,slug,amc,fund_group,fund_category,plan,nse_symbol,nav_date")
      .eq("fund_group", "Index funds & ETFs").in("fund_category", INDEX_FUND_CATEGORIES).order("scheme_code").range(from, to) as unknown as PromiseLike<{ data: FundRow[] | null; error: { message: string } | null }>);
}
