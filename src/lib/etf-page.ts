import { supabase } from "@/integrations/supabase/client";
import { shortDate } from "@/lib/market-data";
import { median } from "@/lib/mutual-funds";
import type { NavPoint } from "@/lib/sip-backtest";
import { paysOut, usablePremium } from "../../supabase/functions/_shared/etf-text";
import { allPages } from "../../supabase/functions/_shared/paging";
import { unsplit } from "../../supabase/functions/_shared/unit-splits";

export { etfDescription, etfName, etfTitle, navDay, paysOut, usablePremium } from "../../supabase/functions/_shared/etf-text";

/** /etfs/<symbol>: an ETF is a fund with a NAV and a share with a price, and the page sets the two side by side. */
export type EtfOverview = {
  symbol: string; name: string | null; amc: string | null; isin: string | null;
  kind: "equity" | "debt" | "commodity" | "overseas" | "hybrid" | null; tracks: string | null; underlying: string | null; listed_on: string | null; face_value: number | null;
  price: number; change_pct: number | null; nav: number | null; nav_date: string | null; premium_pct: number | null; volume: number | null; value: number | null;
  week52_high: number | null; week52_low: number | null; as_of: string | null;
  scheme_code: string | null; fund_nav: number | null; fund_nav_date: string | null;
  ret_1m: number | null; ret_3m: number | null; ret_6m: number | null; ret_1y: number | null; ret_3y: number | null; ret_5y: number | null;
};
export type EtfBar = { trade_date: string; close: number; volume: number | null; turnover_lacs: number | null; deliv_pct: number | null };
export type Gap = { date: string; pct: number };

const LAKH = 1e5;
/** Price and NAV this close count as the same: about what it costs to trade. */
export const CLOSE_PCT = 0.5;
const RECENT_DAYS = 92;
const DAY_MS = 86_400_000;

export const etfPath = (symbol: string): string => `/etfs/${symbol}`;
/** Closing prices in today's units. */
export const unitPrices = <T extends { close: number }>(bars: readonly T[]): T[] => unsplit(bars, (b) => b.close, (b, close) => ({ ...b, close }));

/** Each day's close against the NAV of that same day, in percent: what the exchange charged above or below the fund's worth. */
export function gapFromNav(bars: readonly EtfBar[], navs: readonly NavPoint[]): Gap[] {
  const navOn = new Map(navs.map((n) => [n.date, n.nav]));
  return bars.flatMap((b) => {
    const nav = navOn.get(b.trade_date);
    const pct = nav ? usablePremium(Math.round((b.close / nav - 1) * 10_000) / 100, nav) : null;
    return pct === null ? [] : [{ date: b.trade_date, pct }];
  });
}

export type GapSummary = { days: number; usual: number; high: Gap; low: Gap; close: number };

/** The middle size of the gap whichever way it went, its two extremes, and the days it stayed within half a percent. */
export function gapSummary(gaps: readonly Gap[]): GapSummary | null {
  if (gaps.length === 0) return null;
  return {
    days: gaps.length,
    usual: median(gaps.map((g) => Math.abs(g.pct)))!,
    high: gaps.reduce((a, b) => (b.pct > a.pct ? b : a)),
    low: gaps.reduce((a, b) => (b.pct < a.pct ? b : a)),
    close: gaps.filter((g) => Math.abs(g.pct) <= CLOSE_PCT).length,
  };
}

/** A usual day's trading over the last three months, so that one busy day does not set the figure. */
export function liquidity(bars: readonly EtfBar[]): { days: number; value: number | null; delivery: number | null } | null {
  const last = bars[bars.length - 1]?.trade_date;
  if (!last) return null;
  const from = new Date(Date.parse(`${last}T00:00:00Z`) - RECENT_DAYS * DAY_MS).toISOString().slice(0, 10);
  const recent = bars.filter((b) => b.trade_date > from);
  const lakhs = median(recent.map((b) => b.turnover_lacs));
  return { days: recent.length, value: lakhs === null ? null : lakhs * LAKH, delivery: median(recent.map((b) => b.deliv_pct)) };
}

export type EtfSort = "value" | "discount" | "premium" | "ret_1y" | "symbol";
export const ETF_SORTS: { id: EtfSort; label: string }[] = [
  { id: "value", label: "Most traded" }, { id: "discount", label: "Largest discount" }, { id: "premium", label: "Largest premium" }, { id: "ret_1y", label: "1-year return" }, { id: "symbol", label: "A to Z" },
];

/** The board, searched by symbol, fund or index and sorted; funds without the sort's figure go last. */
export function arrangeEtfs(all: readonly EtfOverview[], query: string, sort: EtfSort): EtfOverview[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const text = (e: EtfOverview) => [e.symbol, e.name, e.tracks, e.underlying].filter(Boolean).join(" ").toLowerCase();
  const kept = all.filter((e) => words.every((w) => text(e).includes(w)));
  if (sort === "symbol") return kept.sort((a, b) => a.symbol.localeCompare(b.symbol));
  const figure = (e: EtfOverview): number | null => {
    if (sort === "value") return e.value;
    if (sort === "ret_1y") return paysOut(e) ? null : e.ret_1y;
    const gap = usablePremium(e.premium_pct, e.nav);
    return gap === null ? null : sort === "premium" ? gap : -gap;
  };
  return kept.sort((a, b) => (figure(b) ?? -Infinity) - (figure(a) ?? -Infinity));
}

/** Every ETF that follows the same thing, the most traded first. */
export const sameIndex = (all: readonly EtfOverview[], own: EtfOverview): EtfOverview[] =>
  all.filter((e) => e.tracks !== null && e.tracks === own.tracks).sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || a.symbol.localeCompare(b.symbol));

export const etfFacts = (e: EtfOverview): { label: string; value: string }[] => [
  { label: "Follows", value: e.underlying ?? e.tracks ?? "" }, { label: "Fund house", value: e.amc ?? "" }, { label: "Listed on NSE", value: e.listed_on ? shortDate(e.listed_on) : "" },
  { label: "ISIN", value: e.isin ?? "" }, { label: "AMFI scheme code", value: e.scheme_code ?? "" },
].filter((f) => f.value !== "");

const NUMBERS = ["face_value", "price", "change_pct", "nav", "premium_pct", "volume", "value", "week52_high", "week52_low", "fund_nav", "ret_1m", "ret_3m", "ret_6m", "ret_1y", "ret_3y", "ret_5y"] as const;
const COLUMNS = `symbol,name,amc,isin,kind,tracks,underlying,listed_on,nav_date,as_of,scheme_code,fund_nav_date,${NUMBERS.join(",")}`;
const num = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : Number(v));
const toEtf = (r: Record<string, unknown>): EtfOverview => ({ ...r, ...Object.fromEntries(NUMBERS.map((k) => [k, num(r[k])])) }) as EtfOverview;
type Answer<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;

/** Every ETF on NSE with its price, NAV and returns (~370, one read). */
export async function loadEtfs(): Promise<EtfOverview[]> {
  const rows = await allPages<Record<string, unknown>>((from, to) => table("etf_overview").select(COLUMNS).order("symbol").range(from, to) as unknown as Answer<Record<string, unknown>>);
  return rows.map(toEtf);
}

/** One ETF with every ETF that follows the same thing, or null when NSE lists no such symbol. */
export async function loadEtf(symbol: string): Promise<{ etf: EtfOverview; peers: EtfOverview[] } | null> {
  const read = async (column: string, value: string): Promise<EtfOverview[]> => {
    const { data, error } = await (table("etf_overview").select(COLUMNS).eq(column, value).order("symbol") as unknown as Answer<Record<string, unknown>>);
    if (error) throw new Error(error.message);
    return (data ?? []).map(toEtf);
  };
  const etf = (await read("symbol", symbol))[0];
  if (!etf) return null;
  return { etf, peers: etf.tracks ? sameIndex(await read("tracks", etf.tracks), etf) : [etf] };
}

/** The exchange's daily record of one ETF, oldest first. */
export async function loadEtfBars(symbol: string): Promise<EtfBar[]> {
  const rows = await allPages<Record<string, unknown>>((from, to) =>
    table("eq_eod").select("trade_date,close,volume,turnover_lacs,deliv_pct").eq("exchange", "NSE").eq("series", "EQ").eq("symbol", symbol).order("trade_date").range(from, to) as unknown as Answer<Record<string, unknown>>);
  return rows.map((r) => ({ trade_date: String(r.trade_date), close: Number(r.close), volume: num(r.volume), turnover_lacs: num(r.turnover_lacs), deliv_pct: num(r.deliv_pct) })).filter((b) => b.close > 0);
}
