import { describe, expect, it } from "vitest";
import { etfsOnIndex, fundsOnIndex, indexForTracks, indexOfFundName, stockEtfs } from "@/lib/index-followers";
import type { FundRow } from "@/lib/fund-page";

const etf = (symbol: string, tracks: string | null, value: number | null = 1) => ({ symbol, tracks, value });
const fund = (over: Partial<FundRow>): FundRow => ({
  scheme_code: "1", scheme_name: "UTI Nifty 50 Index Fund - Direct Plan - Growth", slug: "uti-nifty-50-index-fund", amc: "UTI Mutual Fund", fund_group: "Index funds & ETFs", fund_category: "Index funds",
  plan: "direct", isin: "INF1", nse_symbol: null, nav: 100, nav_date: "2026-12-29", ret_1m: null, ret_3m: null, ret_6m: null, ret_1y: null, ret_3y: null, ret_5y: null, ...over,
});

describe("indexForTracks", () => {
  it("matches the whole name, ignoring case and punctuation", () => {
    expect(indexForTracks("Nifty Oil & Gas")).toBe("NIFTY OIL & GAS");
    expect(indexForTracks("Nifty 50")).toBe("NIFTY 50");
  });
  it("never takes one index for another", () => {
    expect(indexForTracks("Nifty 500")).toBe("NIFTY 500");
    expect(indexForTracks("Nifty 50 Equal Weight")).toBeNull();
    expect(indexForTracks("BSE Sensex")).toBeNull();
    expect(indexForTracks(null)).toBeNull();
  });
});

describe("etfsOnIndex", () => {
  it("keeps only that index's funds, the most traded first", () => {
    const all = [etf("A", "Nifty 50", 1), etf("B", "Nifty 500", 9), etf("C", "Nifty 50", 5), etf("D", "Nifty 50", null)];
    expect(etfsOnIndex(all, "NIFTY 50").map((e) => e.symbol)).toEqual(["C", "A", "D"]);
  });
});

describe("indexOfFundName", () => {
  it.each([
    ["UTI Nifty 50 Index Fund - Direct Plan - Growth", "UTI Mutual Fund", "NIFTY 50"],
    ["UTI - Nifty Next 50 Index Fund", "UTI Mutual Fund", "NIFTY NEXT 50"],
    ["Nippon India Index Fund - Nifty 50 Plan", "Nippon India Mutual Fund", "NIFTY 50"],
    ["Franklin India NSE Nifty 50 Index Fund", "Franklin Templeton Mutual Fund", "NIFTY 50"],
    ["Kotak Nifty 50 Index Fund", "Kotak Mahindra Mutual Fund", "NIFTY 50"],
    ["LIC MF Nifty 50 Index Fund", "LIC Mutual Fund", "NIFTY 50"],
    ["ICICI Prudential Nifty IT Index Fund", "ICICI Prudential Mutual Fund", "NIFTY IT"],
    ["HDFC NIFTY50 Index Fund", "HDFC Mutual Fund", "NIFTY 50"],
  ])("%s", (name, amc, index) => expect(indexOfFundName(name, amc)).toBe(index));

  it.each([
    ["DSP Nifty 50 Equal Weight Index Fund", "DSP Mutual Fund"],
    ["ICICI Prudential Nifty50 Equal Weight Index Fund", "ICICI Prudential Mutual Fund"],
    ["SBI Nifty Index Fund", "SBI Mutual Fund"],
    ["Axis Nifty Midcap 50 Index Fund", "Axis Mutual Fund"],
    ["Navi Nifty Bank ETF Fund of Fund", "Navi Mutual Fund"],
    ["360 ONE ELSS Tax Saver Nifty 50 Index Fund", "360 ONE Mutual Fund"],
    ["UTI Nifty 500 Value 50 Index Fund", "UTI Mutual Fund"],
    ["Motilal Oswal Nifty India Defence Index Fund", "Motilal Oswal Mutual Fund"],
  ])("is unsure about %s", (name, amc) => expect(indexOfFundName(name, amc)).toBeNull());
});

describe("fundsOnIndex", () => {
  it("lists each fund once, by name, leaving out listed ETFs and other categories", () => {
    const rows = [
      fund({ plan: "regular", scheme_code: "2" }), fund({}),
      fund({ scheme_name: "Axis Nifty 50 Index Fund", slug: "axis", amc: "Axis Mutual Fund", scheme_code: "3" }),
      fund({ slug: "listed", scheme_code: "4", nse_symbol: "X" }),
      fund({ slug: "other", scheme_code: "5", fund_category: "Large Cap", fund_group: "Equity" }),
    ];
    expect(fundsOnIndex(rows, "NIFTY 50").map((f) => [f.slug, f.scheme_code])).toEqual([["axis", "3"], ["uti-nifty-50-index-fund", "1"]]);
  });
});

describe("stockEtfs", () => {
  const all = [etf("BIG1", "Nifty 500", 100), etf("IT1", "Nifty IT", 1), etf("IT2", "Nifty IT", 2), etf("IT3", "Nifty IT", 3), etf("N50", "Nifty 50", 50), etf("GOLD", "Gold", 9)];
  it("starts with the sector index, then goes from narrow to broad, two for each", () => {
    expect(stockEtfs(["NIFTY 500", "NIFTY TOTAL MARKET", "NIFTY 50", "NIFTY IT"], all).map((r) => [r.etf.symbol, r.index])).toEqual([["IT3", "NIFTY IT"], ["IT2", "NIFTY IT"], ["N50", "NIFTY 50"], ["BIG1", "NIFTY 500"]]);
  });
  it("stops at six", () => {
    const many = ["Nifty IT", "Nifty 50", "Nifty 100", "Nifty 200"].flatMap((name) => [1, 2, 3].map((n) => etf(`${name}${n}`, name, n)));
    expect(stockEtfs(["NIFTY IT", "NIFTY 50", "NIFTY 100", "NIFTY 200"], many)).toHaveLength(6);
  });
  it("is empty without a followed index", () => expect(stockEtfs(["NIFTY MEDIA"], all)).toEqual([]));
});
