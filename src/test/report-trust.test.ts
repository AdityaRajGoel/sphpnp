import { describe, expect, it } from "vitest";
import { normaliseSymbol, withServerQuote } from "../../supabase/functions/_shared/report-trust";

describe("normaliseSymbol", () => {
  it("accepts NSE symbols and upper-cases them", () => {
    expect(normaliseSymbol("reliance")).toBe("RELIANCE");
    expect(normaliseSymbol("M&M")).toBe("M&M");
    expect(normaliseSymbol("BAJAJ-AUTO")).toBe("BAJAJ-AUTO");
  });
  it("rejects anything else", () => {
    for (const bad of ["", "A/B", "X?y=1", "a".repeat(21), 42, null, undefined, { s: 1 }]) expect(normaliseSymbol(bad)).toBeNull();
  });
});

describe("withServerQuote", () => {
  const forged = { symbol: "RELIANCE", name: "Fake Co", price: 1, change_pct: -99, high_52: 2, low_52: 1, pe: 999, market_cap: 5, volume: 1, note: "kept" };

  it("replaces every quote field with the screener row and marks the result trusted", () => {
    const screener = { name: "Reliance Industries", sector: "Energy", price: 1246, change: 2, change_pct: 0.16, market_cap: 1686154, pe: 20.5, high_52: 1611.8, low_52: 1152.2, volume: 17645929, day_high: 1261, day_low: 1239.2, open_price: 1247.9, prev_close: 1244 };
    const { data, trusted } = withServerQuote(forged, screener, null);
    expect(trusted).toBe(true);
    expect(data).toMatchObject({ symbol: "RELIANCE", name: "Reliance Industries", price: 1246, change_pct: 0.16, pe: 20.5, market_cap: 1686154, note: "kept" });
    expect(forged.price).toBe(1); // the input is not mutated
  });

  it("falls back to the end-of-day metrics, dropping client fields the server cannot vouch for", () => {
    const lite = { close: 100, prev_close: 98, change_pct: 2.04, volume: 5000, high_52: 150, low_52: 80, market_cap_cr: 1200, pe: 15 };
    const { data, trusted } = withServerQuote(forged, null, lite);
    expect(trusted).toBe(true);
    expect(data).toMatchObject({ price: 100, prev_close: 98, change_pct: 2.04, high_52: 150, low_52: 80, market_cap: 1200, pe: 15 });
    expect((data as Record<string, unknown>).day_high).toBeUndefined();
    expect((data as Record<string, unknown>).name).toBeUndefined();
  });

  it("is untrusted without any server row, so the report is not cached for others", () => {
    expect(withServerQuote(forged, null, null)).toEqual({ data: forged, trusted: false });
  });
});
