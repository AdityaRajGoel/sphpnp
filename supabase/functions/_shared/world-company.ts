/**
 * A foreign company's statements, valuation, dividends and splits from Yahoo's
 * fundamentals-timeseries and chart responses. Pure; sync-world does the network.
 *
 * Amounts stay in the currency the company reports in, which is often not the
 * one its shares trade in: Shell trades in pence and reports in dollars.
 */
import { MAJOR_UNIT } from "./world-markets.ts";

const FIELDS = {
  TotalRevenue: "revenue", GrossProfit: "gross", OperatingIncome: "operating", NetIncomeCommonStockholders: "net", DilutedEPS: "eps",
  TotalAssets: "assets", StockholdersEquity: "equity", TotalDebt: "debt", CashAndCashEquivalents: "cash",
  CurrentAssets: "current_assets", CurrentLiabilities: "current_liabilities",
  OperatingCashFlow: "operating_cash", CapitalExpenditure: "capex", FreeCashFlow: "free_cash",
} as const;
type Field = (typeof FIELDS)[keyof typeof FIELDS];
export type Statement = { end: string } & Record<Field, number | null>;
export type Valuation = { as_of: string; market_cap: number | null; pe: number | null; pb: number | null; ps: number | null };
export type Company = {
  /** The currency of every amount in the statements. */
  currency: string | null;
  annual: Statement[];
  quarterly: Statement[];
  valuation: Valuation | null;
  /** Newest first, in whole units of the currency the shares trade in. */
  dividends: [date: string, amount: number][];
  dividend_currency: string | null;
  /** Newest first: "4-for-1". */
  splits: [date: string, ratio: string][];
};

const VALUATION = { trailingMarketCap: "market_cap", trailingPeRatio: "pe", trailingPbRatio: "pb", trailingPsRatio: "ps" } as const;
export const COMPANY_SERIES: string = [
  ...Object.keys(FIELDS).flatMap((name) => [`annual${name}`, `quarterly${name}`]),
  ...Object.keys(VALUATION),
].join(",");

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

const inRange = (value: number | undefined, low: number, high: number): number | null =>
  value !== undefined && value > low && value < high ? value : null;
/** Ratios outside these are a tiny denominator or a units mix-up at the source, not a valuation. */
const MAX_PE = 1000;
const MAX_PB = 500;

function valuation(series: Map<string, Observation[]>): Valuation | null {
  const latest = (name: string) => (series.get(name) ?? []).at(-1);
  const cap = latest("trailingMarketCap");
  const dates = Object.keys(VALUATION).flatMap((name) => latest(name)?.end ?? []).sort();
  if (dates.length === 0) return null;
  return {
    as_of: dates[dates.length - 1],
    market_cap: inRange(cap?.value, 0, Infinity),
    pe: inRange(latest("trailingPeRatio")?.value, 0, MAX_PE),
    pb: inRange(latest("trailingPbRatio")?.value, 0, MAX_PB),
    ps: inRange(latest("trailingPsRatio")?.value, 0, MAX_PB),
  };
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
export function parseCompany(timeseries: unknown, chart: unknown): Company | null {
  const series = seriesByName(timeseries);
  const reported = Object.keys(FIELDS).flatMap((name) => [...(series.get(`annual${name}`) ?? []), ...(series.get(`quarterly${name}`) ?? [])]);
  const currency = commonest(reported.map((o) => o.currency));
  const annual = statements(series, "annual", currency);
  const quarterly = statements(series, "quarterly", currency);
  const value = valuation(series);
  if (annual.length === 0 && quarterly.length === 0 && !value) return null;
  return { currency, annual, quarterly, valuation: value, ...parseEvents(chart) };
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

/** `perUsd` is a currency's units per dollar, by code; `quote` the price and the currency it is in. */
export function companyFacts(company: Company, quote: { price: number; currency: string; as_of: string } | null, perUsd: ReadonlyMap<string, number>): Facts {
  const latest = company.annual.at(-1);
  const before = company.annual.at(-2);
  const major = quote ? MAJOR_UNIT[quote.currency] ?? quote.currency : null;
  const rate = major === "USD" ? 1 : major ? perUsd.get(major) : undefined;
  const cap = company.valuation?.market_cap ?? null;
  const capUsd = cap !== null && rate ? cap / rate : null;
  const inr = perUsd.get("INR");
  const price = quote && major ? (MAJOR_UNIT[quote.currency] ? quote.price / 100 : quote.price) : null;
  return {
    cap_usd: capUsd && Math.round(capUsd),
    cap_inr: capUsd && inr ? Math.round(capUsd * inr) : null,
    pe: company.valuation?.pe ?? null,
    pb: company.valuation?.pb ?? null,
    year_end: latest?.end ?? null,
    margin: ratio(latest?.net, latest?.revenue),
    roe: ratio(latest?.net, latest?.equity),
    debt_equity: ratio(latest?.debt, latest?.equity, 1),
    revenue_growth: latest?.revenue && before?.revenue && before.revenue > 0 && isYearBefore(before, latest) ? Number(((latest.revenue / before.revenue - 1) * 100).toFixed(2)) : null,
    dividend_yield: quote ? dividendYield(company, price, quote.as_of) : null,
    as_of: company.valuation?.as_of ?? null,
  };
}
