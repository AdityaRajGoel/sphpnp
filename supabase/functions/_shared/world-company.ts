/**
 * A foreign company's statements, valuation, dividends and splits from Yahoo's
 * fundamentals-timeseries, quote and chart responses. Pure; sync-world does the network.
 *
 * On 27 Dec 2026 the timeseries endpoint answered every request for total revenue, earnings
 * per share and the trailing market value and ratios with an empty list, for every company.
 * Operating revenue carries the sales figure, and the quote list the valuation.
 *
 * Amounts stay in the currency the company reports in, which is often not the
 * one its shares trade in: Shell trades in pence and reports in dollars.
 */
import { MAJOR_UNIT } from "./world-markets.ts";

const FIELDS = {
  OperatingRevenue: "revenue", GrossProfit: "gross", OperatingIncome: "operating", NetIncomeCommonStockholders: "net",
  TotalAssets: "assets", StockholdersEquity: "equity", TotalDebt: "debt", CashAndCashEquivalents: "cash",
  CurrentAssets: "current_assets", CurrentLiabilities: "current_liabilities",
  OperatingCashFlow: "operating_cash", CapitalExpenditure: "capex", FreeCashFlow: "free_cash",
  OrdinarySharesNumber: "shares",
} as const;
type Field = (typeof FIELDS)[keyof typeof FIELDS];
export type Statement = { end: string } & Record<Field, number | null>;
/** From the quote list, in whole units of the currency the shares trade in. */
export type Valuation = {
  as_of: string;
  currency: string | null;
  market_cap: number | null;
  pe: number | null;
  /** Of the past twelve months. */
  eps: number | null;
  next_results: { date: string; /** The source's guess from past years, not a date the company gave. */ estimated: boolean } | null;
};
export type Company = {
  /** The currency of every amount in the statements. */
  currency: string | null;
  annual: Statement[];
  quarterly: Statement[];
  /** Net profit of the past twelve months. */
  net_12m: number | null;
  valuation: Valuation | null;
  /** Newest first, in whole units of the currency the shares trade in. */
  dividends: [date: string, amount: number][];
  dividend_currency: string | null;
  /** Newest first: "4-for-1". */
  splits: [date: string, ratio: string][];
};

const NET_12M = "trailingNetIncomeCommonStockholders";
export const COMPANY_SERIES: string = [...Object.keys(FIELDS).flatMap((name) => [`annual${name}`, `quarterly${name}`]), NET_12M].join(",");

type Observation = { end: string; value: number; currency: string | null };

/** A series' dated values, oldest first; anything without a date or a number is dropped. */
function observations(raw: unknown): Observation[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((o: { asOfDate?: unknown; currencyCode?: unknown; reportedValue?: { raw?: unknown } } | null) =>
    typeof o?.asOfDate === "string" && typeof o.reportedValue?.raw === "number" && Number.isFinite(o.reportedValue.raw)
      ? [{ end: o.asOfDate, value: o.reportedValue.raw, currency: typeof o.currencyCode === "string" ? o.currencyCode : null }]
      : []).sort((a, b) => a.end.localeCompare(b.end));
}

function seriesByName(json: unknown): Map<string, Observation[]> {
  const result = (json as { timeseries?: { result?: unknown } } | null)?.timeseries?.result;
  if (!Array.isArray(result)) return new Map();
  return new Map(result.flatMap((entry: Record<string, unknown> | null) =>
    Object.entries(entry ?? {}).filter(([name]) => name !== "meta" && name !== "timestamp").map(([name, raw]): [string, Observation[]] => [name, observations(raw)])));
}

const EMPTY = Object.fromEntries(Object.values(FIELDS).map((f) => [f, null])) as Record<Field, null>;

/** One statement per period end. Only the reporting currency most figures use: a stray one in another would sit unmarked among them. */
function statements(series: Map<string, Observation[]>, prefix: "annual" | "quarterly", currency: string | null): Statement[] {
  const rows = new Map<string, Statement>();
  for (const [name, field] of Object.entries(FIELDS)) {
    for (const o of series.get(`${prefix}${name}`) ?? []) {
      if (o.currency && currency && o.currency !== currency) continue;
      const row = rows.get(o.end) ?? { end: o.end, ...EMPTY };
      // Yahoo reports spending on assets as a negative; it reads better as an amount spent.
      rows.set(o.end, { ...row, [field]: field === "capex" ? Math.abs(o.value) : o.value });
    }
  }
  // A period with neither sales nor profit is a balance-sheet date on its own, not a set of results.
  return [...rows.values()].filter((r) => r.revenue !== null || r.net !== null).sort((a, b) => a.end.localeCompare(b.end));
}

function commonest(values: (string | null)[]): string | null {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** A ratio past this is a tiny denominator or a units mix-up at the source, not a valuation. */
const MAX_RATIO = 1000;
const positive = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null);
const sane = (value: number | null): number | null => (value !== null && value > 0 && value < MAX_RATIO ? Number(value.toFixed(2)) : null);

type Quote = { symbol?: unknown; currency?: unknown; marketCap?: unknown; trailingPE?: unknown; epsTrailingTwelveMonths?: unknown; regularMarketTime?: unknown; earningsTimestampStart?: unknown; isEarningsDateEstimate?: unknown };

/**
 * Market value, earnings and the next results date, by symbol. The list's own price-to-book is
 * not used: it sets a price in one currency against net assets in another (67 for TSMC's shares
 * in New York), so companyFacts works that out from the accounts.
 */
export function parseQuotes(json: unknown): Map<string, Valuation> {
  const list = (json as { quoteResponse?: { result?: unknown } } | null)?.quoteResponse?.result;
  if (!Array.isArray(list)) return new Map();
  return new Map(list.flatMap((q: Quote | null): [string, Valuation][] => {
    if (typeof q?.symbol !== "string" || typeof q.regularMarketTime !== "number") return [];
    const as_of = dayOf(q.regularMarketTime);
    const code = typeof q.currency === "string" ? q.currency : null;
    const next = typeof q.earningsTimestampStart === "number" ? dayOf(q.earningsTimestampStart) : null;
    return [[q.symbol, {
      as_of,
      currency: code ? MAJOR_UNIT[code] ?? code : null,
      market_cap: positive(q.marketCap),
      pe: sane(positive(q.trailingPE)),
      eps: typeof q.epsTrailingTwelveMonths === "number" && Number.isFinite(q.epsTrailingTwelveMonths) ? q.epsTrailingTwelveMonths : null,
      next_results: next && next > as_of ? { date: next, estimated: q.isEarningsDateEstimate !== false } : null,
    }]];
  }));
}

type Events = { dividends?: Record<string, { date?: number; amount?: number }>; splits?: Record<string, { date?: number; numerator?: number; denominator?: number }> };
const dayOf = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);
/** Hundredths of a currency to the currency: 25 pence is £0.25. */
const wholeAmount = (amount: number, currency: string | null) => (currency && MAJOR_UNIT[currency] ? amount / 100 : amount);

/** Dividends and splits from a chart response asked for with events=div,split. */
export function parseEvents(raw: unknown): Pick<Company, "dividends" | "dividend_currency" | "splits"> {
  const result = (raw as { chart?: { result?: { meta?: { currency?: string }; events?: Events }[] } } | null)?.chart?.result?.[0];
  const quoted = result?.meta?.currency ?? null;
  const dividends = Object.values(result?.events?.dividends ?? {}).flatMap((d): [string, number][] =>
    typeof d?.date === "number" && typeof d.amount === "number" && d.amount > 0 ? [[dayOf(d.date), Number(wholeAmount(d.amount, quoted).toFixed(6))]] : []);
  const splits = Object.values(result?.events?.splits ?? {}).flatMap((s): [string, string][] =>
    typeof s?.date === "number" && s.numerator && s.denominator ? [[dayOf(s.date), `${s.numerator}-for-${s.denominator}`]] : []);
  const newestFirst = <T>(a: [string, T], b: [string, T]) => b[0].localeCompare(a[0]);
  return { dividends: dividends.sort(newestFirst), dividend_currency: quoted ? MAJOR_UNIT[quoted] ?? quoted : null, splits: splits.sort(newestFirst) };
}

/** Everything known about a company, or null when Yahoo sent neither statements nor a valuation. */
export function parseCompany(timeseries: unknown, chart: unknown, value: Valuation | null): Company | null {
  const series = seriesByName(timeseries);
  const reported = Object.keys(FIELDS).flatMap((name) => [...(series.get(`annual${name}`) ?? []), ...(series.get(`quarterly${name}`) ?? [])]);
  const currency = commonest(reported.map((o) => o.currency));
  const annual = statements(series, "annual", currency);
  const quarterly = statements(series, "quarterly", currency);
  if (annual.length === 0 && quarterly.length === 0) return null;
  const year = (series.get(NET_12M) ?? []).filter((o) => !o.currency || o.currency === currency).at(-1);
  return { currency, annual, quarterly, net_12m: year?.value ?? null, valuation: value, ...parseEvents(chart) };
}

const YEAR_DAYS = [350, 380];
/** Whether one year's accounts follow straight on from another's. The source can leave a year out, or a company change its year end. */
export function isYearBefore(before: { end: string } | undefined, year: { end: string } | undefined): boolean {
  if (!before || !year) return false;
  const days = (Date.parse(year.end) - Date.parse(before.end)) / 86_400_000;
  return days >= YEAR_DAYS[0] && days <= YEAR_DAYS[1];
}

/** The comparable figures of a company, for its peers' tables. Ratios in percent unless named otherwise. */
export type Facts = {
  /** In US dollars and in rupees, at the day's rates. */
  cap_usd: number | null;
  cap_inr: number | null;
  pe: number | null;
  pb: number | null;
  /** Of the past twelve months, in whole units of the currency the shares trade in. */
  eps: number | null;
  /** The latest full year. */
  year_end: string | null;
  margin: number | null;
  roe: number | null;
  /** Times equity. */
  debt_equity: number | null;
  revenue_growth: number | null;
  /** The last twelve months' dividends against the price. */
  dividend_yield: number | null;
  /** When the market value and ratios were worked out. */
  as_of: string | null;
};

const ratio = (top: number | null | undefined, bottom: number | null | undefined, scale = 100): number | null =>
  typeof top === "number" && typeof bottom === "number" && bottom > 0 ? Number(((top / bottom) * scale).toFixed(2)) : null;
/** A yield past this is a special payout or pence read as pounds, and either would mislead beside ordinary yields. */
const MAX_YIELD = 25;
const DAY_MS = 86_400_000;

/** The last twelve months' dividends as a share of the price, both in whole currency. */
export function dividendYield(company: Pick<Company, "dividends">, price: number | null, asOf: string): number | null {
  const since = new Date(Date.parse(`${asOf}T00:00:00Z`) - 365 * DAY_MS).toISOString().slice(0, 10);
  const paid = company.dividends.filter(([date]) => date > since && date <= asOf).reduce((sum, [, amount]) => sum + amount, 0);
  const pct = ratio(paid, price);
  return pct !== null && pct > 0 && pct <= MAX_YIELD ? pct : null;
}

/** One-off gains and losses put the quoted P/E up to three times off one worked out from the accounts. Ten times is
    earnings in the wrong unit: 550 for a Turkish bank whose twelve months' profit makes it 5.5. */
const UNITS_APART = 10;

/** Earnings per share past this many times the price are from before the shares were merged (Azul's 1,585,455 reais). */
const MAX_EPS_OF_PRICE = 10;
export const saneEps = (eps: number | null, price: number | null): number | null => (eps !== null && price !== null && Math.abs(eps) > price * MAX_EPS_OF_PRICE ? null : eps);

/** A market value on this many times the shares, or on one in this many, is a miscount at the source. */
const SHARES_APART = 8;
/** Hardly a company is worth this many times its net assets. */
const TIMES_BOOK = 80;
type Accounts = { shares: number | null; net: number | null; eps: number | null; equity: number | null };

/**
 * The quoted market value, unless two of the company's own figures say it counts the wrong number of shares:
 * Inbursa was quoted on 59.7 billion where it has 6. One figure alone proves nothing: accounts often leave out
 * a share class, and earnings per share may be in another unit.
 */
function countedRight(cap: number, price: number, { shares, net, eps, equity }: Accounts): number {
  const quoted = cap / price;
  const earned = net && eps && net / eps > 0 ? net / eps : null;
  const isOver = (real: number | null) => real !== null && quoted >= real * SHARES_APART;
  const isUnder = (real: number | null) => real !== null && quoted <= real / SHARES_APART;
  if (shares && ((isOver(shares) && isOver(earned)) || (isUnder(shares) && isUnder(earned)))) return shares * price;
  return earned !== null && isOver(earned) && equity !== null && equity > 0 && cap >= equity * TIMES_BOOK ? earned * price : cap;
}

/** `perUsd` is a currency's units per dollar, by code; `quote` the price and the currency it is in. */
export function companyFacts(company: Company, quote: { price: number; currency: string; as_of: string } | null, perUsd: ReadonlyMap<string, number>): Facts {
  const latest = company.annual.at(-1);
  const before = company.annual.at(-2);
  const dollars = (amount: number | null | undefined, currency: string | null | undefined): number | null => {
    const rate = currency === "USD" ? 1 : currency ? perUsd.get(currency) : undefined;
    return typeof amount === "number" && rate ? amount / rate : null;
  };
  const worth = company.valuation;
  const newest = (field: "equity" | "shares") => [...company.quarterly].reverse().find((q) => q[field] !== null)?.[field] ?? latest?.[field] ?? null;
  const price = quote ? (MAJOR_UNIT[quote.currency] ? quote.price / 100 : quote.price) : null;
  // The quote list never gives the server a market value for a few companies (ANZ, Kweichow Moutai). A company that
  // reports in another currency may trade as receipts for several shares or part of one, so it gets no stand-in.
  const shares = worth?.currency && worth.currency === company.currency ? newest("shares") : null;
  const equity = newest("equity");
  const inOneCurrency = worth?.currency != null && worth.currency === company.currency && price !== null;
  const cap = worth?.market_cap && inOneCurrency
    ? countedRight(worth.market_cap, price, { shares, net: company.net_12m, eps: worth.eps, equity })
    : worth?.market_cap ?? (shares !== null && price !== null ? shares * price : null);
  const capUsd = dollars(cap, worth?.currency);
  // The accounts are often in another currency than the shares, so both sides go through dollars.
  const against = (amount: number | null | undefined) => sane(ratio(capUsd, dollars(amount, company.currency), 1));
  const own = against(company.net_12m);
  const quotedPe = worth?.pe ?? null;
  const mixedUp = own !== null && quotedPe !== null && (quotedPe > own * UNITS_APART || quotedPe < own / UNITS_APART);
  const inr = perUsd.get("INR");
  return {
    cap_usd: capUsd && Math.round(capUsd),
    cap_inr: capUsd && inr ? Math.round(capUsd * inr) : null,
    pe: mixedUp ? own : quotedPe ?? own,
    pb: against(equity),
    eps: mixedUp ? null : saneEps(worth?.eps ?? null, price),
    year_end: latest?.end ?? null,
    margin: ratio(latest?.net, latest?.revenue),
    roe: ratio(latest?.net, latest?.equity),
    debt_equity: ratio(latest?.debt, latest?.equity, 1),
    revenue_growth: latest?.revenue && before?.revenue && before.revenue > 0 && isYearBefore(before, latest) ? Number(((latest.revenue / before.revenue - 1) * 100).toFixed(2)) : null,
    dividend_yield: quote ? dividendYield(company, price, quote.as_of) : null,
    as_of: worth?.as_of ?? null,
  };
}
