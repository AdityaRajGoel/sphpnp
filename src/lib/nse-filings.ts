import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";

/**
 * Reads for the NSE disclosures sync-market-data stores (migration 20261211130000):
 * SEBI takeover-code Reg 29 filings, credit ratings, announcements with their symbol,
 * and the ETF board. Shapes mirror supabase/functions/_shared/{nse-filings,nse-etf}.ts.
 */

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;

async function rows<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

export type SastFiling = {
  application_no: string; acquirer_name: string; symbol: string; side: "acquisition" | "sale" | "both" | "other";
  mode: string | null; shares_acquired: number | null; shares_sold: number | null; shares_after: number | null;
  pct_acquired: number | null; pct_sold: number | null; pct_after: number | null; promoter: boolean;
  txn_from: string | null; txn_to: string | null; disclosed_at: string | null; attachment_url: string | null;
};
export type CreditRatingRow = {
  app_id: string; isin: string; company: string; agency: string | null; rating: string; outlook: string | null; action: string;
  rating_date: string | null; prev_rating: string | null; xbrl_url: string | null;
};
export type SymbolAnnouncement = { attachment_url: string; subject: string | null; detail: string | null; published_at: string | null };
export type StockFilings = { sast: SastFiling[]; ratings: CreditRatingRow[]; announcements: SymbolAnnouncement[] };
export type EtfBoardRow = {
  symbol: string; underlying: string | null; price: number; change_pct: number | null; nav: number | null; premium_pct: number | null;
  volume: number | null; value: number | null; change_30d_pct: number | null; change_1y_pct: number | null; nav_date: string | null; as_of: string | null;
};

const SAST_COLUMNS = "application_no,acquirer_name,symbol,side,mode,shares_acquired,shares_sold,shares_after,pct_acquired,pct_sold,pct_after,promoter,txn_from,txn_to,disclosed_at,attachment_url";
const RATING_COLUMNS = "app_id,isin,company,agency,rating,outlook,action,rating_date,prev_rating,xbrl_url";
const PER_LIST = 12;

/** Reg 29 filings, credit ratings and exchange announcements filed against one NSE symbol, newest first. */
export async function fetchStockFilings(symbol: string): Promise<StockFilings> {
  const [sast, ratings, announcements] = await Promise.all([
    rows<SastFiling>(table("nse_sast_disclosures").select(SAST_COLUMNS).eq("symbol", symbol).order("disclosed_at", { ascending: false }).limit(PER_LIST)),
    rows<CreditRatingRow>(table("nse_credit_ratings").select(RATING_COLUMNS).eq("symbol", symbol).order("rating_date", { ascending: false }).limit(PER_LIST)),
    rows<SymbolAnnouncement>(table("nse_announcements").select("attachment_url,subject,detail,published_at").eq("symbol", symbol).order("published_at", { ascending: false }).limit(PER_LIST)),
  ]);
  return { sast, ratings, announcements };
}

export const SIDE_LABEL: Record<SastFiling["side"], string> = { acquisition: "Acquired", sale: "Sold", both: "Bought and sold", other: "Other" };

/** The shares a filing moved: acquired, sold, or the larger side of a both. */
export function sastQuantity(f: Pick<SastFiling, "side" | "shares_acquired" | "shares_sold">): number | null {
  if (f.side === "sale") return f.shares_sold;
  if (f.side === "acquisition") return f.shares_acquired;
  return f.shares_acquired ?? f.shares_sold;
}

/** Every ETF on NSE's board. */
export function fetchEtfs(): Promise<EtfBoardRow[]> {
  return allPages<EtfBoardRow>((from, to) =>
    table("nse_etfs").select("symbol,underlying,price,change_pct,nav,premium_pct,volume,value,change_30d_pct,change_1y_pct,nav_date,as_of").order("symbol").range(from, to) as never);
}

export type EtfSort = "value" | "premium" | "discount" | "change_1y" | "symbol";
export const ETF_SORTS: { id: EtfSort; label: string }[] = [
  { id: "value", label: "Most traded" }, { id: "discount", label: "Largest discount" }, { id: "premium", label: "Largest premium" },
  { id: "change_1y", label: "1-year change" }, { id: "symbol", label: "A to Z" },
];

/** Filtered by symbol or underlying text, sorted; funds without the sort's figure go last. */
export function arrangeEtfs(all: EtfBoardRow[], query: string, sort: EtfSort): EtfBoardRow[] {
  const q = query.trim().toLowerCase();
  const kept = q ? all.filter((e) => e.symbol.toLowerCase().includes(q) || (e.underlying ?? "").toLowerCase().includes(q)) : [...all];
  const key: Record<EtfSort, (e: EtfBoardRow) => number | null> = {
    value: (e) => e.value, premium: (e) => e.premium_pct, discount: (e) => (e.premium_pct === null ? null : -e.premium_pct),
    change_1y: (e) => e.change_1y_pct, symbol: () => 0,
  };
  if (sort === "symbol") return kept.sort((a, b) => a.symbol.localeCompare(b.symbol));
  return kept.sort((a, b) => (key[sort](b) ?? -Infinity) - (key[sort](a) ?? -Infinity));
}
