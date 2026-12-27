import { describe, expect, it } from "vitest";
import { ownYears, rupeeYears, yearStep } from "@/components/world/CalendarYears";
import { inIndianUnits } from "@/lib/commodity-units";
import { FUND_RULES, fundMatches, fundName } from "@/lib/funds-abroad";
import { INSTRUMENTS } from "@/lib/market-pages";
import { COMPARE_SYMBOLS, comparedReturns, comparedRows, comparedYears } from "@/lib/world-compare";
import { NIFTY, alignGrowth, bigDollars, bigRupees, currentRate, dividendsByYear, nearestPeers, plain, scaleFor, signed, signedTone, statementSections, type LongReturns, type LongRow, type Statement } from "@/lib/world-instruments";
import { instrumentRoutes } from "../../scripts/lib/instrument-routes.mjs";

const EMPTY: Statement = { end: "2025-12-31", revenue: null, gross: null, operating: null, net: null, eps: null, assets: null, equity: null, debt: null, cash: null, current_assets: null, current_liabilities: null, operating_cash: null, capex: null, free_cash: null };
const year = (end: string, over: Partial<Statement>): Statement => ({ ...EMPTY, end, ...over });
const returns = (y1: number | null, y5: number | null = null): LongReturns => ({ m1: null, m3: null, m6: null, y1, y3: null, y5, y10: null });
const longRow = (symbol: string, over: Partial<LongRow> = {}): LongRow => ({ symbol, name: symbol, returns: returns(5), inr: returns(9), years: [[2025, 1, 2]], risk: null, facts: null, ...over });
const worth = (symbol: string, cap_usd: number): LongRow => longRow(symbol, { facts: { cap_usd } as LongRow["facts"] });

describe("figures as text", () => {
  it("signs a change, with nothing in front of one that rounds to zero", () => {
    expect([signed(12.44), signed(-3.06), signed(-0.02), signed(null), signed(NaN), signed(0.125, " pts", 2)]).toEqual(["+12.4%", "−3.1%", "0.0%", "—", "—", "+0.13 pts"]);
    expect([signedTone(1), signedTone(-1), signedTone(0.01), signedTone(null)]).toEqual(["text-gain", "text-destructive", "text-muted-foreground", "text-muted-foreground"]);
  });
  it("says large amounts the way each currency's readers do", () => {
    expect([bigRupees(3.4522e14), bigRupees(8.2144e10), bigRupees(null)]).toEqual(["₹345.22 lakh crore", "₹8,214 crore", "—"]);
    expect([bigDollars(3.451e12), bigDollars(8.12e11), bigDollars(4.56e10), bigDollars(7.8e8), bigDollars(undefined)]).toEqual(["$3.45 trillion", "$812 billion", "$45.6 billion", "$780 million", "—"]);
  });
  it("picks one unit for a whole table", () => {
    expect([scaleFor([4e13, 1]).name, scaleFor([null, -2e11]).name, scaleFor([5e9]).name, scaleFor([]).name]).toEqual(["trillion", "billion", "million", "million"]);
    expect(plain(1234.5, "", 2)).toBe("1,234.50");
  });
});

describe("a company's accounts as a table", () => {
  const accounts = [year("2024-12-31", { revenue: 2e11, net: 2e10, eps: 1.5 }), year("2025-12-31", { revenue: 2.2e11, net: -1e10, eps: -0.8, equity: 1e11, debt: 5e10 })];
  const { ends, scale, sections } = statementSections(accounts, true);
  const line = (label: string) => sections.flatMap((s) => s.lines).find((l) => l.label === label);
  it("puts the newest year first, in one unit", () => {
    expect(ends).toEqual(["2025-12-31", "2024-12-31"]);
    expect(scale.name).toBe("billion");
    expect(line("Revenue")!.values).toEqual(["220.0", "200.0"]);
    expect(line("Earnings per share")!.values).toEqual(["−0.80", "1.50"]);
  });
  it("works growth out from the year before, and leaves it out where that is missing", () => {
    expect(line("Revenue growth")!.values).toEqual(["+10.0%", "—"]);
    const gap = statementSections([year("2023-12-31", { revenue: 1e11 }), year("2025-12-31", { revenue: 2e11 })], true);
    expect(gap.sections.flatMap((s) => s.lines).find((l) => l.label === "Revenue growth")).toBeUndefined();
  });
  it("leaves out lines nobody reported, and yearly measures from quarters", () => {
    expect(line("Gross profit")).toBeUndefined();
    expect(sections.map((s) => s.title)).not.toContain("Cash flow");
    expect(statementSections(accounts, false).sections.map((s) => s.title)).not.toContain("Growth over the year before");
  });
});

describe("dividends, peers and growth", () => {
  it("adds dividends up by year, newest first", () => {
    expect(dividendsByYear([["2026-05-01", 1], ["2025-11-01", 2], ["2025-05-01", 3]])).toEqual([{ year: 2026, total: 1, payments: 1 }, { year: 2025, total: 5, payments: 2 }]);
  });
  it("shows the companies nearest in size, largest first, with the company itself among them", () => {
    const rows = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024].map((n) => worth(`S${n}`, n * 1e9));
    const peers = nearestPeers(rows, "S16").map((r) => r.symbol);
    expect(peers).toHaveLength(9);
    expect(peers).toContain("S16");
    expect(peers).not.toContain("S1024");
    expect(peers[0]).toBe("S256");
    expect(nearestPeers(rows, "GONE")[0].symbol).toBe("S1024");
  });
  it("starts every line at one lakh in the first month they share", () => {
    const rows = alignGrowth([{ name: "a", growth: { from: "2025-11", inr: [100_000, 110_000, 121_000] } }, { name: "b", growth: { from: "2025-12", inr: [100_000, 90_000] } }]);
    expect(rows).toEqual([{ month: "2025-12", values: [100_000, 100_000] }, { month: "2026-01", values: [110_000, 90_000] }]);
    expect(alignGrowth([])).toEqual([]);
  });
  it("grades a year's move in steps either side of flat", () => {
    expect([yearStep(1.9), yearStep(-5), yearStep(12), yearStep(80), yearStep(-31), yearStep(null)]).toEqual([0, -1, 2, 3, -3, 0]);
    expect([[...ownYears([[2025, 1, 2]])], [...rupeeYears([[2025, 1, 2]])], ownYears(null).size]).toEqual([[[2025, 1]], [[2025, 2]], 0]);
  });
});

describe("interest rates by country", () => {
  it("drops a country that stopped reporting, and keeps one a month or two behind", () => {
    const points = [{ series: "A", period: "2026-11-01", value: 5 }, { series: "B", period: "2026-08-01", value: 6 }, { series: "B", period: "2026-09-01", value: 7 }, { series: "C", period: "2024-12-01", value: 8 }];
    expect([currentRate(points, "A")?.value, currentRate(points, "B")?.value, currentRate(points, "C"), currentRate([], "A")]).toEqual([5, 7, undefined, undefined]);
    expect(plain(-0.24, "%", 2)).toBe("−0.24%");
  });
});

describe("commodities in Indian units", () => {
  it("restates an ounce of gold per 10 grams and of silver per kg", () => {
    expect(inIndianUnits("GC=F", 311_034.768)).toEqual({ value: expect.closeTo(100_000, 3), unit: "10 grams" });
    expect(inIndianUnits("SI=F", 3110.34768)).toEqual({ value: expect.closeTo(100_000, 3), unit: "kg" });
    expect(inIndianUnits("ZW=F", 27.2155422)!.value).toBeCloseTo(100, 5);
    expect(inIndianUnits("NG=F", 300)).toBeNull();
  });
});

describe("Indian funds that invest abroad", () => {
  it("matches a market on whole words", () => {
    const us = FUND_RULES.us;
    expect(["ICICI Prudential US Bluechip Equity Fund", "Motilal Oswal S&P 500 Index Fund", "Mirae Asset NYSE FANG + ETF Fund of Fund"].every((n) => fundMatches(us, n))).toBe(true);
    expect(["Axis Focused Fund", "HDFC Income Plus Fund", "Kotak Global Developed Market Ex US Fund", "DSP US Specific Debt Passive FoF"].some((n) => fundMatches(us, n))).toBe(false);
    expect(fundMatches(FUND_RULES.bonds, "DSP US Specific Debt Passive FoF")).toBe(true);
    expect(fundMatches(FUND_RULES.japan, "ICICI Prudential Asia Pacific (Ex Japan) Fund")).toBe(false);
  });
  it("keeps the part of a scheme's name that names the fund", () => {
    expect(fundName("Nippon India Japan Equity Fund - Direct Plan - Growth Option")).toBe("Nippon India Japan Equity Fund");
    expect(fundName("HSBC Brazil Fund (Direct) Growth")).toBe("HSBC Brazil Fund");
    expect(fundName("Edelweiss Europe Dynamic Equity Offshore Fund")).toBe("Edelweiss Europe Dynamic Equity Offshore Fund");
  });
});

describe("markets compared", () => {
  const rows = [longRow("^GSPC"), longRow(NIFTY, { inr: null }), longRow("BTC-USD"), longRow("^FTSE", { returns: returns(null) }), longRow("^FTMC")];
  const compared = comparedRows(rows);
  it("lists India first and assets last, and stands in the second index where the first has no history", () => {
    expect(compared.map((c) => [c.label, c.symbol])).toEqual([["India", NIFTY], ["US", "^GSPC"], ["UK", "^FTMC"], ["BTC-USD", "BTC-USD"]]);
    expect(compared[1]).toMatchObject({ href: "/global-markets/us", indexHref: "/global-markets/us/sp-500" });
  });
  it("counts in rupees when asked, except for India, whose returns are the same either way", () => {
    const [india, us] = compared;
    expect([comparedReturns(us, true)!.y1, comparedReturns(us, false)!.y1, comparedReturns(india, true)!.y1]).toEqual([9, 5, 5]);
    expect([comparedYears(us, true).get(2025), comparedYears(us, false).get(2025), comparedYears(india, true).get(2025)]).toEqual([2, 1, 1]);
  });
  it("asks only for symbols the nightly run stores", () => {
    const stored = new Set([NIFTY, ...INSTRUMENTS.map((i) => i.item.symbol)]);
    expect(COMPARE_SYMBOLS.filter((s) => !stored.has(s))).toEqual([]);
  });
});

describe("pages to capture", () => {
  it("makes one per stored symbol with a place in the catalog", () => {
    expect(instrumentRoutes([{ symbol: "AAPL" }, { symbol: NIFTY }, { symbol: "BTC-USD" }, { symbol: "GONE" }])).toEqual(["/global-markets/crypto/bitcoin", "/global-markets/us/apple"]);
  });
});
