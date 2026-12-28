import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import raw from "./fixtures/world/funds.json";
import { parseFund } from "../../supabase/functions/_shared/world-fund";
import { instrumentOf, INSTRUMENTS, isFund } from "../../supabase/functions/_shared/market-catalog";
import { costOnLakh, fundFigures, holdingPath, sortFunds, type FundRow } from "@/lib/world-funds";
import { headingOf, kindOf } from "@/lib/instrument-copy";
import { inIndianUnits } from "@/lib/commodity-units";

const fund = (symbol: keyof typeof raw) => parseFund(raw[symbol])!;

describe("parseFund", () => {
  it("reads cost, size, yield, age and what the fund holds", () => {
    const spy = fund("SPY");
    expect(spy).toMatchObject({ cost: 0.0945, assets: 783604776960, currency: "USD", yield_pct: 1.03, since: "1993-01-22", pe: 22.2, category: "Large Blend" });
    expect(spy.holdings[0]).toEqual({ symbol: "AAPL", name: "Apple Inc", pct: 8.15 });
    expect(spy.sectors[0]).toEqual(["technology", 35.8]);
    expect(spy.sectors.map(([slug]) => slug)).toContain("communication-services");
  });
  it("leaves out holdings where only part of the fund was seen", () => {
    expect(fund("EPI")).toMatchObject({ holdings: [], sectors: [], pe: null, cost: 0.84 });
  });
  it("does not show a yield of zero, or a bond fund's wrong maturity", () => {
    expect(fund("GLD").yield_pct).toBeNull();
    expect(JSON.stringify(fund("TLT"))).not.toMatch(/maturity|duration|7\.7/);
  });
  it("is null for an answer without a fund in it", () => {
    expect(parseFund({ quoteSummary: { result: null, error: { code: "Not Found" } } })).toBeNull();
    expect(parseFund(null)).toBeNull();
    expect(parseFund({ quoteSummary: { result: [{ topHoldings: {} }] } })).toBeNull();
  });
});

describe("which instruments are funds", () => {
  it("counts this section's, the sector funds and the country funds, and no company or metal", () => {
    expect(["SPY", "GLD", "XLK", "UAE"].map((s) => isFund(instrumentOf(s)!))).toEqual([true, true, true, true]);
    expect(["AAPL", "GC=F", "^GSPC", "BTC-USD"].map((s) => isFund(instrumentOf(s)!))).toEqual([false, false, false, false]);
    expect(INSTRUMENTS.filter(isFund).every((i) => kindOf(i) === "fund")).toBe(true);
  });
  it("puts the ticker in the heading, which is what people search for", () => {
    expect(headingOf(instrumentOf("SPY")!)).toBe("SPDR S&P 500 ETF (SPY)");
  });
});

describe("funds side by side", () => {
  const rows: FundRow[] = (["SPY", "GLD", "TLT"] as const).map((symbol) => ({ symbol, name: symbol, fund: fund(symbol) }));
  it("sorts the cheapest, the largest and the oldest first, and a missing yield last", () => {
    expect(sortFunds(rows, "cost").map((r) => r.symbol)).toEqual(["SPY", "TLT", "GLD"]);
    expect(sortFunds(rows, "assets").map((r) => r.symbol)).toEqual(["SPY", "GLD", "TLT"]);
    expect(sortFunds(rows, "since").map((r) => r.symbol)).toEqual(["SPY", "TLT", "GLD"]);
    expect(sortFunds(rows, "yield").map((r) => r.symbol)).toEqual(["TLT", "SPY", "GLD"]);
  });
  it("says what the cost comes to on a lakh", () => {
    expect(costOnLakh(0.0945)).toBe("₹95");
    expect(costOnLakh(1.2)).toBe("₹1,200");
    expect(fundFigures(fund("SPY"))[0]).toMatchObject({ value: "0.09%", note: "₹95 on every ₹1 lakh" });
  });
  it("links Indian holdings to our own share pages", () => {
    expect([holdingPath("HDFCBANK.NS"), holdingPath("AXISBANK.BO"), holdingPath("M&M.NS"), holdingPath("AAPL"), holdingPath("XTSLA")])
      .toEqual(["/stock/HDFCBANK", "/stock/AXISBANK", "/stock/M%26M", "/global-markets/us/apple", null]);
  });
});

describe("the added farm goods in Indian units", () => {
  it("turns a hundredweight, a short ton and a tonne into kilograms", () => {
    expect(inIndianUnits("ZR=F", 45.359237)!.value).toBeCloseTo(1, 6);
    expect(inIndianUnits("ZM=F", 907.18474)!.value).toBeCloseTo(1, 6);
    expect(inIndianUnits("CC=F", 1000)).toEqual({ value: 1, unit: "kg" });
  });
});
