import { describe, expect, it } from "vitest";
import { COMPANY_SERIES, companyFacts, dividendYield, isYearBefore, parseCompany, parseEvents, parseQuotes } from "../../supabase/functions/_shared/world-company";

const obs = (asOfDate: string, raw: number, currencyCode = "USD") => ({ asOfDate, currencyCode, reportedValue: { raw, fmt: "" } });
const series = (name: string, values: unknown[]) => ({ meta: { symbol: ["X"], type: [name] }, timestamp: [1], [name]: values });
const accounts = (...result: object[]) => ({ timeseries: { result } });
const seconds = (iso: string) => Date.parse(`${iso}T12:00:00Z`) / 1000;
const chart = (currency: string, events: object) => ({ chart: { result: [{ meta: { currency }, events }] } });

const FULL = accounts(
  series("annualOperatingRevenue", [obs("2025-12-31", 200), null, obs("2024-12-31", 160)]),
  series("annualNetIncomeCommonStockholders", [obs("2024-12-31", 16), obs("2025-12-31", 30)]),
  series("annualStockholdersEquity", [obs("2025-12-31", 120)]),
  series("annualTotalDebt", [obs("2025-12-31", 60)]),
  series("annualCapitalExpenditure", [obs("2025-12-31", -12)]),
  series("annualTotalAssets", [obs("2023-12-31", 500)]),
  series("quarterlyOperatingRevenue", [obs("2026-09-30", 55)]),
  series("trailingNetIncomeCommonStockholders", [obs("2026-06-30", 32), obs("2026-09-30", 40)]),
);

const quoted = (...result: object[]) => ({ quoteResponse: { result } });
const LONDON = { symbol: "X.L", currency: "GBp", marketCap: 800, trailingPE: 21.504, epsTrailingTwelveMonths: 1.14, priceToBook: 66.9, regularMarketTime: seconds("2026-12-24"), earningsTimestampStart: seconds("2027-02-23"), isEarningsDateEstimate: false };
const VALUE = parseQuotes(quoted(LONDON)).get("X.L")!;

describe("the quote list", () => {
  it("reads the market value in pounds though the shares trade in pence", () => {
    expect(VALUE).toEqual({ as_of: "2026-12-24", currency: "GBP", market_cap: 800, pe: 21.5, eps: 1.14, next_results: { date: "2027-02-23", estimated: false } });
  });
  it("keeps a loss per share, and drops a ratio that cannot be right and a results date gone by", () => {
    const odd = parseQuotes(quoted({ ...LONDON, epsTrailingTwelveMonths: -2, trailingPE: 5_000, earningsTimestampStart: seconds("2026-10-20") })).get("X.L")!;
    expect(odd).toMatchObject({ eps: -2, pe: null, next_results: null });
  });
  it("calls a date an estimate unless the source says otherwise", () => {
    expect(parseQuotes(quoted({ ...LONDON, isEarningsDateEstimate: undefined })).get("X.L")!.next_results).toEqual({ date: "2027-02-23", estimated: true });
  });
  it("copes with an answer without quotes", () => {
    for (const bad of [null, {}, quoted(), { quoteResponse: { result: [null, { symbol: "A" }] } }]) expect(parseQuotes(bad).size).toBe(0);
  });
});

describe("a company's accounts", () => {
  const company = parseCompany(FULL, null, VALUE)!;
  it("never asks for the series the source has stopped filling", () => {
    expect(COMPANY_SERIES).not.toMatch(/TotalRevenue|DilutedEPS|trailing(MarketCap|Pe|Pb|Ps)/);
  });
  it("lines the figures up by period, oldest first, in the reporting currency", () => {
    expect(company.currency).toBe("USD");
    expect(company.annual.map((y) => [y.end, y.revenue, y.net])).toEqual([["2024-12-31", 160, 16], ["2025-12-31", 200, 30]]);
    expect(company.quarterly).toHaveLength(1);
  });
  it("shows spending on assets as an amount spent", () => {
    expect(company.annual[1].capex).toBe(12);
  });
  it("takes the newest twelve months' profit", () => {
    expect(company.net_12m).toBe(40);
  });
  it("leaves out a figure in another currency than the rest", () => {
    const mixed = parseCompany(accounts(series("annualOperatingRevenue", [obs("2024-12-31", 5, "EUR"), obs("2025-12-31", 6, "USD")]), series("annualTotalDebt", [obs("2025-12-31", 6, "USD")])), null, null)!;
    expect(mixed.annual.map((y) => y.end)).toEqual(["2025-12-31"]);
  });
  it("is null for an answer with nothing in it", () => {
    for (const bad of [null, {}, accounts(), accounts({ meta: {} }), { timeseries: { result: [null] } }]) expect(parseCompany(bad, null, VALUE)).toBeNull();
  });
});

describe("one year after another", () => {
  it("is not two years with one missing, nor a short year after a change of year end", () => {
    const end = (date: string) => ({ end: date });
    expect(isYearBefore(end("2024-12-31"), end("2025-12-31"))).toBe(true);
    expect(isYearBefore(end("2024-09-28"), end("2025-09-27"))).toBe(true);
    expect(isYearBefore(end("2023-12-31"), end("2025-12-31"))).toBe(false);
    expect(isYearBefore(end("2025-03-31"), end("2025-12-31"))).toBe(false);
    expect(isYearBefore(undefined, end("2025-12-31"))).toBe(false);
  });
});

describe("dividends and splits", () => {
  const events = chart("GBp", {
    dividends: { a: { date: seconds("2026-03-02"), amount: 25 }, b: { date: seconds("2026-09-01"), amount: 30 }, c: { date: seconds("2020-01-01"), amount: 0 } },
    splits: { a: { date: seconds("2022-06-06"), numerator: 20, denominator: 1 } },
  });
  it("turns pence into pounds, newest first", () => {
    expect(parseEvents(events)).toEqual({ dividends: [["2026-09-01", 0.3], ["2026-03-02", 0.25]], dividend_currency: "GBP", splits: [["2022-06-06", "20-for-1"]] });
  });
  it("measures the yield on the last twelve months' payments", () => {
    const paid = parseEvents(events);
    expect(dividendYield(paid, 11, "2026-12-24")).toBe(5);
    expect(dividendYield(paid, 11, "2025-12-24")).toBeNull();
    expect(dividendYield(paid, 0.5, "2026-12-24")).toBeNull();
    expect(dividendYield(paid, null, "2026-12-24")).toBeNull();
  });
  it("copes with an answer without events", () => {
    expect(parseEvents(null)).toEqual({ dividends: [], dividend_currency: null, splits: [] });
  });
});

describe("comparable facts", () => {
  const perUsd = new Map([["GBP", 0.8], ["INR", 88]]);
  const company = parseCompany(FULL, null, VALUE)!;
  it("puts the market value in dollars and rupees and works out the ratios", () => {
    const facts = companyFacts(company, { price: 1100, currency: "GBp", as_of: "2026-12-24" }, perUsd);
    expect(facts).toMatchObject({ cap_usd: 1000, cap_inr: 88_000, margin: 15, roe: 25, debt_equity: 0.5, revenue_growth: 25, pe: 21.5, pb: 8.33, year_end: "2025-12-31" });
  });
  it("works out a P/E the source left blank from the twelve months' profit", () => {
    expect(companyFacts({ ...company, valuation: { ...VALUE, pe: null } }, null, perUsd).pe).toBe(25);
    expect(companyFacts({ ...company, net_12m: -40, valuation: { ...VALUE, pe: null } }, null, perUsd).pe).toBeNull();
  });
  it("trusts the accounts over a quoted P/E in the wrong unit, and drops the earnings per share with it", () => {
    expect(companyFacts({ ...company, valuation: { ...VALUE, pe: 400 } }, null, perUsd)).toMatchObject({ pe: 25, eps: null });
    expect(companyFacts({ ...company, valuation: { ...VALUE, pe: 75 } }, null, perUsd)).toMatchObject({ pe: 75, eps: 1.14 });
  });
  it("drops earnings per share of more than ten times the price", () => {
    const made = (eps: number) => companyFacts({ ...company, valuation: { ...VALUE, eps } }, { price: 1100, currency: "GBp", as_of: "2026-12-24" }, perUsd).eps;
    expect([made(1.14), made(-9), made(1_585_455)]).toEqual([1.14, -9, null]);
  });
  it("sets the price against the latest quarter's net assets when there is one", () => {
    const later = { ...company, quarterly: [{ ...company.quarterly[0], equity: 125 }] };
    expect(companyFacts(later, null, perUsd).pb).toBe(8);
  });
  it("falls back on the shares in issue when the quote has no market value, unless the company reports in another currency", () => {
    const silent = { ...company, valuation: { ...VALUE, currency: "USD", market_cap: null }, annual: company.annual.map((y) => ({ ...y, shares: 50 })) };
    const quote = { price: 4, currency: "USD", as_of: "2026-12-24" };
    expect(companyFacts(silent, quote, perUsd)).toMatchObject({ cap_usd: 200, pb: 1.67 });
    expect(companyFacts({ ...silent, valuation: { ...VALUE, market_cap: null } }, quote, perUsd).cap_usd).toBeNull();
  });
  describe("a market value counted on the wrong number of shares", () => {
    // Inbursa, Dec 2026: quoted at ten times what its shares come to at 42.87 pesos.
    const quote = { price: 42.87, currency: "MXN", as_of: "2026-12-24" };
    const rates = new Map([["MXN", 20], ["INR", 90]]);
    const made = (over: { shares?: number | null; net?: number; eps?: number; equity?: number; cap?: number }) => {
      const year = { ...company.annual.at(-1)!, shares: over.shares === undefined ? 6_048_606_935 : over.shares, equity: over.equity ?? 279e9 };
      return companyFacts({ ...company, currency: "MXN", annual: [year], quarterly: [], net_12m: over.net ?? 25_461_681_864, valuation: { ...VALUE, currency: "MXN", market_cap: over.cap ?? 2_558_462_263_296, pe: null, eps: over.eps ?? 3.46 } }, quote, rates);
    };
    it("is worked out from the shares in the accounts when the earnings say the same", () => {
      expect(made({}).cap_usd).toBe(Math.round((6_048_606_935 * 42.87) / 20));
      expect(made({ net: -25e9, eps: -3.46 }).cap_usd).toBe(Math.round((6_048_606_935 * 42.87) / 20));
    });
    it("is worked out from the earnings when the accounts' own share count is as old as the quote's", () => {
      expect(made({ shares: 59_679_600_000, equity: 20e9 }).cap_usd).toBe(Math.round((25_461_681_864 / 3.46) * 42.87 / 20));
    });
    it("stands when only one of them differs: a share class the accounts leave out, or earnings in another unit", () => {
      expect(made({ net: 200e9 }).cap_usd).toBe(Math.round(2_558_462_263_296 / 20));
      expect(made({ shares: null, equity: 900e9 }).cap_usd).toBe(Math.round(2_558_462_263_296 / 20));
      expect(made({ cap: 259e9 }).cap_usd).toBe(12_950_000_000);
    });
  });
  it("leaves the market value and its ratios out when the currency's rate is unknown", () => {
    const facts = companyFacts({ ...company, valuation: { ...VALUE, currency: "XYZ", pe: null } }, null, perUsd);
    expect([facts.cap_usd, facts.cap_inr, facts.pb, facts.pe]).toEqual([null, null, null, null]);
    expect(companyFacts({ ...company, valuation: null }, null, perUsd).cap_usd).toBeNull();
  });
});
