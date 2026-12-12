import { supabase } from "@/integrations/supabase/client";

/** Promoter shares pledged, as a percentage of the promoters' own holding, at each filing. */
export type PledgePoint = { date: string; pct: number };

export const PLEDGE_POINTS = 8;
const MIN_POINTS = 2;

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;

/** Oldest first, one point per date, numbers only: what the line is drawn from. */
export function pledgeSeries(rows: { date: string | null; pct: number | null }[]): PledgePoint[] {
  const byDate = new Map<string, number>();
  for (const r of rows) if (r.date && typeof r.pct === "number" && Number.isFinite(r.pct)) byDate.set(r.date, r.pct);
  return [...byDate].map(([date, pct]) => ({ date, pct })).sort((a, b) => a.date.localeCompare(b.date)).slice(-PLEDGE_POINTS);
}

/**
 * The last eight shareholding filings' pledge figure. The company's own filing (the XBRL shareholding
 * pattern) is the source; NSE's separate pledge feed is the fallback for a stock whose filings carry
 * fewer than two points.
 */
export async function loadPledgeTrend(symbol: string): Promise<PledgePoint[]> {
  const filings = await table("nse_shareholding_filings").select("quarter_end,promoter_pledged_pct").eq("symbol", symbol)
    .not("promoter_pledged_pct", "is", null).order("quarter_end", { ascending: false }).limit(PLEDGE_POINTS);
  if (filings.error) throw new Error(filings.error.message);
  const main = pledgeSeries(((filings.data ?? []) as unknown as { quarter_end: string; promoter_pledged_pct: number }[]).map((r) => ({ date: r.quarter_end, pct: r.promoter_pledged_pct })));
  if (main.length >= MIN_POINTS) return main;
  const feed = await table("pledge_snapshots").select("shp_date,pledged_pct_of_promoter").eq("symbol", symbol)
    .not("pledged_pct_of_promoter", "is", null).order("shp_date", { ascending: false }).limit(PLEDGE_POINTS);
  if (feed.error) throw new Error(feed.error.message);
  const fallback = pledgeSeries(((feed.data ?? []) as unknown as { shp_date: string; pledged_pct_of_promoter: number }[]).map((r) => ({ date: r.shp_date, pct: r.pledged_pct_of_promoter })));
  return fallback.length > main.length ? fallback : main;
}

/** "9.8% in Sep 2026, up from 6.1% in Dec 2025": the change in words, with no judgement attached. */
export function pledgeSentence(points: PledgePoint[], monthLabel: (d: string) => string): string | null {
  if (points.length < MIN_POINTS) return null;
  const first = points[0];
  const last = points[points.length - 1];
  if (points.every((p) => p.pct === 0)) return `No promoter shares were pledged in any of the last ${points.length} filings.`;
  const word = last.pct > first.pct ? "up from" : last.pct < first.pct ? "down from" : "unchanged from";
  return `${last.pct.toFixed(1)}% in ${monthLabel(last.date)}, ${word} ${first.pct.toFixed(1)}% in ${monthLabel(first.date)}.`;
}
