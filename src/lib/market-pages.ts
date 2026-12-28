import { supabase } from "@/integrations/supabase/client";
import { INDIA_SLUG } from "@/lib/market-region";
import type { LiveRates } from "../../supabase/functions/_shared/currency-list";
import type { MarketBoard, MarketRow, Returns } from "../../supabase/functions/_shared/market-board";
import { MAJOR_UNIT } from "../../supabase/functions/_shared/world-markets";
import { COUNTRY_INDICATORS, MARKETS, marketBySlug, type Market, type MarketRegion } from "../../supabase/functions/_shared/market-catalog";

export { ASSET_TABS, COUNTRY_INDICATORS, INSTRUMENTS, MARKETS, MARKET_REGIONS, MARKET_TABS, instrumentAt, instrumentOf, instrumentPath, marketBySlug, marketForCountry, marketItems } from "../../supabase/functions/_shared/market-catalog";
export { CURRENCIES } from "../../supabase/functions/_shared/currency-list";
export type { LiveRates, Market, MarketBoard, MarketRegion, MarketRow, Returns };
export type { Instrument, MarketItem, MarketTab } from "../../supabase/functions/_shared/market-catalog";
export type { CurvePoint, TreasuryCurve } from "../../supabase/functions/_shared/market-board";

/** The world board's own entry on the switcher. */
export const WORLD_SLUG = "world";
export const WORLD_HREF = "/global-markets";
/** The page that sets every market side by side. */
export const COMPARE_SLUG = "compare";
const INDIA_HREF = "/market-pulse";
export const marketHref = (slug: string): string =>
  slug === WORLD_SLUG ? WORLD_HREF : slug === INDIA_SLUG ? INDIA_HREF : `${WORLD_HREF}/${slug}`;

export type SwitcherEntry = { slug: string; label: string; href: string };
/** A region's markets for the switcher, India first in its own. */
export function regionMarkets(region: MarketRegion): SwitcherEntry[] {
  const listed = MARKETS.filter((m) => m.region === region).map((m) => ({ slug: m.slug, label: m.label, href: marketHref(m.slug) }));
  return region === "asia" ? [{ slug: INDIA_SLUG, label: "India", href: INDIA_HREF }, ...listed] : listed;
}
export const regionOf = (slug: string): MarketRegion => marketBySlug(slug)?.region ?? "asia";
/** "the UAE market" on a button, "the United Arab Emirates" in a sentence. */
export const marketNames = (slug: string): { label: string; place: string } => {
  const market = marketBySlug(slug);
  return market ? { label: market.label, place: market.name } : { label: "India", place: "India" };
};

/** Asks the function, and treats an answer without its figures as a failure so the page can say so. */
async function ask<T>(body: Record<string, unknown>, unavailable: string, holds: (answer: Partial<T>) => boolean): Promise<T> {
  const { data, error } = await supabase.functions.invoke("fetch-market", { body });
  if (error) throw new Error(error.message);
  if (!data?.success || !holds(data)) throw new Error(data?.error ?? unavailable);
  return data as T;
}

export const getMarketBoard = (slug: string): Promise<MarketBoard> => ask({ market: slug }, "Market prices are unavailable", (a) => Array.isArray(a.rows));
export const getLiveRates = (): Promise<LiveRates> => ask({ rates: true }, "Currency rates are unavailable", (a) => !!a.rates);
export type ChartRange = "1y" | "5y" | "10y";
export type MarketCloses = { symbol: string; range: ChartRange; closes: [string, number][] };
export const getMarketCloses = (symbol: string, range: ChartRange): Promise<MarketCloses> => ask({ chart: symbol, range }, "This chart is unavailable", (a) => Array.isArray(a.closes));

export type CountryFigure = { country_code: string; indicator_code: string; year: number; value: number };
/** World Bank yearly figures for a country beside India's, latest first. Empty until the sync has run for it. */
export async function countryFigures(code: string): Promise<CountryFigure[]> {
  const { data, error } = await supabase
    .from("macro_indicators" as never)
    .select("country_code,indicator_code,year,value")
    .in("country_code", [code, "IND"])
    .in("indicator_code", COUNTRY_INDICATORS.map((i) => i.code))
    .gte("year", new Date().getUTCFullYear() - 6)
    .order("year", { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as CountryFigure[]).map((r) => ({ ...r, value: Number(r.value) }));
}

// ---------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------

/** A quoted price in whole currency: 13,916 pence is £139.16. London, Johannesburg, Tel Aviv and some US futures quote in hundredths. */
export function wholeUnits(value: number, currency: string): { value: number; currency: string } {
  const major = MAJOR_UNIT[currency];
  return major ? { value: value / 100, currency: major } : { value, currency };
}

/** An amount in another currency at the live rates, or null when either rate is missing. */
export function convert(amount: number, from: string, to: string, rates: LiveRates["rates"] | undefined): number | null {
  if (from === to) return amount;
  const a = rates?.[from]?.per_usd;
  const b = rates?.[to]?.per_usd;
  return a && b ? (amount / a) * b : null;
}

/** Enough decimals to tell small prices apart, none on six-figure ones. */
const decimalsFor = (value: number): number => {
  const size = Math.abs(value);
  if (size === 0 || size >= 1) return size >= 100_000 ? 0 : 2;
  return size >= 0.01 ? 4 : 6;
};

/** "₹1,23,456", "US$" style symbols where they are unambiguous, the code where they are not ("AED 14.46"). */
export function money(value: number, currency: string): string {
  const digits = decimalsFor(value);
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency", currency, minimumFractionDigits: Math.min(digits, 2), maximumFractionDigits: digits,
  }).format(value).replace(/\u00a0/g, " ");
}

const points = (value: number) => value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const LOCAL = "local";
/** Whether a row's figure is money, and so follows the currency choice. */
export const isPrice = (row: Pick<MarketRow, "kind">): boolean => row.kind === "price";

/** A row's latest figure as shown, with the local price beside a converted one. */
export function rowFigure(row: MarketRow, shown: string, rates: LiveRates["rates"] | undefined): { main: string; local: string | null } {
  if (row.kind === "yield") return { main: `${row.last.toFixed(2)}%`, local: null };
  if (row.kind === "rate") return { main: row.last.toFixed(row.last >= 10 ? 2 : 4), local: null };
  if (!isPrice(row) || !row.currency) return { main: points(row.last), local: null };
  const local = wholeUnits(row.last, row.currency);
  const localText = money(local.value, local.currency);
  const converted = shown === LOCAL || shown === local.currency ? null : convert(local.value, local.currency, shown, rates);
  return converted === null ? { main: localText, local: null } : { main: money(converted, shown), local: localText };
}

/** A row's 52-week closing range in its own terms. */
export function rowRange(row: MarketRow): { low: string; high: string; position: number } | null {
  if (row.low52 === null || row.high52 === null || row.high52 <= row.low52) return null;
  const at = (v: number) => rowFigure({ ...row, last: v }, LOCAL, undefined).main;
  return { low: at(row.low52), high: at(row.high52), position: ((row.last - row.low52) / (row.high52 - row.low52)) * 100 };
}

/** Rupee returns once the reader asks for rupees and the row has them. */
export const rowReturns = (row: MarketRow, shown: string): Returns => (shown === "INR" && row.inr ? row.inr : row);

export type ReturnKey = keyof Returns;
/** A change as text; a yield's in points. A move that rounds to zero is unsigned. */
export function changeText(value: number | null, kind: MarketRow["kind"]): string {
  if (value === null) return "—";
  const rounded = Number(value.toFixed(2));
  return `${rounded > 0 ? "+" : ""}${rounded === 0 ? "0.00" : rounded.toFixed(2)}${kind === "yield" ? " pts" : "%"}`;
}
/** Colour only for prices: a higher yield or a dearer dollar is neither good nor bad. */
export function changeTone(value: number | null, kind: MarketRow["kind"]): string {
  if (value === null || kind === "yield" || kind === "rate" || kind === "gauge" || Math.abs(value) < 0.005) return "text-muted-foreground";
  return value > 0 ? "text-gain" : "text-destructive";
}

/** "Taiwan" for tables of yearly figures: the latest value a country has, with its year. */
export const latestFigure = (rows: CountryFigure[], country: string, code: string): CountryFigure | null =>
  rows.filter((r) => r.country_code === country && r.indicator_code === code).sort((a, b) => b.year - a.year)[0] ?? null;

const YIELD_STEP = 0.5;
/** Even half-point marks around a set of yields, for a chart's scale: 3.47 to 5.45 gives 3, 3.5 … 5.5. */
export function yieldScale(yields: (number | null)[]): number[] {
  const known = yields.filter((y): y is number => y !== null);
  if (known.length === 0) return [0, YIELD_STEP];
  const first = Math.floor(Math.min(...known) / YIELD_STEP);
  const last = Math.max(Math.ceil(Math.max(...known) / YIELD_STEP), first + 1);
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * YIELD_STEP);
}
