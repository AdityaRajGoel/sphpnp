import { describe, expect, it } from "vitest";
import { companyFacts, dividendYield, isYearBefore, parseCompany, parseEvents } from "../../supabase/functions/_shared/world-company";

const obs = (asOfDate: string, raw: number, currencyCode = "USD") => ({ asOfDate, currencyCode, reportedValue: { raw, fmt: "" } });
const series = (name: string, values: unknown[]) => ({ meta: { symbol: ["X"], type: [name] }, timestamp: [1], [name]: values });
const accounts = (...result: object[]) => ({ timeseries: { result } });
const seconds = (iso: string) => Date.parse(`${iso}T12:00:00Z`) / 1000;
const chart = (currency: string, events: object) => ({ chart: { result: [{ meta: { currency }, events }] } });

const FULL = accounts(
  series("annualTotalRevenue", [obs("2025-12-31", 200), null, obs("2024-12-31", 160)]),
  series("annualNetIncomeCommonStockholders", [obs("2024-12-31", 16), obs("2025-12-31", 30)]),
  series("annualStockholdersEquity", [obs("2025-12-31", 120)]),
  series("annualTotalDebt", [obs("2025-12-31", 60)]),
  series("annualCapitalExpenditure", [obs("2025-12-31", -12)]),
  series("annualTotalAssets", [obs("2023-12-31", 500)]),
  series("quarterlyTotalRevenue", [obs("2026-09-30", 55)]),
  series("trailingMarketCap", [obs("2026-12-22", 900, "GBP"), obs("2026-12-24", 1000, "GBP")]),
  series("trailingPeRatio", [obs("2026-12-24", 21.5, "GBP")]),
  series("trailingPbRatio", [obs("2026-12-24", 9_999, "GBP")]),
);

describe("a company's accounts", () => {
  const company = parseCompany(FULL, null)!;
  it("lines the figures up by period, oldest first, in the reporting currency", () => {
    expect(company.currency).toBe("USD");
    expect(company.annual.map((y) => [y.end, y.revenue, y.net])).toEqual([["2024-12-31", 160, 16], ["2025-12-31", 200, 30]]);
    expect(company.quarterly).toHaveLength(1);
  });
  it("shows spending on assets as an amount spent", () => {
    expect(company.annual[1].capex).toBe(12);
  });
  it("takes the newest valuation and drops a ratio that cannot be right", () => {
    expect(company.valuation).toEqual({ as_of: "2026-12-24", market_cap: 1000, pe: 21.5, pb: null, ps: null });
  });
  it("leaves out a figure in another currency than the rest", () => {
    const mixed = parseCompany(accounts(series("annualTotalRevenue", [obs("2024-12-31", 5, "EUR"), obs("2025-12-31", 6, "USD")]), series("annualTotalDebt", [obs("2025-12-31", 6, "USD")])), null)!;
    expect(mixed.annual.map((y) => y.end)).toEqual(["2025-12-31"]);
  });
  it("is null for an answer with nothing in it", () => {
    for (const bad of [null, {}, accounts(), accounts({ meta: {} }), { timeseries: { result: [null] } }]) expect(parseCompany(bad, null)).toBeNull();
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
  const company = parseCompany(FULL, null)!;
  it("puts the market value in dollars and rupees and works out the ratios", () => {
    const facts = companyFacts(company, { price: 1100, currency: "GBp", as_of: "2026-12-24" }, perUsd);
    expect(facts).toMatchObject({ cap_usd: 1250, cap_inr: 110_000, margin: 15, roe: 25, debt_equity: 0.5, revenue_growth: 25, pe: 21.5, year_end: "2025-12-31" });
  });
  it("leaves the market value out when the currency's rate is unknown", () => {
    expect(companyFacts(company, { price: 1, currency: "XYZ", as_of: "2026-12-24" }, perUsd).cap_usd).toBeNull();
    expect(companyFacts(company, null, perUsd).cap_usd).toBeNull();
  });
});
