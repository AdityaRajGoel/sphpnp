/** Whole published reports (oil, crops, Bitcoin, who holds what) and the figures behind the deeper global pages. */
import { supabase } from "@/integrations/supabase/client";
import { COUNTRY_INDICATORS, MARKETS, marketHref } from "@/lib/market-pages";
import type { RatePoint } from "@/lib/world-instruments";
import type { Holders, Network } from "../../supabase/functions/_shared/crypto-reports";
import type { FarmSupply } from "../../supabase/functions/_shared/farm-supply";
import type { FundFiling } from "../../supabase/functions/_shared/fund-filings";
import type { IndiaReports } from "../../supabase/functions/_shared/india-economy";
import type { MandiPrice } from "../../supabase/functions/_shared/india-reports";
import type { Holding, InvestorReport } from "../../supabase/functions/_shared/investors";
import type { OilSupply } from "../../supabase/functions/_shared/oil-supply";
import { allPages } from "../../supabase/functions/_shared/paging";
import type { CompanySales, SalesList } from "../../supabase/functions/_shared/taiwan-sales";
import type { Positions } from "../../supabase/functions/_shared/world-reports";

export type { CompanySales, FarmSupply, FundFiling, Holders, Holding, InvestorReport, MandiPrice, Network, OilSupply, SalesList };
export type FarmCrop = FarmSupply["crops"][number];
type Reports = IndiaReports & { "oil-supply": OilSupply; "farm-supply": FarmSupply; "bitcoin-network": Network; "crypto-holders": Holders; [investor: `investor:${string}`]: InvestorReport; [fund: `fund:${string}`]: FundFiling; "taiwan-sales": SalesList; [sales: `monthly-sales:${string}`]: CompanySales };

const table = (name: string) => supabase.from(name as never);

/** The quarter starting that month: "Jul to Sep 2026". */
export function quarterName(period: string): string {
  const [start, end] = [new Date(`${period}T00:00:00Z`), new Date(`${period}T00:00:00Z`)];
  end.setUTCMonth(end.getUTCMonth() + 2);
  const short = (d: Date) => d.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" });
  return `${short(start)} to ${short(end)} ${end.getUTCFullYear()}`;
}

/** One stored report, or null before its first run. */
export async function getReport<K extends keyof Reports>(key: K): Promise<Reports[K] | null> {
  const { data, error } = await table("market_reports").select("data").eq("key", key).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as { data: Reports[K] } | null)?.data ?? null;
}

export type InvestorLine = Pick<InvestorReport, "quarter" | "value" | "valueBefore" | "count"> & { slug: string; top: Holding | null };
/** Every investor's totals and largest holding, without the holdings themselves. */
export async function getInvestors(): Promise<InvestorLine[]> {
  const { data, error } = await table("market_reports")
    .select("key,quarter:data->>quarter,value:data->value,valueBefore:data->valueBefore,count:data->count,top:data->holdings->0").like("key", "investor:%");
  if (error) throw new Error(error.message);
  return ((data ?? []) as (Omit<InvestorLine, "slug"> & { key: string })[]).map(({ key, ...rest }) => ({ ...rest, slug: key.slice("investor:".length) })).sort((a, b) => b.value - a.value);
}

/** Two years of futures positions for each symbol that has them. */
export async function getPositions(symbols: string[]): Promise<Map<string, Positions[]>> {
  const { data, error } = await table("world_instruments").select("symbol,positions:extra->positions").in("symbol", symbols);
  if (error) throw new Error(error.message);
  return new Map(((data ?? []) as { symbol: string; positions: Positions[] | null }[]).flatMap((r) => (r.positions?.length ? [[r.symbol, r.positions] as const] : [])));
}

export type PositionLine = { week: string; net: number; change: number | null; ofOpen: number; low: number; high: number };
/** Speculators' long contracts less their short ones, now and against the two years on record. */
export function positionLine(weeks: Positions[]): PositionLine | null {
  const nets = weeks.map(([, , long, short]) => long - short);
  const [latest, net] = [weeks.at(-1), nets.at(-1)];
  if (!latest || net === undefined || !latest[1]) return null;
  return { week: latest[0], net, change: nets.length > 1 ? net - nets[nets.length - 2] : null, ofOpen: (net / latest[1]) * 100, low: Math.min(...nets), high: Math.max(...nets) };
}

// ---------------------------------------------------------------------------
// Countries
// ---------------------------------------------------------------------------

export const INDIA = "IND";
/** India first, then every country with World Bank figures. */
export const COUNTRIES: { code: string; label: string; href: string }[] = [
  { code: INDIA, label: "India", href: "/economy" },
  ...MARKETS.flatMap((m) => (m.worldBank ? [{ code: m.worldBank, label: m.slug === "europe" ? "Euro area" : m.label, href: `${marketHref(m.slug)}/economy` }] : [])),
];
const BY_NAME = new Map(MARKETS.filter((m) => m.type === "country" && m.slug !== "europe").map((m) => [m.name.replace(/^the /, ""), marketHref(m.slug)]));
/** Our page for a country as a source spells it, if there is one. */
export const countryHref = (name: string): string | null => (name === "India" ? "/economy" : BY_NAME.get(name) ?? null);

export type Economy = { code: string; label: string; href: string; /** In the order of COUNTRY_INDICATORS. */ figures: ({ value: number; year: number } | null)[] };
type YearlyFigure = { country_code: string; indicator_code: string; year: number; value: number };
/** Each country's newest figure for each indicator, largest economy first. */
export function economies(points: YearlyFigure[]): Economy[] {
  const newest = new Map<string, YearlyFigure>();
  for (const p of points) {
    const key = `${p.country_code} ${p.indicator_code}`;
    if ((newest.get(key)?.year ?? 0) < p.year) newest.set(key, p);
  }
  return COUNTRIES.map((c) => ({ ...c, figures: COUNTRY_INDICATORS.map((i) => { const p = newest.get(`${c.code} ${i.code}`); return p ? { value: Number(p.value), year: p.year } : null; }) }))
    .filter((c) => c.figures.some((f) => f !== null)).sort((a, b) => (b.figures[0]?.value ?? 0) - (a.figures[0]?.value ?? 0));
}
export async function getEconomies(): Promise<Economy[]> {
  return economies(await allPages<YearlyFigure>((from, to) => table("macro_indicators").select("country_code,indicator_code,year,value")
    .in("country_code", COUNTRIES.map((c) => c.code)).in("indicator_code", COUNTRY_INDICATORS.map((i) => i.code)).gte("year", new Date().getUTCFullYear() - 4)
    .order("country_code").order("indicator_code").order("year").range(from, to) as never));
}

// ---------------------------------------------------------------------------
// Currencies after inflation
// ---------------------------------------------------------------------------

const REAL = "OECDREER:";
const monthsBefore = (period: string, months: number) => { const d = new Date(`${period.slice(0, 7)}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - months); return d.toISOString().slice(0, 10); };
export type RealRate = { code: string; label: string; href: string; period: string; value: number; year: number | null; fiveYears: number | null; /** Percent above or below its own average since 2016. */ average: number };
const CURRENT_MONTHS = 6;
/** Where each currency's real value stands against its own past. A country that stopped reporting is left out. */
export function realRates(points: RatePoint[]): RealRate[] {
  const newest = points.reduce((last, p) => (p.period > last ? p.period : last), "");
  if (!newest) return [];
  const oldest = monthsBefore(newest, CURRENT_MONTHS);
  return COUNTRIES.flatMap((c): RealRate[] => {
    const own = points.filter((p) => p.series === REAL + c.code);
    const latest = own.at(-1);
    if (!latest || latest.period < oldest) return [];
    const against = (months: number) => { const then = own.find((p) => p.period === monthsBefore(latest.period, months)); return then ? (latest.value / then.value - 1) * 100 : null; };
    return [{ ...c, period: latest.period, value: latest.value, year: against(12), fiveYears: against(60), average: (latest.value / (own.reduce((sum, p) => sum + p.value, 0) / own.length) - 1) * 100 }];
  });
}
export const realSeries = (points: RatePoint[], code: string): RatePoint[] => points.filter((p) => p.series === REAL + code);
export async function getRealRates(): Promise<RatePoint[]> {
  const rows = await allPages<RatePoint>((from, to) => table("macro_monthly").select("series,period,value").eq("source", "oecd").like("series", `${REAL}%`).order("series").order("period").range(from, to) as never);
  return rows.map((r) => ({ ...r, value: Number(r.value) }));
}

// ---------------------------------------------------------------------------
// India's reserves and mandi prices
// ---------------------------------------------------------------------------

export type ReservePart = "TOTAL" | "ASSETS" | "GOLD" | "SDR" | "IMF";
/** One week, in millions of dollars. */
export type ReserveWeek = { period: string } & Partial<Record<ReservePart, number>>;
export function reserveWeeks(points: RatePoint[]): ReserveWeek[] {
  const weeks = new Map<string, ReserveWeek>();
  for (const p of points) weeks.set(p.period, { ...(weeks.get(p.period) ?? { period: p.period }), [p.series.split(":")[1]]: Number(p.value) });
  return [...weeks.values()].filter((w) => w.TOTAL).sort((a, b) => a.period.localeCompare(b.period));
}
const DAY_MS = 86_400_000;
/** The week nearest to so many days before the last one, if one is within a week of it. */
export function weekBefore(weeks: ReserveWeek[], days: number): ReserveWeek | null {
  const last = weeks.at(-1);
  if (!last) return null;
  const aim = Date.parse(last.period) - days * DAY_MS;
  const gap = (w: ReserveWeek) => Math.abs(Date.parse(w.period) - aim);
  const nearest = weeks.slice(0, -1).sort((a, b) => gap(a) - gap(b))[0];
  return nearest && gap(nearest) <= 7 * DAY_MS ? nearest : null;
}
export async function getReserves(): Promise<ReserveWeek[]> {
  return reserveWeeks(await allPages<RatePoint>((from, to) => table("macro_monthly").select("series,period,value").eq("source", "rbi-wss").order("period").order("series").range(from, to) as never));
}

export type MandiLine = MandiPrice & { /** Percent on the last day before it with a price. */ change: number | null; againstMsp: number | null };
/** Each crop's newest price beside the one before it. Rows come newest first. */
export function mandiLines(rows: MandiPrice[]): MandiLine[] {
  const crops = new Map<string, MandiPrice[]>();
  for (const r of rows) crops.set(r.crop, [...(crops.get(r.crop) ?? []), r]);
  return [...crops.values()].map(([now, before]) => ({ ...now, change: before ? (now.price / before.price - 1) * 100 : null, againstMsp: now.msp ? (now.price / now.msp - 1) * 100 : null }));
}
const MANDI_DAYS = 14;
export async function getMandiPrices(): Promise<MandiLine[]> {
  const since = new Date(Date.now() - MANDI_DAYS * DAY_MS).toISOString().slice(0, 10);
  const { data, error } = await table("mandi_prices").select("crop,crop_group,price_date,price,arrivals,msp").gte("price_date", since).order("price_date", { ascending: false }).order("crop");
  if (error) throw new Error(error.message);
  const number = (v: unknown) => (v === null ? null : Number(v));
  return mandiLines(((data ?? []) as MandiPrice[]).map((r) => ({ ...r, price: Number(r.price), arrivals: number(r.arrivals), msp: number(r.msp) })));
}

export const monthName = (month: string): string => new Date(`${month.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
export const changeIn = (now: number, before: number | null | undefined): number | null => (before ? (now / before - 1) * 100 : null);
