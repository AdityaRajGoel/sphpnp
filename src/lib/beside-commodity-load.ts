/** The reads behind BesideCommodity and the correlation column on a commodity's page. */
import { supabase } from "@/integrations/supabase/client";
import type { CorporateAction } from "@/hooks/useStockFundamentals";
import { globalHistory, istToday } from "@/lib/market-data";
import { commodityFor, compareWithCommodity, correlationWith, sharedWeeks, type Close, type Commodity, type Comparison, type Correlation } from "@/lib/beside-commodity";
import { demergedOn } from "@/lib/demergers";
import { loadCorporateActions, loadEodHistory, type EodBar } from "@/lib/lite-stock";
import { allPages } from "../../supabase/functions/_shared/paging";
import { onTodaysShares } from "../../supabase/functions/_shared/price-adjust";

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
const since = () => new Date(Date.now() - 372 * 86_400_000).toISOString().slice(0, 10);
const closes = (rows: { trade_date: string; close: number }[]): Close[] => rows.map((r) => ({ date: r.trade_date, close: Number(r.close) }));
/** Closes on today's share count, from the day the company took its present form. */
const onToday = (bars: EodBar[], actions: CorporateAction[]) => {
  const from = demergedOn(actions, istToday());
  return closes(onTodaysShares(bars, actions)).filter((c) => c.date >= from);
};

export async function loadBeside(symbol: string): Promise<{ commodity: Commodity; comparison: Comparison } | null> {
  const { data, error } = await table("company_profiles").select("sub_industry").eq("symbol", symbol).limit(1);
  if (error) throw new Error(error.message);
  const commodity = commodityFor((data as unknown as { sub_industry: string | null }[] | null)?.[0]?.sub_industry);
  if (!commodity) return null;
  const [bars, actions, prices, dollar] = await Promise.all([
    loadEodHistory(symbol), loadCorporateActions(symbol), globalHistory(commodity.ticker, since()), globalHistory("USDINR.FOREX", since()),
  ]);
  const comparison = compareWithCommodity(onToday(bars, actions), closes(prices), closes(dollar));
  return comparison && { commodity, comparison };
}

type EodRow = EodBar & { symbol: string };

/** The same correlation for several companies at once: one paged read of their bars, one of their actions. */
export async function loadLineCorrelations(symbols: string[], commodity: Commodity): Promise<Record<string, Correlation>> {
  const [bars, actions, prices] = await Promise.all([
    allPages<EodRow>((from, to) => table("eq_eod").select("symbol,trade_date,open,high,low,close,prev_close,volume")
      .in("symbol", symbols).eq("exchange", "NSE").gte("trade_date", since()).order("symbol").order("trade_date").order("series").range(from, to) as never),
    allPages<CorporateAction & { symbol: string }>((from, to) => table("fundamentals_corporate_actions").select("symbol,ex_date,record_date,action_type,value,description")
      .in("symbol", symbols).gte("ex_date", since()).order("symbol").order("ex_date").order("description").range(from, to) as never),
    globalHistory(commodity.ticker, since()),
  ]);
  const price = closes(prices);
  return Object.fromEntries(symbols.flatMap((symbol): [string, Correlation][] => {
    const own = bars.filter((b) => b.symbol === symbol).map((b) => ({ ...b, open: b.open === null ? null : Number(b.open), close: Number(b.close) }));
    const link = correlationWith(sharedWeeks([onToday(own, actions.filter((a) => a.symbol === symbol)), price]), 1);
    return link ? [[symbol, link]] : [];
  }));
}
