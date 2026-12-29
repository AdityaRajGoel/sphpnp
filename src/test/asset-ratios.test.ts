import { describe, expect, it } from "vitest";
import { buildRatios, rangeOf, standingWords, type RatioInput, type StoredSeries } from "@/lib/asset-ratios";

const series = (symbol: string, last: number, lastInr: number | null, growth: number[], asOf = "2026-03-20"): StoredSeries =>
  ({ symbol, last, lastInr, asOf, growth: { from: "2026-01", inr: growth } });

const input = (over: Partial<RatioInput> = {}): RatioInput => ({
  instruments: [
    series("GC=F", 3000, 270000, [100000, 120000, 150000]),
    series("SI=F", 30, 2700, [100000, 100000, 100000]),
    series("HG=F", 5, 450, [100000, 100000, 100000]),
    series("BZ=F", 80, 7200, [100000, 90000, 80000]),
    series("^NSEI", 25000, null, [100000, 100000, 125000]),
    { symbol: "INR=X", last: 90, lastInr: null, asOf: "2026-03-20", growth: null },
  ],
  usdInr: [{ trade_date: "2026-01-30", close: 80 }, { trade_date: "2026-02-27", close: 85 }],
  nifty: [{ trade_date: "2026-03-19", close: 24000 }, { trade_date: "2026-03-23", close: 26000 }],
  ...over,
});
const byId = (id: string, i = input()) => buildRatios(i).find((r) => r.id === id);

describe("buildRatios", () => {
  it("gold in silver is grams of silver for a gram of gold, today from the last prices", () => {
    const r = byId("gold-silver")!;
    expect(r.points.map((p) => p.month)).toEqual(["2026-01", "2026-02", "2026-03"]);
    expect(r.points.at(-1)!.value).toBeCloseTo(100);
    expect(r.points[0].value).toBeCloseTo(100000 / 1.5 / 1000, 5);
  });
  it("copper is converted from dollars a pound, gold from a troy ounce", () => {
    expect(byId("gold-copper")!.points.at(-1)!.value).toBeCloseTo(3000 / 31.1034768 / (5 / 0.45359237), 5);
  });
  it("prices the Nifty in grams of gold with the close on or before the gold date", () => {
    const r = byId("nifty-gold")!;
    expect(r.points.at(-1)!.value).toBeCloseTo(24000 / (270000 / 31.1034768), 5);
    expect(r.asOf).toContain("19 Mar 2026");
  });
  it("prices the Nifty in dollars with month-end rates and today's rate", () => {
    const r = byId("nifty-usd")!;
    expect(r.points[0].value).toBeCloseTo(25000 / 1.25 / 80, 5);
    expect(r.points.at(-1)!.value).toBeCloseTo(24000 / 90, 5);
  });
  it("Brent in rupees is the stored rupee price of a barrel", () => {
    expect(byId("brent-rupees")!.points.map((p) => Math.round(p.value))).toEqual([9000, 8100, 7200]);
  });
  it("leaves out a ratio whose history or price is missing", () => {
    const i = input();
    expect(byId("gold-silver", { ...i, instruments: i.instruments.filter((s) => s.symbol !== "SI=F") })).toBeUndefined();
    expect(byId("nifty-usd", { ...i, usdInr: [] })).toBeUndefined();
    expect(byId("nifty-gold", { ...i, nifty: [] })).toBeUndefined();
    expect(buildRatios({ instruments: [], usdInr: [], nifty: [] })).toEqual([]);
  });
  it("leaves out an instrument whose history does not end in its price's month", () => {
    const i = input();
    const stale = i.instruments.map((s) => (s.symbol === "SI=F" ? { ...s, asOf: "2026-05-01" } : s));
    expect(byId("gold-silver", { ...i, instruments: stale })).toBeUndefined();
  });
});

describe("rangeOf", () => {
  const p = (value: number, i: number) => ({ month: `2026-0${i + 1}`, value });
  it("finds the ends, the middle and where today sits among the earlier months", () => {
    const r = rangeOf([4, 1, 3, 2, 3.5].map(p))!;
    expect(r).toMatchObject({ high: { month: "2026-01", value: 4 }, low: { month: "2026-02", value: 1 }, median: 3, higherThan: 75, since: "2026-01" });
    expect(standingWords(r)).toBe("Higher than in 75% of the months since Jan 2026.");
  });
  it("says every month at either end", () => {
    expect(standingWords(rangeOf([1, 2, 3].map(p))!)).toBe("Higher than in every month since Jan 2026.");
    expect(standingWords(rangeOf([3, 2, 1].map(p))!)).toBe("Lower than in every month since Jan 2026.");
  });
  it("has nothing to say about one month", () => expect(rangeOf([p(1, 0)])).toBeNull());
});
