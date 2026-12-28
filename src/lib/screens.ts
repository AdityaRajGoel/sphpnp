import { signedNumber } from "@/lib/format-market";
import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";
import { latestFoSnapshots, marketSnapshots, istToday, type Deal, type FoSnapshot, type Mover } from "@/lib/market-data";
import { insiderBoard, recentInsiderTrades, type InsiderNet } from "@/lib/insider-board";
import { fetchWeekEvents, type CalendarItem } from "@/lib/results-calendar";
import { fetchSurveillance, stageRank, type SurveillanceRow } from "@/lib/surveillance";

/**
 * /screens: named lists of disclosed events and metric thresholds. Each screen
 * is a rule stated in words, applied to a table we already hold, and shown
 * as-is: no ranking of "best", no recommendation. Rule helpers are pure and
 * exported for tests; loaders read with anon access only.
 */

export type ScreenRow = { symbol: string; name: string | null; metric: number | null; display: string; detail?: string };
export type ScreenResult = { rows: ScreenRow[]; asOf: string | null };
export type ScreenGroup = "Ownership" | "Price and volume" | "Disclosures" | "Derivatives and surveillance";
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

export const MAX_ROWS = 200;
const STALE_MS = 10 * 60_000;

// Thresholds, named so the rule text and the code cannot drift apart.
export const PROMOTER_MOVE_PTS = 0.25;
export const PLEDGE_RISE_PTS = 1;
export const DELIVERY_GAP_PTS = 10;
export const DELIVERY_MIN_VOLUME = 50_000;
export const NEAR_LOW_PCT = 5;
export const OI_CHANGE_PCT = 10;
export const VOLUME_MULTIPLE = 5;
export const ASM_MIN_STAGE = 3;

const num = (v: unknown): number | null => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const fixed = (v: number, d = 2) => v.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
const signed = (v: number, unit: string) => signedNumber(v, 2, unit);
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

/** NSE's volume-gainers list rows at VOLUME_MULTIPLE times their one-week average volume or more. */
export function volumeSpikes(movers: Mover[]): ScreenRow[] {
  return cap(movers.filter((m) => m.volume_vs_week !== null && m.volume_vs_week >= VOLUME_MULTIPLE)
    .map((m) => ({ symbol: m.symbol, name: m.name, metric: Math.round(m.volume_vs_week! * 10) / 10, display: `${fixed(m.volume_vs_week!, 1)}x`, detail: m.change_pct === null ? undefined : `Day ${signed(m.change_pct, "%")}` }))
    .sort(byMetricDesc));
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
    id: "unusual-volume", title: "Unusual volume (5x average)", group: "Price and volume", metricLabel: "Volume vs average", source: "NSE volume gainers",
    rule: `Today's traded volume is at least ${VOLUME_MULTIPLE} times the stock's one-week average, from NSE's volume-gainers list.`,
    related: { to: "/markets/volume-shockers", label: "Volume shockers" },
    load: async () => { const [s] = await marketSnapshots<Mover[]>(["volume_gainers"]); return { rows: volumeSpikes(s?.payload ?? []), asOf: s?.as_of ?? null }; },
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
export const SCREEN_GROUPS: ScreenGroup[] = ["Ownership", "Price and volume", "Disclosures", "Derivatives and surveillance"];
