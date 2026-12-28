/** How an ETF is named and described: the page, the static file behind it, the search and Ask AI say it the same way. Pure: no I/O. */
import { previousTradingDay } from "./market-holidays.ts";
import { cleanFundName } from "./mf-category.ts";

const TITLE_MAX = 60;
const DESCRIPTION_MAX = 160;
/** A premium or discount this wide on an Indian ETF is almost always a stale NAV, not a real gap. */
const MAX_BELIEVABLE_PREMIUM = 25;

export type EtfText = { symbol: string; name: string | null; tracks: string | null; price: number; nav: number | null; premium_pct: number | null };

/** Premium or discount, or null when there is no NAV or the gap is too wide to trust. */
export function usablePremium(premium: number | null, nav: number | null): number | null {
  if (premium === null || nav === null || !Number.isFinite(premium) || !(nav > 0)) return null;
  return Math.abs(premium) > MAX_BELIEVABLE_PREMIUM ? null : premium;
}

/**
 * The day an ETF's NAV belongs to. NSE's board writes yesterday's date over whatever NAV it has, so
 * a Monday shows Friday's figure as Sunday's. AMFI's own date is used when the figure is the same, and
 * otherwise a day the market was shut becomes the trading day before it.
 */
export const navDay = (e: { nav: number | null; nav_date: string | null; fund_nav: number | null; fund_nav_date: string | null }): string | null => {
  if (e.nav !== null && e.fund_nav !== null && Math.abs(e.nav / e.fund_nav - 1) < 0.0001) return e.fund_nav_date;
  return e.nav_date && previousTradingDay(e.nav_date);
};

/** A liquid ETF that pays its income out keeps its NAV at one figure, so a change in NAV says nothing about it. */
export const paysOut = (e: { kind: string | null; fund_nav: number | null; ret_1y: number | null }): boolean =>
  e.kind === "debt" && e.fund_nav !== null && Math.abs(e.fund_nav - Math.round(e.fund_nav)) < 0.01 && e.ret_1y !== null && Math.abs(e.ret_1y) < 0.05;

/** AMFI's name for the fund, or the symbol for the few that AMFI lists only under a payout option. */
export const etfName = (e: Pick<EtfText, "name" | "symbol">): string => (e.name ? cleanFundName(e.name) : e.symbol);

export function etfTitle(e: EtfText): string {
  const own = etfName(e);
  const name = own === e.symbol && e.tracks ? `${e.tracks} ETF` : own;
  return [`${name} (${e.symbol}): Price, NAV & Returns`, `${name} (${e.symbol}): Price and NAV`, `${name} (${e.symbol})`, `${e.symbol} ETF: Price, NAV and Returns`].find((t) => t.length <= TITLE_MAX)!;
}

const signed = (v: number): string => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}%`;

export function etfDescription(e: EtfText): string {
  const gap = usablePremium(e.premium_pct, e.nav);
  const lead = `${e.symbol} at ₹${e.price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${gap === null ? "" : `, ${signed(gap)} against its NAV`}.`;
  const name = e.name ? ` ${etfName(e)}.` : "";
  const more = " Returns, yearly record, trading and other ETFs on the same index.";
  return [`${lead}${name}${more}`, `${lead}${name} Returns, yearly record and similar ETFs.`, `${lead}${more}`].find((d) => d.length <= DESCRIPTION_MAX) ?? lead;
}
