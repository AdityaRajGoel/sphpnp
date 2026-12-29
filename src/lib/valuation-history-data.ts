/** The reads behind "Its price to earnings over time". */
import { supabase } from "@/integrations/supabase/client";
import { demergedOn } from "@/lib/demergers";
import { istToday } from "@/lib/market-data";
import { epsQuarters, type Close, type Quarter } from "@/lib/valuation-history";

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;

/** Five years of weekly closes. fetch-stock-chart must know the range; until then it answers with daily bars. */
const LONG_RANGE = "5yw";
/** The quarterly results held begin here, so no older action can touch them. */
const ACTIONS_SINCE = "2023-07-01";

export type ValuationFilings = {
  quarters: Quarter[];
  actions: { ex_date: string; description: string }[];
  /** Prices before this day belong to a company that has since been split in two. */
  pricesFrom: string;
  source: string;
};

type GridRow = { period_ends: (string | null)[]; rows: { label: string; values: (number | null)[] }[]; fetched_at: string; source: string | null };

const SOURCES: Record<string, string> = { screener_in: "screener.in", indianapi: "IndianAPI" };

export async function loadValuationFilings(symbol: string): Promise<ValuationFilings | null> {
  const [grid, dates, actions] = await Promise.all([
    table("stock_statements").select("period_ends,rows,fetched_at,source").eq("symbol", symbol).eq("statement", "quarter_results").limit(1),
    table("stock_result_dates").select("period_end,filed_at").eq("symbol", symbol).order("period_end", { ascending: false }).limit(40),
    table("fundamentals_corporate_actions").select("ex_date,description").eq("symbol", symbol).gte("ex_date", ACTIONS_SINCE).order("ex_date").limit(200),
  ]);
  const failure = grid.error ?? dates.error ?? actions.error;
  if (failure) throw new Error(failure.message);
  const row = (grid.data as unknown as GridRow[] | null)?.[0];
  if (!row) return null;
  // An announced split has not happened to the price yet, so it must not touch the earnings either.
  const acted = ((actions.data ?? []) as unknown as ValuationFilings["actions"]).filter((a) => a.ex_date <= istToday());
  return {
    quarters: epsQuarters(row, (dates.data ?? []) as unknown as { period_end: string; filed_at: string }[], acted, row.fetched_at.slice(0, 10)),
    actions: acted,
    pricesFrom: demergedOn(acted, istToday()),
    source: SOURCES[row.source ?? ""] ?? "company filings",
  };
}

const FRIDAY_MS = 4 * 86_400_000;
const IST_MS = 5.5 * 3_600_000;

/** Weekly closes already on today's share count, or [] when the long range is not there. */
export async function loadLongCloses(symbol: string, today: string): Promise<Close[]> {
  const { data, error } = await supabase.functions.invoke("fetch-stock-chart", { body: { symbol, range: LONG_RANGE } });
  if (error || !data?.success || data.interval !== "1wk") return [];
  return ((data.dataPoints ?? []) as { t: number; c: number }[]).map((p) => {
    // A weekly bar is stamped on its Monday and closes on its Friday.
    const friday = new Date(p.t + IST_MS + FRIDAY_MS).toISOString().slice(0, 10);
    return { date: friday < today ? friday : today, close: p.c };
  });
}
