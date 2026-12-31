import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";
import { latestFoSnapshots, istToday, type Deal, type FoSnapshot } from "@/lib/market-data";
import { insiderBoard, recentInsiderTrades, type InsiderNet } from "@/lib/insider-board";
import { fetchWeekEvents, type CalendarItem } from "@/lib/results-calendar";
import { fetchSurveillance, stageRank, type SurveillanceRow } from "@/lib/surveillance";
import { fixed, MAX_ROWS, monthYear, newest, signed, STALE_MS } from "@/lib/screens-shared";
import { fetchStreaks, STREAK_RULE_NOTE, STREAK_SCREEN_QUARTERS, streakRows, type Direction, type HolderGroup } from "@/lib/holding-streaks";
import { DIVIDEND_YEARS, loadDividendRuns, loadHighsOnMoreTrading, loadOrdersAboveSales, loadPromoterBuys, loadResultRuns, PROMOTER_DAYS, RESULT_QUARTERS, TRADED_MIN_CR } from "@/lib/screens-joined";

/**
 * /screens: named lists of disclosed events and metric thresholds. Each screen
 * is a rule stated in words, applied to a table we already hold, and shown
 * as-is: no ranking of "best", no recommendation. Rule helpers are pure and
 * exported for tests; loaders read with anon access only.
 */

export type ScreenRow = { symbol: string; name: string | null; metric: number | null; display: string; detail?: string };
export type ScreenResult = { rows: ScreenRow[]; asOf: string | null };
export type ScreenGroup = "Ownership" | "Price and volume" | "Results, orders and dividends" | "Disclosures" | "Derivatives and surveillance";
export type ScreenDef = {
  id: string; title: string;
  /** In the words people search with, where the heading differs. */
  seoTitle?: string; group: ScreenGroup;
  /** The exact rule, in words. */
  rule: string;
  source: string;
  /** What the row's number is, as a column heading. */
  metricLabel: string;
  /** An existing page with more on the same data. */
  related?: { to: string; label: string };
  load: (qc: QueryClient) => Promise<ScreenResult>;
};

export { MAX_ROWS };

// Thresholds, named so the rule text and the code cannot drift apart.
export const PROMOTER_MOVE_PTS = 0.25;
export const HOLDING_MOVE_PTS = 1;
export const PLEDGE_RISE_PTS = 1;
export const DELIVERY_GAP_PTS = 10;
export const DELIVERY_MIN_VOLUME = 50_000;
export const NEAR_LOW_PCT = 5;
export const OI_CHANGE_PCT = 10;
export const VOLUME_MULTIPLE = 5;
export const VOLUME_MIN_CR = 1;
export const ASM_MIN_STAGE = 3;

const num = (v: unknown): number | null => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const byMetricDesc = (a: ScreenRow, b: ScreenRow) => (b.metric ?? 0) - (a.metric ?? 0) || a.symbol.localeCompare(b.symbol);
const cap = (rows: ScreenRow[]) => rows.slice(0, MAX_ROWS);

// ---------------------------------------------------------------------------
// Ownership: pledge_snapshots (one row per company per quarterly filing)
// ---------------------------------------------------------------------------

export type PledgeRow = { company: string; symbol: string | null; shp_date: string; promoter_pct: number | null; pledged_pct_of_promoter: number | null };
export type QuarterChange = { symbol: string; name: string; from: number; to: number; delta: number; asOf: string };

/** Per symbol: the latest filing's value against the one before it. Symbols with a single filing, or a null on either side, are left out. */
export function quarterChanges(rows: PledgeRow[], field: "promoter_pct" | "pledged_pct_of_promoter"): QuarterChange[] {
  const bySymbol = new Map<string, PledgeRow[]>();
  for (const r of rows) if (r.symbol) bySymbol.set(r.symbol, [...(bySymbol.get(r.symbol) ?? []), r]);
  const out: QuarterChange[] = [];
  for (const [symbol, list] of bySymbol) {
    const [latest, prev] = [...list].sort((a, b) => b.shp_date.localeCompare(a.shp_date));
    const [to, from] = [num(latest?.[field]), num(prev?.[field])];
    if (!prev || to === null || from === null) continue;
    out.push({ symbol, name: latest.company, from, to, delta: Math.round((to - from) * 100) / 100, asOf: latest.shp_date });
  }
  return out;
}

const changeRows = (c: QuarterChange[], pick: (x: QuarterChange) => boolean, dir: 1 | -1): ScreenRow[] =>
  cap(c.filter(pick).sort((a, b) => dir * (b.delta - a.delta) || a.symbol.localeCompare(b.symbol))
    .map((x) => ({ symbol: x.symbol, name: x.name, metric: x.delta, display: signed(x.delta, " pts"), detail: `${fixed(x.from)}% to ${fixed(x.to)}%` })));

export const promoterUp = (c: QuarterChange[]) => changeRows(c, (x) => x.delta >= PROMOTER_MOVE_PTS, 1);
export const promoterDown = (c: QuarterChange[]) => changeRows(c, (x) => x.delta <= -PROMOTER_MOVE_PTS, -1);
export const pledgeUp = (c: QuarterChange[]) => changeRows(c, (x) => x.delta >= PLEDGE_RISE_PTS, 1);

async function fetchPledge(): Promise<PledgeRow[]> {
  const since = new Date(Date.now() - 200 * 86_400_000).toISOString().slice(0, 10);
  return allPages<PledgeRow>((a, b) =>
    (supabase.from("pledge_snapshots" as never) as ReturnType<typeof supabase.from>)
      .select("company,symbol,shp_date,promoter_pct,pledged_pct_of_promoter").gte("shp_date", since).not("symbol", "is", null).order("company").order("shp_date").range(a, b) as unknown as PromiseLike<{ data: PledgeRow[] | null; error: { message: string } | null }>,
  );
}
const pledgeChanges = (qc: QueryClient, field: "promoter_pct" | "pledged_pct_of_promoter") =>
  qc.fetchQuery({ queryKey: ["screens", "pledge"], queryFn: fetchPledge, staleTime: STALE_MS }).then((rows) => quarterChanges(rows, field));
const quarterAsOf = (c: QuarterChange[]) => c.map((x) => x.asOf).sort().at(-1) ?? null;

// ---------------------------------------------------------------------------
// Ownership: institution_holding_changes (FII and DII holding, latest quarter end against the one before)
// ---------------------------------------------------------------------------

export type Institution = "FII" | "DII";
export type HoldingChange = { symbol: string; company_name: string | null; category: Institution; quarter_end: string; pct: number; before_pct: number; change: number };

// Companies file over several weeks, so a list can hold two quarters at once: each row says which.
const holdingRows = (rows: HoldingChange[], who: Institution, dir: 1 | -1): ScreenRow[] =>
  cap(rows.filter((r) => r.category === who && dir * r.change >= HOLDING_MOVE_PTS).sort((a, b) => dir * (b.change - a.change) || a.symbol.localeCompare(b.symbol))
    .map((r) => ({ symbol: r.symbol, name: r.company_name, metric: r.change, display: signed(r.change, " pts"), detail: `${fixed(r.before_pct)}% to ${fixed(r.pct)}%, quarter to ${monthYear(r.quarter_end)}` })));

export const holdingUp = (rows: HoldingChange[], who: Institution) => holdingRows(rows, who, 1);
export const holdingDown = (rows: HoldingChange[], who: Institution) => holdingRows(rows, who, -1);

async function fetchHoldingChanges(): Promise<HoldingChange[]> {
  return allPages<HoldingChange>((a, b) =>
    (supabase.from("institution_holding_changes" as never) as ReturnType<typeof supabase.from>)
      .select("symbol,company_name,category,quarter_end,pct,before_pct,change").or(`change.gte.${HOLDING_MOVE_PTS},change.lte.-${HOLDING_MOVE_PTS}`)
      .order("symbol").order("category").range(a, b) as unknown as PromiseLike<{ data: HoldingChange[] | null; error: { message: string } | null }>,
  );
}

const INSTITUTIONS: Record<Institution, string> = { FII: "Foreign institutions' (FII)", DII: "Domestic institutions' (DII)" };

/** What the four FII and DII screens share. Their ids and titles stay in the registry, where the page builder reads them. */
const holdingScreen = (who: Institution, dir: 1 | -1): Omit<ScreenDef, "id" | "title" | "seoTitle"> => ({
  group: "Ownership", metricLabel: "Change", source: "Quarterly shareholding filings, via screener.in",
  rule: `${INSTITUTIONS[who]} shareholding at the latest quarter end is at least ${HOLDING_MOVE_PTS} percentage point ${dir === 1 ? "higher" : "lower"} than at the quarter end before.`,
  related: { to: "/fii-dii-data", label: "FII and DII data" },
  load: async (qc) => {
    const rows = await qc.fetchQuery({ queryKey: ["screens", "institutions"], queryFn: fetchHoldingChanges, staleTime: STALE_MS });
    return { rows: holdingRows(rows, who, dir), asOf: rows.map((r) => r.quarter_end).sort().at(-1) ?? null };
  },
});

// ---------------------------------------------------------------------------
// Ownership: holding_streaks (quarter ends in a row)
// ---------------------------------------------------------------------------

const HOLDERS: Record<HolderGroup, string> = { Promoter: "Promoter", FII: "Foreign institutions' (FII)", DII: "Domestic institutions' (DII)" };

const streakScreen = (who: HolderGroup, direction: Direction): Omit<ScreenDef, "id" | "title" | "seoTitle"> => ({
  group: "Ownership", metricLabel: "Change", source: "Quarterly shareholding filings, via screener.in",
  rule: `${HOLDERS[who]} shareholding ${direction === "up" ? "rose" : "fell"} at each of the last ${STREAK_SCREEN_QUARTERS} quarter ends or more. ${STREAK_RULE_NOTE}`,
  load: async (qc) => {
    const rows = await qc.fetchQuery({ queryKey: ["screens", "streaks"], queryFn: fetchStreaks, staleTime: STALE_MS });
    return { rows: streakRows(rows, who, direction), asOf: newest(rows.map((r) => r.quarter_end)) };
  },
});

// ---------------------------------------------------------------------------
// Price and volume: stock_lite_metrics (latest close of every NSE equity) + stock_price_analytics_latest
// ---------------------------------------------------------------------------

export type LiteRow = { symbol: string; trade_date: string; close: number | null; change_pct: number | null; volume: number | null; deliv_per: number | null; high_52: number | null; low_52: number | null; market_cap_cr: number | null };
export type DeliveryAvg = { symbol: string; delivery_recent: number | null };

const bySize = (a: LiteRow, b: LiteRow) => (b.market_cap_cr ?? 0) - (a.market_cap_cr ?? 0) || a.symbol.localeCompare(b.symbol);

/** Close at or above the 52-week high, which the view widens to include the latest close. */
export function newHighs(rows: LiteRow[]): ScreenRow[] {
  return cap(rows.filter((r) => r.close !== null && r.high_52 !== null && r.close >= r.high_52).sort(bySize)
    .map((r) => ({ symbol: r.symbol, name: null, metric: r.close, display: `₹${fixed(r.close!)}`, detail: `Day ${signed(r.change_pct ?? 0, "%")}` })));
}

/** Close within NEAR_LOW_PCT above the 52-week low (or at it). */
export function nearLows(rows: LiteRow[]): ScreenRow[] {
  const above = (r: LiteRow) => ((r.close! - r.low_52!) / r.low_52!) * 100;
  return cap(rows.filter((r) => r.close !== null && r.low_52 !== null && r.low_52 > 0 && above(r) <= NEAR_LOW_PCT).sort(bySize)
    .map((r) => ({ symbol: r.symbol, name: null, metric: Math.round(above(r) * 100) / 100, display: `${fixed(above(r))}% above low`, detail: `Low ₹${fixed(r.low_52!)}, close ₹${fixed(r.close!)}` })));
}

/** Latest session's delivery % at least DELIVERY_GAP_PTS above the stock's 20-day average, on a volume of at least DELIVERY_MIN_VOLUME shares. */
export function deliverySpikes(rows: LiteRow[], avgs: DeliveryAvg[]): ScreenRow[] {
  const avg = new Map(avgs.map((a) => [a.symbol, a.delivery_recent]));
  return cap(rows.flatMap((r) => {
    const base = avg.get(r.symbol);
    if (r.deliv_per === null || base === null || base === undefined || (r.volume ?? 0) < DELIVERY_MIN_VOLUME) return [];
    const gap = Math.round((r.deliv_per - base) * 100) / 100;
    return gap >= DELIVERY_GAP_PTS ? [{ symbol: r.symbol, name: null, metric: gap, display: signed(gap, " pts"), detail: `${fixed(r.deliv_per, 1)}% against ${fixed(base, 1)}% average` }] : [];
  }).sort(byMetricDesc));
}

export type TradedValue = { symbol: string; name: string | null; trade_date: string; value_cr: number; average_cr: number; times: number };

/** Stocks that traded at least VOLUME_MULTIPLE times their usual value, and enough of it to mean something. */
export function volumeSpikes(rows: TradedValue[]): ScreenRow[] {
  return cap(rows.filter((r) => r.times >= VOLUME_MULTIPLE && r.value_cr >= VOLUME_MIN_CR)
    .map((r) => ({ symbol: r.symbol, name: r.name, metric: r.times, display: `${fixed(r.times, 1)}x`, detail: `₹${fixed(r.value_cr)} Cr traded, against ₹${fixed(r.average_cr)} Cr on average` }))
    .sort(byMetricDesc));
}

async function fetchTradedValues(): Promise<TradedValue[]> {
  const { data, error } = await (supabase.from("traded_value_ratios" as never) as ReturnType<typeof supabase.from>)
    .select("symbol,name,trade_date,value_cr,average_cr,times").gte("times", VOLUME_MULTIPLE).gte("value_cr", VOLUME_MIN_CR).order("times", { ascending: false }).limit(MAX_ROWS);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as TradedValue[];
}

async function fetchLite(): Promise<LiteRow[]> {
  return allPages<LiteRow>((a, b) =>
    (supabase.from("stock_lite_metrics" as never) as ReturnType<typeof supabase.from>)
      .select("symbol,trade_date,close,change_pct,volume,deliv_per,high_52,low_52,market_cap_cr").eq("series", "EQ").order("symbol").range(a, b) as unknown as PromiseLike<{ data: LiteRow[] | null; error: { message: string } | null }>,
  );
}
const lite = (qc: QueryClient) => qc.fetchQuery({ queryKey: ["screens", "lite"], queryFn: fetchLite, staleTime: STALE_MS });
const liteDate = (rows: LiteRow[]) => rows[0]?.trade_date ?? null;

async function fetchDeliveryAvgs(): Promise<DeliveryAvg[]> {
  return allPages<DeliveryAvg>((a, b) =>
    (supabase.from("stock_price_analytics_latest" as never) as ReturnType<typeof supabase.from>)
      .select("symbol,delivery_recent").order("symbol").range(a, b) as unknown as PromiseLike<{ data: DeliveryAvg[] | null; error: { message: string } | null }>,
  );
}

// ---------------------------------------------------------------------------
// Disclosures
// ---------------------------------------------------------------------------

const dealValue = (d: Deal) => (d.quantity && d.price ? (d.quantity * d.price) / 1e7 : null);

/** Bulk and block deals of the latest session that has any, largest value first. */
export function latestDeals(deals: Deal[]): { rows: ScreenRow[]; date: string | null } {
  const priced = deals.filter((d) => d.kind !== "short");
  const date = priced.map((d) => d.trade_date).sort().at(-1) ?? null;
  const rows = priced.filter((d) => d.trade_date === date && dealValue(d) !== null).map((d) => {
    const v = dealValue(d)!;
    return { symbol: d.symbol, name: d.company, metric: Math.round(v * 100) / 100, display: `₹${fixed(v)} Cr`, detail: `${d.kind === "bulk" ? "Bulk" : "Block"} ${d.side ?? ""} by ${d.client ?? "undisclosed client"}`.replace("  ", " ") };
  }).sort(byMetricDesc);
  return { rows: cap(rows), date };
}

/** Companies with net open-market insider purchases over the window (ESOPs, gifts and transfers are excluded by the board). */
export const insiderBuys = (nets: InsiderNet[]): ScreenRow[] =>
  cap(nets.map((n) => ({ symbol: n.symbol, name: null, metric: Math.round(n.net / 1e5) / 100, display: `₹${fixed(n.net / 1e7)} Cr`, detail: `${n.trades} trade${n.trades === 1 ? "" : "s"}${n.promoterNet > 0 ? ", incl. promoter" : ""}` })).sort(byMetricDesc));

/** One row per company with a results board meeting in the set, earliest date first. */
export function resultsRows(events: CalendarItem[]): ScreenRow[] {
  const seen = new Set<string>();
  return cap(events.filter((e) => e.types.includes("results")).sort((a, b) => a.event_date.localeCompare(b.event_date) || a.company.localeCompare(b.company))
    .flatMap((e) => {
      const key = e.symbol ?? e.company;
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ symbol: e.symbol ?? "", name: e.company, metric: Date.parse(`${e.event_date}T00:00:00Z`) / 86_400_000, display: new Date(`${e.event_date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }), detail: e.purpose }];
    }));
}

// ---------------------------------------------------------------------------
// Derivatives and surveillance
// ---------------------------------------------------------------------------

/** F&O underlyings whose near-month futures open interest changed by OI_CHANGE_PCT or more (up or down) on the day. */
export function oiChanges(snaps: FoSnapshot[]): ScreenRow[] {
  return cap(snaps.flatMap((s) => {
    const prev = s.fut_oi !== null && s.fut_oi_change !== null ? s.fut_oi - s.fut_oi_change : null;
    if (prev === null || prev <= 0) return [];
    const pct = Math.round(((s.fut_oi_change! / prev) * 100) * 100) / 100;
    return Math.abs(pct) >= OI_CHANGE_PCT ? [{ symbol: s.symbol, name: null, metric: pct, display: signed(pct, "%"), detail: `Open interest ${fixed(s.fut_oi!, 0)} contracts` }] : [];
  }).sort((a, b) => Math.abs(b.metric ?? 0) - Math.abs(a.metric ?? 0) || a.symbol.localeCompare(b.symbol)));
}

/** ASM rows at stage III or higher. Short-term ASM stops at II, so this is the long-term list. */
export const asmHighStages = (rows: SurveillanceRow[]): ScreenRow[] =>
  cap(rows.filter((r) => r.measure !== "gsm" && stageRank(r.stage) >= ASM_MIN_STAGE)
    .map((r) => ({ symbol: r.symbol, name: null, metric: stageRank(r.stage), display: `Stage ${r.stage}`, detail: r.detail }))
    .sort(byMetricDesc));

// ---------------------------------------------------------------------------
// The registry
// ---------------------------------------------------------------------------

const weekAgo = () => new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);

export const SCREENS: ScreenDef[] = [
  {
    id: "promoter-holding-up", title: "Promoter holding up this quarter", group: "Ownership", metricLabel: "Change", source: "Shareholding pattern filings (NSE)",
    rule: `Promoter shareholding in the latest quarterly filing is at least ${PROMOTER_MOVE_PTS} percentage points higher than in the previous quarter's.`,
    load: async (qc) => { const c = await pledgeChanges(qc, "promoter_pct"); return { rows: promoterUp(c), asOf: quarterAsOf(c) }; },
  },
  {
    id: "promoter-holding-down", title: "Promoter holding down this quarter", group: "Ownership", metricLabel: "Change", source: "Shareholding pattern filings (NSE)",
    rule: `Promoter shareholding in the latest quarterly filing is at least ${PROMOTER_MOVE_PTS} percentage points lower than in the previous quarter's.`,
    load: async (qc) => { const c = await pledgeChanges(qc, "promoter_pct"); return { rows: promoterDown(c), asOf: quarterAsOf(c) }; },
  },
  {
    id: "fii-holding-up", title: "FII holding up this quarter", seoTitle: "Stocks Where FII Holding Increased This Quarter",
    ...holdingScreen("FII", 1),
  },
  {
    id: "fii-holding-down", title: "FII holding down this quarter", seoTitle: "Stocks Where FII Holding Decreased This Quarter",
    ...holdingScreen("FII", -1),
  },
  {
    id: "dii-holding-up", title: "DII holding up this quarter", seoTitle: "Stocks Where DII Holding Increased This Quarter",
    ...holdingScreen("DII", 1),
  },
  {
    id: "dii-holding-down", title: "DII holding down this quarter", seoTitle: "Stocks Where DII Holding Decreased This Quarter",
    ...holdingScreen("DII", -1),
  },
  {
    id: "promoter-holding-up-streak", title: "Promoter holding up four quarters in a row",
    ...streakScreen("Promoter", "up"),
  },
  {
    id: "promoter-holding-down-streak", title: "Promoter holding down four quarters in a row",
    ...streakScreen("Promoter", "down"),
  },
  {
    id: "fii-holding-up-streak", title: "FII holding up four quarters in a row", seoTitle: "Stocks With FII Holding Up 4 Quarters in a Row",
    ...streakScreen("FII", "up"),
  },
  {
    id: "fii-holding-down-streak", title: "FII holding down four quarters in a row", seoTitle: "Stocks With FII Holding Down 4 Quarters in a Row",
    ...streakScreen("FII", "down"),
  },
  {
    id: "dii-holding-up-streak", title: "DII holding up four quarters in a row", seoTitle: "Stocks With DII Holding Up 4 Quarters in a Row",
    ...streakScreen("DII", "up"),
  },
  {
    id: "dii-holding-down-streak", title: "DII holding down four quarters in a row", seoTitle: "Stocks With DII Holding Down 4 Quarters in a Row",
    ...streakScreen("DII", "down"),
  },
  {
    id: "pledge-increased", title: "Pledge increased", group: "Ownership", metricLabel: "Change", source: "Promoter pledge disclosures (NSE)",
    rule: `The share of promoter holding that is pledged is at least ${PLEDGE_RISE_PTS} percentage point higher than in the previous quarter's filing.`,
    load: async (qc) => { const c = await pledgeChanges(qc, "pledged_pct_of_promoter"); return { rows: pledgeUp(c), asOf: quarterAsOf(c) }; },
  },
  {
    id: "delivery-above-average", title: "Delivery % above its 20-day average", group: "Price and volume", metricLabel: "Gap", source: "NSE bhavcopy, delivery positions",
    rule: `The latest session's delivery percentage is at least ${DELIVERY_GAP_PTS} points above the stock's 20-day average, on a volume of at least ${DELIVERY_MIN_VOLUME.toLocaleString("en-IN")} shares.`,
    load: async (qc) => {
      const [rows, avgs] = await Promise.all([lite(qc), qc.fetchQuery({ queryKey: ["screens", "delivery-avg"], queryFn: fetchDeliveryAvgs, staleTime: STALE_MS })]);
      return { rows: deliverySpikes(rows, avgs), asOf: liteDate(rows) };
    },
  },
  {
    id: "new-52-week-highs", title: "New 52-week highs", group: "Price and volume", metricLabel: "Close", source: "NSE bhavcopy and 52-week high/low report",
    rule: "The latest close is at or above the stock's 52-week high, the high including that close. NSE equity series only.",
    related: { to: "/52-week-tracker", label: "52-week tracker" },
    load: async (qc) => { const rows = await lite(qc); return { rows: newHighs(rows), asOf: liteDate(rows) }; },
  },
  {
    id: "near-52-week-low", title: "Near 52-week low", group: "Price and volume", metricLabel: "Distance", source: "NSE bhavcopy and 52-week high/low report",
    rule: `The latest close is no more than ${NEAR_LOW_PCT}% above the stock's 52-week low. NSE equity series only.`,
    related: { to: "/52-week-tracker", label: "52-week tracker" },
    load: async (qc) => { const rows = await lite(qc); return { rows: nearLows(rows), asOf: liteDate(rows) }; },
  },
  {
    id: "unusual-volume", title: "Unusual trading (5x average)", group: "Price and volume", metricLabel: "Against average", source: "NSE bhavcopy",
    rule: `The value traded in the latest session is at least ${VOLUME_MULTIPLE} times the stock's average over the 20 sessions before it, and at least ₹${VOLUME_MIN_CR} crore. ETFs, and stocks with fewer than 15 earlier sessions, are left out.`,
    related: { to: "/markets/volume-shockers", label: "Volume shockers" },
    load: async () => { const rows = await fetchTradedValues(); return { rows: volumeSpikes(rows), asOf: rows[0]?.trade_date ?? null }; },
  },
  {
    id: "52-week-high-above-usual-trading", title: "52-week high on more trading than usual", group: "Price and volume", metricLabel: "Against average", source: "NSE bhavcopy and 52-week high/low report",
    rule: `The latest close is at or above the 52-week high, and the value traded that day is above the stock's average over the 20 sessions before it and at least ₹${TRADED_MIN_CR} crore. Stocks with fewer than 15 earlier sessions are left out.`,
    related: { to: "/52-week-tracker", label: "52-week tracker" },
    load: (qc) => loadHighsOnMoreTrading(lite(qc)),
  },
  {
    id: "results-up-four-quarters", title: "Sales and profit up four quarters in a row", group: "Results, orders and dividends", metricLabel: "Run", source: "Quarterly results, via screener.in",
    rule: `In each of the last ${RESULT_QUARTERS} quarters or more, sales and net profit were both higher than in the same quarter a year before, with a profit and sales of at least ₹1 crore. Banks and lenders report revenue.`,
    load: loadResultRuns,
  },
  {
    id: "orders-above-yearly-sales", title: "Orders announced above a year's sales", group: "Results, orders and dividends", metricLabel: "Against sales", source: "NSE order announcements and yearly results, via screener.in",
    rule: "Order values the company announced in the last 12 months, each order counted once, add up to more than its sales in its latest full year. Our record of announcements does not yet go back 12 months, so a total can only be on the low side.",
    related: { to: "/orders-and-deals", label: "Orders and deals" },
    load: loadOrdersAboveSales,
  },
  {
    id: "dividend-ten-years", title: "Dividend in each of the last ten years", group: "Results, orders and dividends", metricLabel: "Run", source: "Yearly results, via screener.in",
    rule: `The dividend payout was above zero in each of the last ${DIVIDEND_YEARS} financial years or more, without a gap. A year with a loss ends the run here, even if a dividend was paid. The accounts we hold go back about 12 years. Longest run first, then larger companies.`,
    load: (qc) => loadDividendRuns(lite(qc)),
  },
  {
    id: "promoter-market-buys", title: "Promoters net buyers in the market", group: "Disclosures", metricLabel: "Net bought", source: "SEBI PIT disclosures (NSE)",
    rule: `Promoters and the promoter group bought more in the market than they sold there, in trades dated within the last ${PROMOTER_DAYS} days. Off-market transfers, pledges, gifts and option exercises are left out.`,
    related: { to: "/market-pulse", label: "Market pulse" },
    load: (qc) => loadPromoterBuys(qc, recentInsiderTrades, istToday()),
  },
  {
    id: "bulk-block-deals-today", title: "Bulk and block deals, latest session", group: "Disclosures", metricLabel: "Value", source: "NSE bulk and block deal reports",
    rule: "Every bulk and block deal reported for the most recent session with deals, largest value first. Short-selling disclosures are excluded.",
    related: { to: "/bulk-block-deals", label: "Bulk and block deals" },
    load: async () => {
      const { data: head, error } = await (supabase.from("deal_history" as never) as ReturnType<typeof supabase.from>).select("trade_date").order("trade_date", { ascending: false }).limit(1);
      if (error) throw new Error(error.message);
      const latest = (head as { trade_date: string }[] | null)?.[0];
      if (!latest) return { rows: [], asOf: null };
      const deals = await allPages<Deal>((a, b) => (supabase.from("deal_history" as never) as ReturnType<typeof supabase.from>).select("*").eq("trade_date", latest.trade_date).in("kind", ["bulk", "block"]).order("deal_key").range(a, b) as unknown as PromiseLike<{ data: Deal[] | null; error: { message: string } | null }>);
      const out = latestDeals(deals);
      return { rows: out.rows, asOf: out.date };
    },
  },
  {
    id: "insider-buys", title: "Insider purchases this week", group: "Disclosures", metricLabel: "Net bought", source: "SEBI PIT disclosures (NSE)",
    rule: "Companies where insiders' open-market purchases exceeded their open-market sales over the last 7 days. Option exercises, gifts and transfers between insiders are excluded.",
    related: { to: "/market-pulse", label: "Market pulse" },
    load: async () => { const trades = await recentInsiderTrades(7); return { rows: insiderBuys(insiderBoard(trades, MAX_ROWS).buying), asOf: weekAgo() }; },
  },
  {
    id: "results-this-week", title: "Results this week", group: "Disclosures", metricLabel: "Board meeting", source: "NSE and BSE board meeting intimations",
    rule: "Companies whose board is scheduled to meet on a date in the current Monday-to-Sunday week to consider financial results.",
    related: { to: "/results-calendar", label: "Results calendar" },
    load: async () => { const today = istToday(); return { rows: resultsRows(await fetchWeekEvents(today)), asOf: today }; },
  },
  {
    id: "fo-oi-change", title: "Large change in F&O open interest", group: "Derivatives and surveillance", metricLabel: "OI change", source: "NSE F&O bhavcopy",
    rule: `Near-month futures open interest rose or fell by ${OI_CHANGE_PCT}% or more on the day, for stocks and indices with F&O.`,
    related: { to: "/fno", label: "F&O dashboard" },
    load: async () => { const s = await latestFoSnapshots(); return { rows: oiChanges(s), asOf: s[0]?.trade_date ?? null }; },
  },
  {
    id: "asm-high-stages", title: "ASM stage III and IV", seoTitle: "ASM Stage 3 and 4 Stocks: NSE Long-Term ASM List", group: "Derivatives and surveillance", metricLabel: "Stage", source: "NSE ASM list",
    rule: "Stocks on NSE's long-term Additional Surveillance Measure list at stage III or IV, the stages with the strictest trading conditions.",
    related: { to: "/surveillance", label: "ASM and GSM list" },
    load: async () => { const r = await fetchSurveillance(); return { rows: asmHighStages(r), asOf: r.find((x) => x.asOf)?.asOf ?? null }; },
  },
];

export const screenById = (id: string | undefined) => SCREENS.find((s) => s.id === id);
export const SCREEN_GROUPS: ScreenGroup[] = ["Ownership", "Price and volume", "Results, orders and dividends", "Disclosures", "Derivatives and surveillance"];
