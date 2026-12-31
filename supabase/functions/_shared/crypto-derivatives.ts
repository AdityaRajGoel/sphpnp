/** Bitcoin's and Ether's futures and options on Deribit, a day's snapshot. Pure parsing. */
const API = "https://www.deribit.com/api/v2/public/get_book_summary_by_currency";
export type Coin = "BTC" | "ETH";
export const COINS: readonly Coin[] = ["BTC", "ETH"];
export const deribitUrl = (coin: Coin, kind: "future" | "option") => `${API}?currency=${coin}&kind=${kind}`;

const DAY_MS = 86_400_000;
const EXPIRY_HOUR = 8;
/** A day or two turned into a yearly figure is mostly noise. */
const MIN_DAYS_FOR_YEARLY = 7;
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

export type Future = { expiry: string; price: number; /** Percent above the index. */ premium: number; yearly: number | null; /** US dollars. */ openInterest: number };
export type OptionExpiry = { expiry: string; /** Open interest in coins. */ calls: number; puts: number; ratio: number | null; /** Implied volatility at the strike nearest the price, percent a year. */ iv: number | null };
export type CryptoDerivatives = { coin: Coin; at: string; index: number; perpetual: { price: number; openInterest: number }; futures: Future[]; options: OptionExpiry[] };

type Json = Record<string, unknown>;
const fail = (what: string): never => { throw new Error(`Deribit: unexpected ${what}`); };
const finite = (value: unknown, what: string): number => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fail(what));
const round = (value: number, digits = 2) => Number(value.toFixed(digits));

function summaries(json: unknown): Json[] {
  const result = (json as Json | null)?.result;
  return Array.isArray(result) && result.length > 0 ? (result as Json[]) : fail("answer");
}

/** "29JAN27" as the instant it expires, 08:00 UTC. */
function expiryOf(code: string): { expiry: string; at: number } {
  const m = /^(\d{1,2})([A-Z]{3})(\d{2})$/.exec(code);
  const month = m ? MONTHS.indexOf(m[2]) : -1;
  if (!m || month < 0) return fail(`expiry ${code}`);
  const at = Date.UTC(2000 + Number(m[3]), month, Number(m[1]), EXPIRY_HOUR);
  return { expiry: new Date(at).toISOString().slice(0, 10), at };
}

function nameOf(row: Json, coin: Coin, parts: number): string[] {
  const split = String(row.instrument_name ?? "").split("-");
  return split.length === parts && split[0] === coin ? split : fail(`instrument ${row.instrument_name}`);
}

function parseFutures(rows: Json[], coin: Coin, now: number): Pick<CryptoDerivatives, "index" | "perpetual" | "futures"> {
  const read = rows.map((r) => ({
    code: nameOf(r, coin, 2)[1],
    price: finite(r.mark_price, "futures price"),
    openInterest: finite(r.open_interest, "open interest"),
    index: finite(r.estimated_delivery_price, "index price"),
  }));
  const perpetual = read.find((r) => r.code === "PERPETUAL");
  if (!perpetual || !(perpetual.index > 0) || !(perpetual.price > 0)) return fail("answer without the perpetual contract");
  const index = perpetual.index;
  const futures = read.filter((r) => r !== perpetual).map((r) => ({ ...r, ...expiryOf(r.code) })).filter((r) => r.at > now && r.price > 0).sort((a, b) => a.at - b.at).map((r): Future => {
    const [premium, days] = [(r.price / index - 1) * 100, (r.at - now) / DAY_MS];
    return { expiry: r.expiry, price: r.price, premium: round(premium), yearly: days >= MIN_DAYS_FOR_YEARLY ? round((premium * 365) / days) : null, openInterest: r.openInterest };
  });
  return { index, perpetual: { price: perpetual.price, openInterest: perpetual.openInterest }, futures };
}

type Option = { expiry: string; at: number; strike: number; call: boolean; openInterest: number; iv: number; underlying: number };

function optionOf(row: Json, coin: Coin): Option {
  const [, code, strike, side] = nameOf(row, coin, 4);
  if (!(Number(strike) > 0) || (side !== "C" && side !== "P")) return fail(`instrument ${row.instrument_name}`);
  return { ...expiryOf(code), strike: Number(strike), call: side === "C", openInterest: finite(row.open_interest, "open interest"), iv: finite(row.mark_iv, "implied volatility"), underlying: finite(row.underlying_price, "underlying price") };
}

function expirySummary(rows: Option[]): OptionExpiry {
  const sum = (call: boolean) => round(rows.filter((r) => r.call === call).reduce((total, r) => total + r.openInterest, 0), 1);
  const [calls, puts] = [sum(true), sum(false)];
  const gap = (r: Option) => Math.abs(r.strike - r.underlying);
  const closest = Math.min(...rows.map(gap));
  const near = rows.filter((r) => gap(r) === closest && r.iv > 0);
  return { expiry: rows[0].expiry, calls, puts, ratio: calls > 0 ? round(puts / calls) : null, iv: near.length > 0 ? round(near.reduce((total, r) => total + r.iv, 0) / near.length, 1) : null };
}

export function parseDerivatives(coin: Coin, futures: unknown, options: unknown, now: Date): CryptoDerivatives {
  const groups = new Map<number, Option[]>();
  for (const option of summaries(options).map((r) => optionOf(r, coin))) {
    if (option.at <= now.getTime()) continue;
    if (!groups.has(option.at)) groups.set(option.at, []);
    groups.get(option.at)!.push(option);
  }
  if (groups.size === 0) return fail("answer with no options to come");
  return {
    coin,
    at: now.toISOString(),
    ...parseFutures(summaries(futures), coin, now.getTime()),
    options: [...groups].sort(([a], [b]) => a - b).map(([, rows]) => expirySummary(rows)),
  };
}
