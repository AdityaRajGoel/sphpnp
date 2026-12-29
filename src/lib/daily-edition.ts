/**
 * The /daily pages. The database stores one row of figures per NSE session
 * (20261230130000_daily_editions.sql); the sentences are written here, from those figures only,
 * so that they can be translated and never say more than the numbers do.
 */
import { supabase } from "@/integrations/supabase/client";
import { EVENT_LABELS } from "@/lib/company-events";
import { shortCompanyName } from "@/lib/company-links";
import { fiiIndexLongShare } from "@/lib/fii-dii";
import { fixed2 } from "@/lib/format-market";
import { shortDate } from "@/lib/market-data";
import { weekAheadDays } from "@/lib/pre-market";
import type { EventKind } from "../../supabase/functions/_shared/company-events";

export type IndexLine = { name: string; close: number; changePct: number | null };
export type StockLine = { symbol: string; name: string; close: number; changePct: number | null; valueCr: number };
export type UnusualLine = { symbol: string; name: string; times: number; valueCr: number; changePct: number | null };
export type ExtremeLine = { symbol: string; name: string; close: number; valueCr: number };
export type Side = { buy: number; sell: number };
export type FiledLine = { symbol: string; name: string | null; party: string | null; amount: number | null; salesPct: number | null; yearEnd: string | null; url: string };
export type Filed = { count: number; valued: number; amount: number | null; list: FiledLine[] };
export type DealLine = { symbol: string; name: string | null; kind: "bulk" | "block"; client: string | null; side: "buy" | "sell" | null; valueCr: number };
export type ComingEvent = { date: string; results: number; other: number; names: { symbol: string; name: string }[] };
export type ComingIpo = { slug: string; name: string; board: string; open: string | null; close: string | null };
/** What a company in the price lists filed, or had dealt in it, between the close before and the end of the day. */
export type Notice = { kind: EventKind | "results" | "bulk_deal" | "block_deal"; party?: string | null; amount?: number | null; url?: string; count?: number; periodEnd?: string | null; /** A start of operations announced ahead of its date. */ later?: boolean };
export type FiiFutures = { long: number; short: number; prevLong: number | null; prevShort: number | null; prevDate: string | null };

export type DailyData = {
  indices: IndexLine[];
  sectors: IndexLine[];
  breadth: { advances: number; declines: number; unchanged: number } | null;
  flows: { fii: Side | null; dii: Side | null; month: { fiiNet: number | null; diiNet: number | null; sessions: number; through: string } | null };
  fiiFutures: FiiFutures | null;
  gainers: StockLine[];
  losers: StockLine[];
  traded: StockLine[];
  unusual: { count: number; list: UnusualLine[] };
  /** Null when there is not yet a year of prices behind the day. */
  extremes: { highs: number; lows: number; considered: number; highList: ExtremeLine[]; lowList: ExtremeLine[] } | null;
  orders: Filed;
  acquisitions: Filed;
  deals: { bulk: number; block: number; list: DealLine[] };
  /** By symbol. Days worked out before this was stored have none. */
  notices?: Record<string, Notice[]>;
  results: { count: number; list: { symbol: string; name: string; periodEnd: string | null }[] };
  coming: { events: ComingEvent[]; ipos: ComingIpo[] };
};
export type DailyEdition = { trade_date: string; data: DailyData; computed_at: string };

/** The floors the database applies to the price lists, said on the page. */
export const MOVE_FLOOR_CR = 5;
export const UNUSUAL_TIMES = 5;
export const UNUSUAL_FLOOR_CR = 1;

const table = () => supabase.from("daily_editions" as never) as ReturnType<typeof supabase.from>;
/** PostgREST's cap: about four years of sessions, newest first. */
const MAX_DATES = 1000;

export function isDailyData(data: unknown): data is DailyData {
  const d = data as Partial<DailyData> | null;
  return !!d && Array.isArray(d.indices) && Array.isArray(d.sectors) && !!d.flows && Array.isArray(d.gainers) && !!d.unusual && !!d.orders && !!d.deals && !!d.results && !!d.coming;
}

/** The given session, or the latest; null when there is no page for it. */
export async function loadEdition(date: string | null): Promise<DailyEdition | null> {
  const columns = table().select("trade_date,data,computed_at");
  const { data, error } = await (date ? columns.eq("trade_date", date) : columns.order("trade_date", { ascending: false })).limit(1);
  if (error) throw new Error(error.message);
  const row = (data ?? [])[0] as unknown as DailyEdition | undefined;
  if (row && !isDailyData(row.data)) throw new Error(`daily_editions ${row.trade_date}: unreadable figures`);
  return row ?? null;
}

/** Every session with a page, newest first. */
export async function loadSessionDates(): Promise<string[]> {
  const { data, error } = await table().select("trade_date").order("trade_date", { ascending: false }).limit(MAX_DATES);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as { trade_date: string }[]).map((r) => r.trade_date);
}

const SMALL_CRORE = 100;

/** "₹4,731 crore"; two decimals below ₹100 crore, so a small figure never reads as nothing. */
export const crores = (v: number): string =>
  `₹${Math.abs(v) < SMALL_CRORE ? fixed2(Math.abs(v)) : Math.round(Math.abs(v)).toLocaleString("en-IN")} crore`;

const count = (n: number) => n.toLocaleString("en-IN");

export function headline(date: string, data: DailyData): string {
  const nifty = data.indices.find((i) => i.name.toLowerCase() === "nifty 50");
  if (!nifty) return `NSE session of ${shortDate(date)}.`;
  const at = `Nifty 50 closed at ${fixed2(nifty.close)}`;
  if (nifty.changePct === null) return `${at}.`;
  const change = Math.abs(nifty.changePct).toFixed(2);
  if (Number(change) === 0) return `${at}, unchanged on the day.`;
  return `${at}, ${nifty.changePct > 0 ? "up" : "down"} ${change}%.`;
}

function flowLine(who: string, side: Side): string {
  const net = side.buy - side.sell;
  if (Math.round(Math.abs(net)) === 0) return `${who} bought and sold about equal amounts of shares.`;
  return `${who} ${net > 0 ? "bought" : "sold"} a net ${crores(net)} of shares.`;
}

function flowLines({ fii, dii }: DailyData["flows"]): string[] {
  if (!fii && !dii) return ["FII and DII cash figures for this day are not out yet."];
  return [fii && flowLine("Foreign investors (FII)", fii), dii && flowLine("Domestic institutions (DII)", dii)].filter((l): l is string => !!l);
}

function sectorLine(sectors: IndexLine[]): string | null {
  if (sectors.length === 0) return null;
  const rose = sectors.filter((s) => (s.changePct ?? 0) > 0).length;
  const fell = sectors.filter((s) => (s.changePct ?? 0) < 0).length;
  return `Sector indices: ${rose} rose and ${fell} fell.`;
}

function orderLine({ list }: Filed): string | null {
  const top = list.find((o) => o.amount !== null);
  return top ? `Largest order filed with a value: ${shortCompanyName(top.name ?? top.symbol)}, ${crores(top.amount! / 1e7)}.` : null;
}

/** Four to six plain lines, each only when its figure is stored. */
export function inShort(data: DailyData): string[] {
  const { breadth, extremes } = data;
  return [
    breadth && `${count(breadth.advances)} stocks rose, ${count(breadth.declines)} fell and ${count(breadth.unchanged)} were unchanged.`,
    ...flowLines(data.flows),
    sectorLine(data.sectors),
    extremes && `New 52-week highs: ${count(extremes.highs)}. New 52-week lows: ${count(extremes.lows)}.`,
    orderLine(data.orders),
  ].filter((l): l is string => !!l).slice(0, 6);
}

/** FIIs' long share of their index futures, on the day and the session before. */
export function longShare(f: FiiFutures): { now: number; before: number | null; beforeDate: string | null } {
  const rows = [{ trade_date: "1", client_type: "FII", fut_idx_long: f.prevLong, fut_idx_short: f.prevShort }, { trade_date: "2", client_type: "FII", fut_idx_long: f.long, fut_idx_short: f.short }];
  const shares = fiiIndexLongShare(rows);
  const before = shares.find((s) => s.date === "1");
  return { now: shares.find((s) => s.date === "2")?.longPct ?? 0, before: before?.longPct ?? null, beforeDate: before ? f.prevDate : null };
}

/** "Order won, ₹672.00 crore", "Results for Sept 2026", "2 bulk deals". */
export function noticeText(n: Notice): string {
  if (n.kind === "results") return n.periodEnd ? `Results for ${monthName(n.periodEnd)}` : "Results";
  if (n.kind === "bulk_deal" || n.kind === "block_deal") return `${n.count ?? 1} ${n.kind === "bulk_deal" ? "bulk" : "block"} ${n.count === 1 ? "deal" : "deals"}`;
  const label = n.later ? "Expected to start" : EVENT_LABELS[n.kind];
  return n.amount ? `${label}, ${crores(n.amount / 1e7)}` : label;
}

export function neighbours(dates: readonly string[], date: string): { prev: string | null; next: string | null } {
  return { prev: dates.find((d) => d < date) ?? null, next: [...dates].reverse().find((d) => d > date) ?? null };
}

const monthName = (date: string) => shortDate(date).replace(/^\d+ /, "");

export function monthGroups(dates: readonly string[]): { month: string; dates: string[] }[] {
  return [...new Set(dates.map(monthName))].map((month) => ({ month, dates: dates.filter((d) => monthName(d) === month) }));
}

/** What was scheduled in the five trading days after `date`. */
export function comingWeek(coming: DailyData["coming"], date: string): { days: string[]; events: ComingEvent[]; ipos: ComingIpo[] } {
  const days = weekAheadDays(date);
  const last = days[days.length - 1];
  const within = (d: string | null) => !!d && d > date && d <= last;
  return {
    days,
    events: coming.events.filter((e) => days.includes(e.date)).sort((a, b) => a.date.localeCompare(b.date)),
    ipos: coming.ipos.filter((i) => within(i.open) || within(i.close)),
  };
}
