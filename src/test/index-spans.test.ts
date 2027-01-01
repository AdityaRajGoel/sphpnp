import { describe, expect, it } from "vitest";
import { indexSpans, rankSpans, type SpanCloses } from "@/lib/index-spans";

const row = (index_name: string, over: Partial<SpanCloses> = {}): SpanCloses => ({
  index_name, month_end: "2026-12-31", close_0m: 200, close_3m: 100, close_6m: 250, close_1y: 160, close_3y: 25, close_5y: null, close_10y: null, ...over,
});

describe("NSE indices over longer periods", () => {
  it("gives plain changes up to a year and yearly rates past it", () => {
    const [nifty] = indexSpans([row("Nifty 50")]);
    expect(nifty.changes["3m"]).toBeCloseTo(100);
    expect(nifty.changes["6m"]).toBeCloseTo(-20);
    expect(nifty.changes["1y"]).toBeCloseTo(25);
    expect(nifty.changes["3y"]).toBeCloseTo(100);
    expect(nifty.changes["10y"]).toBeNull();
  });
  it("leaves out what is not an index of shares, and spells the names one way", () => {
    const names = indexSpans(["India VIX", "Nifty50 TR 2x Leverage", "Nifty50 PR 1x Inverse", "Nifty50 Dividend Points", "NIFTY100 Quality 30", "NIFTY Midcap 100"].map((n) => row(n))).map((r) => r.name);
    expect(names).toEqual(["Nifty100 Quality 30", "Nifty Midcap 100"]);
  });
  it("ranks by the chosen period with new indices last, and finds by words in any order", () => {
    const rows = indexSpans([row("Nifty New", { close_1y: null }), row("Nifty India Defence"), row("Nifty India Defence Equal Weight", { close_1y: 100 })]);
    expect(rankSpans(rows, "1y").map((r) => r.name)).toEqual(["Nifty India Defence Equal Weight", "Nifty India Defence", "Nifty New"]);
    expect(rankSpans(rows, "1y", "weight defence").map((r) => r.name)).toEqual(["Nifty India Defence Equal Weight"]);
  });
});
