import { describe, expect, it, vi } from "vitest";
import { billYield, bondName, bondNote, bondYield, goldInterest, maturityYear, per100, rupees, searchWord, timeLeft, yieldToMaturity, type BondRow } from "@/lib/bonds";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

const bond = (over: Partial<BondRow> = {}): BondRow => ({
  isin: "IN0020210152", symbol: "667GS2035", kind: "government", issuer: "Government of India", coupon: 6.67, face_value: 100, paid_up: 100, listed_on: null, matures_on: "2035-12-15",
  outstanding: null, price: 94.35, prev_close: 94.22, change_pct: 0.14, volume: 100, value: 9435, traded_on: "2026-12-28", ...over,
});

describe("a bond's yield", () => {
  it("equals the coupon when the price is ₹100 on an interest day", () => {
    expect(yieldToMaturity(100, 7, "2035-12-15", "2026-12-15")).toBeCloseTo(7, 6);
    expect(yieldToMaturity(100, 7, "2030-08-31", "2027-02-28")).toBeCloseTo(7, 1);
  });
  it("matches the textbook case: 10% for five years at 92.6399 yields 12%", () => {
    expect(yieldToMaturity(92.6399, 10, "2031-06-15", "2026-06-15")).toBeCloseTo(12, 3);
  });
  it("counts interest built up since the last payment as part of the price", () => {
    // Three months in, a buyer at par pays about 1.75 of interest on top.
    expect(yieldToMaturity(100 * 1.035 ** 0.5, 7, "2035-12-15", "2026-09-15")).toBeCloseTo(7, 6);
  });
  it("is higher when the price is lower", () => {
    expect(yieldToMaturity(94.35, 6.67, "2035-12-15", "2026-12-28")!).toBeGreaterThan(yieldToMaturity(97, 6.67, "2035-12-15", "2026-12-28")!);
    expect(yieldToMaturity(94.35, 6.67, "2035-12-15", "2026-12-28")).toBeCloseTo(7.59, 1);
  });
  it("is null for a matured bond or a price that makes no sense", () => {
    expect(yieldToMaturity(100, 7, "2026-01-01", "2026-12-28")).toBeNull();
    expect(yieldToMaturity(0, 7, "2030-01-01", "2026-12-28")).toBeNull();
  });
  it("scales a treasury bill's gain to a year", () => {
    expect(billYield(98.25, "2027-03-29", "2026-12-28")).toBeCloseTo(7.144, 2);
  });
  it("is not shown for company bonds, tiny trades, the last month or a missing date", () => {
    expect(bondYield(bond())).toBeCloseTo(7.59, 1);
    expect(bondYield(bond({ kind: "company" }))).toBeNull();
    expect(bondYield(bond({ volume: 11 }))).toBeNull();
    expect(bondYield(bond({ kind: "treasury_bill", coupon: null, matures_on: "2027-01-07", volume: 400, price: 99.55 }))).toBeNull();
    expect(bondYield(bond({ matures_on: null }))).toBeNull();
    expect(bondYield(bond({ price: null, traded_on: null }))).toBeNull();
  });
});

describe("how a bond is written", () => {
  it("names it by who owes the money, the coupon and the year", () => {
    expect(bondName(bond())).toBe("Government of India 6.67% 2035");
    expect(bondName(bond({ symbol: "706GS2046", coupon: 7.06, matures_on: null }))).toBe("Government of India 7.06% 2046");
    expect(bondName(bond({ kind: "treasury_bill", symbol: "364D070127", coupon: null }))).toBe("364-day treasury bill");
    expect(bondName(bond({ kind: "company", issuer: "Aditya Birla Capital Limited", symbol: "0ABCL30", coupon: 0, matures_on: "2030-11-13" }))).toBe("Aditya Birla Capital Limited 2030");
  });
  it("puts different face values on one scale, using what is still owed", () => {
    expect(per100({ price: 1065, face_value: 1000, paid_up: 1000 })).toBe(106.5);
    expect(per100({ price: 420, face_value: 1000, paid_up: 400 })).toBeCloseTo(105, 9);
    expect(per100({ price: null, face_value: 1000, paid_up: 1000 })).toBeNull();
  });
  it("says how long is left", () => {
    expect(timeLeft("2035-12-15", "2026-12-28")).toBe("8 years 11 months");
    expect(timeLeft("2027-01-07", "2026-12-28")).toBe("10 days");
    expect(timeLeft("2027-12-28", "2026-12-28")).toMatch(/^(1 year|11 months)$/);
    expect(timeLeft("2026-12-01", "2026-12-28")).toBeNull();
    expect(maturityYear({ symbol: "X", matures_on: null })).toBeNull();
  });
  it("writes rupees short, marks green bonds and strips, and sets gold interest against today's price", () => {
    expect([9435, 7396600, 11024095.5, 119027061460000, null].map(rupees)).toEqual(["₹9,435", "₹73.97 L", "₹1.10 Cr", "₹119.03 L Cr", "—"]);
    expect([bondNote(bond({ symbol: "697GR2034" })), bondNote(bond({ symbol: "GS220230C" })), bondNote(bond())]).toEqual(["Green bond", "Strip: one interest payment", null]);
    expect(goldInterest({ price: 12380, issue_price: 5284 })).toBeCloseTo(1.067, 3);
  });
  it("strips what would change the search filter itself", () => {
    expect(searchWord(' REC, (Ltd)%*" ')).toBe("REC Ltd");
  });
});
