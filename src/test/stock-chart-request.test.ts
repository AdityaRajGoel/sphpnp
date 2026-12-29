import { describe, expect, it, vi } from "vitest";
import { fetchYahooChart, readChartRequest, toYahoo } from "../../supabase/functions/_shared/stock-chart-request";

describe("readChartRequest", () => {
  it.each(["RELIANCE", "M&M", "BAJAJ-AUTO", "HDFCLIFE.NS", "532540.BO", "NIFTY 50", "^NSEI"])("accepts %s", (symbol) => {
    expect(readChartRequest({ symbol, range: "1y" })).toEqual({ symbol, range: "1y" });
  });

  it("trims and upper-cases the symbol", () => {
    expect(readChartRequest({ symbol: " tcs " })?.symbol).toBe("TCS");
  });

  it.each([undefined, null, "", "   ", 123, true, {}, ["TCS"]])("refuses %j as a symbol", (symbol) => {
    expect(readChartRequest({ symbol })).toBeNull();
  });

  it.each(["../v7/finance/quote", "TCS?range=max", "TCS#x", "TCS/..", "TCS%2F", "A".repeat(40)])(
    "refuses %s, which would reshape the Yahoo URL", (symbol) => {
      expect(readChartRequest({ symbol })).toBeNull();
    });

  it("knows the five-year weekly range the P/E history reads", () => {
    expect(readChartRequest({ symbol: "TCS", range: "5yw" })).toEqual({ symbol: "TCS", range: "5yw" });
  });
  it.each([undefined, "forever", 7, "toString"])("falls back to three months for range %j", (range) => {
    expect(readChartRequest({ symbol: "TCS", range })?.range).toBe("3mo");
  });
});

describe("toYahoo", () => {
  it.each([
    ["WIPRO", "WIPRO.NS"], ["HDFCLIFE.NS", "HDFCLIFE.NS"], ["532540.BO", "532540.BO"], ["M&M", "M%26M.NS"],
    ["NIFTY 50", "^NSEI"], ["BANKNIFTY", "^NSEBANK"], ["^NSEI", "^NSEI"],
  ])("maps %s to %s", (symbol, expected) => {
    expect(toYahoo(symbol)).toBe(expected);
  });
});

describe("fetchYahooChart", () => {
  const answers = (...results: (number | Error)[]) => {
    const queue = [...results];
    return vi.fn<typeof fetch>(async () => {
      const next = queue.shift();
      if (next instanceof Error) throw next;
      return new Response("{}", { status: next });
    });
  };
  const hosts = (f: ReturnType<typeof answers>) => f.mock.calls.map(([url]) => new URL(String(url)).host);

  it("asks once when Yahoo answers", async () => {
    const doFetch = answers(200);
    expect((await fetchYahooChart("TCS.NS", "1d", "5m", doFetch)).status).toBe(200);
    expect(String(doFetch.mock.calls[0][0])).toBe("https://query1.finance.yahoo.com/v8/finance/chart/TCS.NS?range=1d&interval=5m&includePrePost=false");
    expect(doFetch).toHaveBeenCalledTimes(1);
  });

  it.each([[502], [new Error("timed out")]])("asks the second host after %s", async (failure) => {
    const doFetch = answers(failure, 200);
    expect((await fetchYahooChart("TCS.NS", "1d", "5m", doFetch)).status).toBe(200);
    expect(hosts(doFetch)).toEqual(["query1.finance.yahoo.com", "query2.finance.yahoo.com"]);
  });

  it("does not repeat a 404, which is about the symbol", async () => {
    const doFetch = answers(404);
    expect((await fetchYahooChart("NSDL.NS", "1d", "5m", doFetch)).status).toBe(404);
    expect(doFetch).toHaveBeenCalledTimes(1);
  });

  it("hands back the failure when both hosts are down", async () => {
    expect((await fetchYahooChart("TCS.NS", "1d", "5m", answers(502, 503))).status).toBe(503);
  });
});
