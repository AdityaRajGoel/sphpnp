import { describe, expect, it } from "vitest";
import { abroadByNse, abroadByUs, SHARES_ABROAD } from "@/data/shares-abroad";
import { compareShare, gapText, monthlyGaps, type NewYorkQuote, type NseBar } from "@/lib/shares-abroad";

const HDB = abroadByUs("HDB")!;
const quote: NewYorkQuote = { symbol: "HDB", market: "us", slug: "hdfc-bank", price: 28.08, price_inr: 2627.5158, turnover_usd: 255421015, as_of: "2026-12-28" };
const bar = (trade_date: string, close: number, turnover_lacs: number | null = 100): NseBar => ({ trade_date, close, turnover_lacs });

describe("compareShare", () => {
  it("divides by the shares in one ADS and takes the NSE close of the New York date", () => {
    const row = compareShare(HDB, quote, [bar("2026-12-29", 850.75), bar("2026-12-28", 857.55, 300), bar("2026-12-24", 860)])!;
    expect(row.rupeesPerShare).toBeCloseTo(875.84, 2);
    expect(row.nseDate).toBe("2026-12-28");
    expect(row.gapPct).toBeCloseTo(2.13, 2);
    expect(row.nseAverage).toBe(200 * 100_000);
    expect(row.href).toBe("/global-markets/us/hdfc-bank");
  });

  it("says nothing without both prices, with dates far apart, or with a gap that means a changed ratio", () => {
    expect(compareShare(HDB, undefined, [bar("2026-12-28", 857)])).toBeNull();
    expect(compareShare(HDB, { ...quote, price_inr: null }, [bar("2026-12-28", 857)])).toBeNull();
    expect(compareShare(HDB, quote, [])).toBeNull();
    expect(compareShare(HDB, quote, [bar("2026-12-01", 857)])).toBeNull();
    expect(compareShare(HDB, quote, [bar("2026-12-28", 430)])).toBeNull();
  });
});

describe("monthlyGaps", () => {
  const stored = { growth: { from: "2026-10", inr: [100, 110, 120] }, lastInr: 1200, asOf: "2026-12-24" };
  const infy = abroadByUs("INFY")!;
  const bars = [bar("2026-10-30", 990), bar("2026-11-13", 1), bar("2026-11-30", 1100), bar("2026-12-24", 1200)];

  it("uses each finished month's last close", () => {
    const gaps = monthlyGaps(infy, stored, bars, []);
    expect(gaps.map((g) => g.month)).toEqual(["2026-10", "2026-11"]);
    expect(gaps[0].gapPct).toBeCloseTo((1000 / 990 - 1) * 100, 6);
    expect(gaps[1].gapPct).toBeCloseTo(0, 6);
  });

  it("drops months before a split or bonus, and keeps dividends out of it", () => {
    const split = { symbol: "INFY", ex_date: "2026-11-05", action_type: "split" };
    expect(monthlyGaps(infy, stored, bars, [split]).map((g) => g.month)).toEqual(["2026-11"]);
    expect(monthlyGaps(infy, stored, bars, [{ ...split, action_type: "dividend" }])).toHaveLength(2);
  });

  it("is empty when the stored series is missing", () => {
    expect(monthlyGaps(infy, undefined, bars, [])).toEqual([]);
    expect(monthlyGaps(infy, { ...stored, lastInr: null }, bars, [])).toEqual([]);
  });
});

describe("the list", () => {
  it("finds a company from either side and cites the SEC for each ratio", () => {
    expect(abroadByNse("ICICIBANK")?.sharesPerAds).toBe(2);
    expect(abroadByNse("TCS")).toBeUndefined();
    for (const share of SHARES_ABROAD) expect(share.url).toMatch(/^https:\/\/www\.sec\.gov\//);
  });

  it("writes a gap with a real minus and no sign on nothing", () => {
    expect([gapText(1.26), gapText(-0.4), gapText(0.01)]).toEqual(["+1.3%", "−0.4%", "0.0%"]);
  });
});
