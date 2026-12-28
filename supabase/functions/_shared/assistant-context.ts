// Reads what the site-wide assistant answers from: the market's latest figures, the stock whose
// page is open, and whatever the question itself names (assistant-lookup.ts).
// Every query is optional context: one that fails or is slow drops out.

import { ORPHAN_AFTER_MS } from "./ipo-status.ts";
import { fetchCompanyRecord, formatCompanyRecord } from "./company-record.ts";
import { lookUp, readRows } from "./assistant-lookup.ts";
import { formatAssistantContext, symbolFromRoute, type AssistantData, type ChatTurn, type SiteLink } from "./chat-assist.ts";

// deno-lint-ignore no-explicit-any
type Sb = any;

const rows = readRows;

export async function fetchAssistantData(sb: Sb, route: string): Promise<AssistantData> {
  const symbol = symbolFromRoute(route);
  // An undated issue no source has reported for days is not open or upcoming (isOrphanIpo).
  const reportedSince = new Date(Date.now() - ORPHAN_AFTER_MS).toISOString();
  const [indices, flows, ipos, repo, cpi, stock, companyRecord] = await Promise.all([
    rows<AssistantData["indices"][number]>(sb.from("index_valuation_daily").select("index_name,trade_date,close,change_pct").in("index_name", ["Nifty 50", "Nifty Bank"]).order("trade_date", { ascending: false }).limit(4)),
    rows<AssistantData["flows"][number]>(sb.from("market_flows").select("activity_date,category,buy_cr,sell_cr").in("category", ["fii_cash", "dii_cash"]).order("activity_date", { ascending: false }).limit(4)),
    rows<AssistantData["ipos"][number]>(sb.from("ipos").select("name,board,status,price_band_min,price_band_max,lot_size,open_date,close_date,listing_date").in("status", ["open", "upcoming"]).or(`open_date.not.is.null,data_as_of.gt.${reportedSince}`).order("open_date", { ascending: true, nullsFirst: false }).limit(8)),
    rows<NonNullable<AssistantData["repoRate"]>>(sb.from("rbi_policy_rates").select("repo_rate,effective_date").order("effective_date", { ascending: false }).limit(1)),
    rows<NonNullable<AssistantData["cpi"]>>(sb.from("macro_monthly").select("period,change_pct").eq("series", "CPI (Combined)").order("period", { ascending: false }).limit(1)),
    symbol
      ? rows<NonNullable<AssistantData["stock"]>>(sb.from("stock_lite_metrics").select("symbol,trade_date,close,change_pct,high_52,low_52,pe,market_cap_cr").eq("symbol", symbol).order("trade_date", { ascending: false }).limit(1))
      : Promise.resolve([]),
    symbol ? fetchCompanyRecord(sb, symbol).then(formatCompanyRecord).catch(() => "") : Promise.resolve(""),
  ]);
  return { indices, flows, ipos, repoRate: repo[0] ?? null, cpi: cpi[0] ?? null, stock: stock[0] ?? null, companyRecord };
}

/** Everything the assistant is told before it answers, and the pages of this site that hold more. */
export async function buildAssistantContext(sb: Sb, route: string, question: string, history: readonly ChatTurn[]): Promise<{ context: string; links: SiteLink[] }> {
  const [data, found] = await Promise.all([fetchAssistantData(sb, route), lookUp(sb, question, history, route)]);
  return { context: formatAssistantContext({ ...data, asked: found.facts }, route), links: found.links };
}
