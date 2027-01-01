import { describe, expect, it } from "vitest";
import { headlineRoe, meaningfulRoe } from "../../supabase/functions/_shared/headline-roe";
import { toIsoDate } from "../../supabase/functions/_shared/nse";
import { summariseFundamentals } from "../../supabase/functions/_shared/screener-fundamentals";
import { buildStockRow, exchangeCloseRow } from "../../supabase/functions/_shared/screener-row";
import { keyMetricCards } from "@/lib/statements";

/** Figures found wrong on live pages on 1 Jan 2027. */
const stock = { symbol: "LICI", name: "LIC", sector: "Insurance" };
const NOW = Date.parse("2027-01-01");

describe("market cap of a stock Yahoo has wrong", () => {
  const quote = { regularMarketPrice: 390.9, marketCap: 247_244 * 1e7 };
  it("takes the exchange's after a bonus Yahoo never counted", () => {
    expect(buildStockRow(stock, quote, null, 494_805.4).market_cap).toBe(494_805);
  });
  it("keeps Yahoo's when the two are close, and when there is no other", () => {
    expect(buildStockRow(stock, quote, null, 255_000).market_cap).toBe(247_244);
    expect(buildStockRow(stock, quote).market_cap).toBe(247_244);
  });
  it("fills one Yahoo does not give, and writes none when neither does", () => {
    expect(buildStockRow(stock, { regularMarketPrice: 206.66 }, null, 14_728).market_cap).toBe(14_728);
    expect(buildStockRow(stock, { regularMarketPrice: 206.66 })).not.toHaveProperty("market_cap");
  });
});

describe("a stock filled from the exchange's close", () => {
  const bar = { symbol: "INDIGRID", trade_date: "2027-01-01", prev_close: 163.5, open: 163, high: 164, low: 162, close: 162.93, volume: 10 };
  it("moves the last visit's market cap to the close", () => {
    expect(exchangeCloseRow(bar, { market_cap: 18_604, price: 163 })?.market_cap).toBe(18_596);
  });
  it("leaves it alone across a split, or without a visit", () => {
    expect(exchangeCloseRow(bar, { market_cap: 18_604, price: 326 })).not.toHaveProperty("market_cap");
    expect(exchangeCloseRow(bar)).not.toHaveProperty("market_cap");
  });
});

describe("return on equity at the head of a page", () => {
  const point = (period_end: string, roe: number) => ({ period_end, roe });
  it("is the latest year, when recent", () => {
    expect(headlineRoe([point("2025-03-31", 12), point("2026-03-31", 14)], NOW)?.roe).toBe(14);
  });
  it("is none for a year long past or equity of almost nothing", () => {
    expect(headlineRoe([point("2023-03-31", 12)], NOW)).toBeNull();
    expect(headlineRoe([point("2026-03-31", -4_960)], NOW)).toBeNull();
    expect(headlineRoe([], NOW)).toBeNull();
    expect(meaningfulRoe(788)).toBeNull();
    expect(meaningfulRoe(-45)).toBe(-45);
  });
  it("gives way to the other source on the card and in the screener", () => {
    const roe = [point("2020-03-31", 5_900)];
    const fallback = { pe: null, eps: null, dividend_yield_pct: null, roe_pct: 2.34 };
    expect(keyMetricCards({}, roe, [], fallback).find((c) => c.label === "ROE")?.value).toBe("2.3%");
    const screenerRatios = { price: 17, book_value: 25.1, dividend_yield: 0, pe: 18.9, roe: 2.34, roce: null };
    expect(summariseFundamentals({ source: "screener_in", roeHistory: roe, screenerRatios }).roe).toBe(2.34);
  });
});

describe("return on capital for the latest year", () => {
  it("is not an older year's when the latest has none", () => {
    const row = { label: "ROCE %", values: [26, 70, null] };
    expect(keyMetricCards({}, [], [row]).find((c) => c.label.startsWith("ROCE"))?.value).toBe("—");
    const ratios = { periods: ["Mar 2022", "Mar 2023", "Mar 2026"], period_ends: ["2022-03-31", "2023-03-31", "2026-03-31"], rows: [row] };
    expect(summariseFundamentals({ source: "screener_in", ratios }).roce).toBeNull();
  });
});

describe("toIsoDate", () => {
  it("reads a year NSE printed as 0024", () => {
    expect(toIsoDate("20-Sep-0024")).toBe("2024-09-20");
    expect(toIsoDate("01-Jan-2027")).toBe("2027-01-01");
  });
});
