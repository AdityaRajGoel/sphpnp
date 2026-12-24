import { describe, expect, it } from "vitest";
import { returnRatios, unlistedFigures } from "@/lib/unlisted-figures";
import type { UnlistedCompany } from "@/lib/unlisted";

const company = (over: Partial<UnlistedCompany> = {}): UnlistedCompany => ({
  slug: "csk", name: "CSK", sector: null, lotSize: 250, indicative: { price: 244, asOf: "2026-12-18" }, own: null, ...over,
});
const details = {
  about: [], isin: null, shares_outstanding: 379_425_004, fetched_at: "2026-12-18T03:00:00Z", shareholding: null,
  price_series: [["2025-12-10", 230], ["2026-03-01", 312], ["2026-09-01", 205], ["2026-12-18", 244]] as Array<[string, number]>,
  financials: [{ year: 2026, revenue: 697.14, ebitda: null, pat: 113.79, eps: 3, net_worth: null, borrowings: null, roe: null, roce: null }],
};

describe("unlistedFigures", () => {
  it("derives market cap, P/E, the 52-week range and the minimum investment", () => {
    const f = unlistedFigures(company(), details);
    expect(f.marketCapCr).toBe(9258);
    expect(f.pe).toBeCloseTo(81.33, 1);
    expect(f.high52).toBe(312);
    expect(f.low52).toBe(205);
    expect(f.minInvestment).toBe(61_000);
  });

  it("leaves a figure out rather than guess when its input is missing or non-positive", () => {
    const f = unlistedFigures(company({ indicative: null, lotSize: null }), { ...details, shares_outstanding: null, financials: [{ ...details.financials[0], pat: -5, eps: -1 }] });
    expect(f).toEqual({ marketCapCr: null, pe: null, high52: 312, low52: 205, minInvestment: null });
    expect(unlistedFigures(company(), null)).toEqual({ marketCapCr: null, pe: null, high52: null, low52: null, minInvestment: 61_000 });
  });
});

describe("returnRatios", () => {
  const year = { year: 2026, revenue: 10, ebitda: null, pat: 1, eps: 1, net_worth: 50, borrowings: 25, roe: 12.5, roce: null };
  it("uses the latest year in the accounts before the directory's figure", () => {
    expect(returnRatios([year], { roe: 458.9, debt_to_equity: 9 })).toEqual({ roe: 12.5, debtToEquity: 0.5 });
  });
  it("shows neither once the net worth is gone", () => {
    expect(returnRatios([{ ...year, net_worth: -20 }], { roe: 458.9, debt_to_equity: 9 })).toEqual({ roe: null, debtToEquity: null });
  });
  it("falls back to the directory, whose zero means not available", () => {
    expect(returnRatios([], { roe: 14, debt_to_equity: 0.3 })).toEqual({ roe: 14, debtToEquity: 0.3 });
    expect(returnRatios([], { roe: 0, debt_to_equity: 0 })).toEqual({ roe: null, debtToEquity: null });
    expect(returnRatios([{ ...year, borrowings: 0 }], null)).toEqual({ roe: 12.5, debtToEquity: null });
  });
});
