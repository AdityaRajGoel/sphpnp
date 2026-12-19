import { describe, it, expect } from "vitest";
import { FORCE_REFRESH_MIN_AGE_MS, honourForcedRefresh, readScreenerRequest } from "../../supabase/functions/_shared/screener-request";

describe("readScreenerRequest", () => {
  it("reads the bodies the site sends", () => {
    expect(readScreenerRequest({ refresh: true })).toEqual({ refresh: true });
    expect(readScreenerRequest({ refresh: false })).toEqual({ refresh: false });
    expect(readScreenerRequest({ query: "  reliance " })).toEqual({ refresh: false, query: "reliance" });
    expect(readScreenerRequest({ symbol: "reliance.bo" })).toEqual({ refresh: false, symbol: "RELIANCE.BO" });
    expect(readScreenerRequest({ symbol: "M&M.NS", range: "5y" })).toEqual({ refresh: false, symbol: "M&M.NS", range: "5y" });
    expect(readScreenerRequest({ symbol: "532540.BO", range: "1d" })).toMatchObject({ symbol: "532540.BO", range: "1d" });
    expect(readScreenerRequest({ symbol: "BAJAJ-AUTO" })).toMatchObject({ symbol: "BAJAJ-AUTO" });
  });

  it("treats a missing or non-object body as the plain universe read", () => {
    expect(readScreenerRequest(null)).toEqual({ refresh: false });
    expect(readScreenerRequest([1, 2])).toEqual({ refresh: false });
    expect(readScreenerRequest({ refresh: "yes" })).toEqual({ refresh: false });
  });

  it("refuses a symbol or range that would reshape the Yahoo URL", () => {
    expect(readScreenerRequest({ symbol: "../v7/finance/quote?symbols=X" })).toBeNull();
    expect(readScreenerRequest({ symbol: "RELIANCE.NS", range: "1d&interval=1m" })).toBeNull();
    expect(readScreenerRequest({ symbol: "RELIANCE.NS", range: "forever" })).toBeNull();
    expect(readScreenerRequest({ symbol: 7 })).toBeNull();
  });

  it("refuses an overlong search instead of forwarding it", () => {
    expect(readScreenerRequest({ query: "x".repeat(81) })).toBeNull();
    expect(readScreenerRequest({ query: { $ne: 1 } })).toBeNull();
  });
});

describe("honourForcedRefresh", () => {
  const now = Date.parse("2026-12-19T18:00:00Z");
  const ago = (ms: number) => new Date(now - ms).toISOString();

  it("re-quotes Yahoo when asked and the stored rows are a minute old or more", () => {
    expect(honourForcedRefresh(true, ago(FORCE_REFRESH_MIN_AGE_MS), now)).toBe(true);
    expect(honourForcedRefresh(true, ago(10 * 60_000), now)).toBe(true);
  });

  it("serves the stored rows when the last refresh was under a minute ago, however often it is asked", () => {
    expect(honourForcedRefresh(true, ago(5_000), now)).toBe(false);
    expect(honourForcedRefresh(true, ago(FORCE_REFRESH_MIN_AGE_MS - 1), now)).toBe(false);
  });

  it("refreshes an empty or unreadable table, and never when not asked", () => {
    expect(honourForcedRefresh(true, null, now)).toBe(true);
    expect(honourForcedRefresh(true, "not a date", now)).toBe(true);
    expect(honourForcedRefresh(false, ago(60 * 60_000), now)).toBe(false);
  });
});
