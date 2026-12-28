import { describe, it, expect } from "vitest";
import { sma, ema, rsi, rebase, periodReturnPct, rsiZone } from "@/lib/technicals";

describe("sma", () => {
  it("computes a simple moving average aligned to the input", () => {
    // Windows of 3 over [1,2,3,4,5]: (1+2+3)/3=2, (2+3+4)/3=3, (3+4+5)/3=4.
    expect(sma([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
  });

  it("handles fractional averages", () => {
    // Windows of 2: (1+2)/2=1.5, (2+3)/2=2.5, (3+4)/2=3.5.
    expect(sma([1, 2, 3, 4], 2)).toEqual([null, 1.5, 2.5, 3.5]);
  });

  it("returns only nulls when the series is shorter than the period", () => {
    expect(sma([1, 2], 3)).toEqual([null, null]);
    expect(sma([42], 2)).toEqual([null]);
  });

  it("returns an empty array for an empty series", () => {
    expect(sma([], 3)).toEqual([]);
  });

  it("returns the input values unchanged for a period of one", () => {
    expect(sma([5, 7, 9], 1)).toEqual([5, 7, 9]);
  });

  it("holds a flat series at its constant value", () => {
    expect(sma([7, 7, 7, 7], 2)).toEqual([null, 7, 7, 7]);
  });

  it("returns all nulls for a non-positive period", () => {
    expect(sma([1, 2, 3], 0)).toEqual([null, null, null]);
    expect(sma([1, 2, 3], -2)).toEqual([null, null, null]);
  });
});

describe("ema", () => {
  it("seeds with the SMA of the first window and then smooths", () => {
    // Period 3 => k = 2/4 = 0.5. Seed = (1+2+3)/3 = 2;
    // next = 6*0.5 + 2*0.5 = 4; next = 9*0.5 + 4*0.5 = 6.5.
    expect(ema([1, 2, 3, 6, 9], 3)).toEqual([null, null, 2, 4, 6.5]);
  });

  it("weights the latest value by 2/(period+1)", () => {
    // Period 2 => k = 2/3. Seed = (2+4)/2 = 3;
    // next = 10*(2/3) + 3*(1/3) = 23/3.
    const out = ema([2, 4, 10], 2);
    expect(out[0]).toBeNull();
    expect(out[1]).toBe(3);
    expect(out[2]).toBeCloseTo(23 / 3, 10);
  });

  it("returns only nulls when the series is shorter than the period", () => {
    expect(ema([1, 2], 3)).toEqual([null, null]);
  });

  it("returns an empty array for an empty series", () => {
    expect(ema([], 3)).toEqual([]);
  });

  it("holds a flat series at its constant value", () => {
    expect(ema([5, 5, 5, 5, 5], 3)).toEqual([null, null, 5, 5, 5]);
  });

  it("returns all nulls for a non-positive period", () => {
    expect(ema([1, 2, 3], 0)).toEqual([null, null, null]);
    expect(ema([1, 2, 3], -1)).toEqual([null, null, null]);
  });
});

describe("rsi", () => {
  it("returns 100 when every change in the window is a gain", () => {
    expect(rsi([1, 2, 3, 4, 5], 3)).toBe(100);
    // Default period (14) needs at least 15 closes.
    expect(rsi(Array.from({ length: 15 }, (_, i) => i + 1))).toBe(100);
  });

  it("returns 0 when every change in the window is a loss", () => {
    expect(rsi([5, 4, 3, 2, 1], 3)).toBe(0);
  });

  it("matches a hand-computed Wilder RSI", () => {
    // Period 3, closes [10, 11, 10, 11, 12].
    // Seed window diffs: +1, -1, +1 => avgGain = 2/3, avgLoss = 1/3.
    // Next diff +1: avgGain = (2/3*2 + 1)/3 = 7/9, avgLoss = (1/3*2 + 0)/3 = 2/9.
    // RS = 7/2 = 3.5 => RSI = 100 - 100/4.5 = 700/9.
    expect(rsi([10, 11, 10, 11, 12], 3)).toBeCloseTo(700 / 9, 10);
  });

  it("smooths with Wilder's method over the default 14-period", () => {
    // 15 closes: thirteen +1 moves followed by one -1 move.
    // avgGain = 13/14, avgLoss = 1/14, RS = 13 => RSI = 100 - 100/14 = 650/7.
    const values = [...Array.from({ length: 14 }, (_, i) => i + 1), 13];
    expect(values).toHaveLength(15);
    expect(rsi(values)).toBeCloseTo(650 / 7, 10);
  });

  it("returns null when there are not more closes than the period", () => {
    // Wilder's RSI needs `period` changes, i.e. period + 1 closes.
    expect(rsi([1, 2, 3], 3)).toBeNull();
    expect(rsi([1, 2], 3)).toBeNull();
    expect(rsi(Array.from({ length: 14 }, (_, i) => i + 1))).toBeNull();
  });

  it("returns null for an empty series", () => {
    expect(rsi([])).toBeNull();
    expect(rsi([], 3)).toBeNull();
  });

  it("returns 100 for a flat series (no losses, no gains)", () => {
    // Characterises current behaviour: avgLoss === 0 short-circuits to 100.
    expect(rsi([100, 100, 100, 100, 100], 3)).toBe(100);
    expect(rsi(Array.from({ length: 15 }, () => 50))).toBe(100);
  });
});

describe("rebase", () => {
  it("rebases a series to 100 using the first positive value", () => {
    // Anchor 50: [50/50*100, 75/50*100, 100/50*100] = [100, 150, 200].
    expect(rebase([50, 75, 100])).toEqual([100, 150, 200]);
  });

  it("supports a custom base", () => {
    expect(rebase([50, 75, 100], 1)).toEqual([1, 1.5, 2]);
    expect(rebase([10, 20], 50)).toEqual([50, 100]);
  });

  it("skips leading non-positive values when picking the anchor", () => {
    // First positive value is 50: [0, 50, 100] -> [0, 100, 200].
    expect(rebase([0, 50, 100])).toEqual([0, 100, 200]);
  });

  it("returns an empty array for an empty series", () => {
    expect(rebase([])).toEqual([]);
  });

  it("returns the base for every entry when there is no positive value", () => {
    // Characterises current behaviour: with no positive anchor each entry maps to base.
    expect(rebase([0, -5, -10])).toEqual([100, 100, 100]);
    expect(rebase([0, -5], 1)).toEqual([1, 1]);
  });
});

describe("periodReturnPct", () => {
  it("computes the total percentage return from first to last close", () => {
    expect(periodReturnPct([100, 110, 120])).toBeCloseTo(20, 10);
    expect(periodReturnPct([200, 150])).toBeCloseTo(-25, 10);
    expect(periodReturnPct([100, 133])).toBeCloseTo(33, 10);
  });

  it("returns 0 for a single positive close", () => {
    expect(periodReturnPct([50])).toBe(0);
  });

  it("skips leading non-positive closes when picking the first price", () => {
    // First positive close is 100; last is 150 => +50%.
    expect(periodReturnPct([0, 100, 150])).toBeCloseTo(50, 10);
  });

  it("returns null for an empty series or one with no positive close", () => {
    expect(periodReturnPct([])).toBeNull();
    expect(periodReturnPct([0])).toBeNull();
    expect(periodReturnPct([0, -10])).toBeNull();
  });
});

describe("rsiZone", () => {
  it("returns a neutral placeholder for a missing reading", () => {
    expect(rsiZone(null)).toEqual({ label: "-", tone: "neutral" });
  });

  it("labels readings at or above 70 as over", () => {
    expect(rsiZone(70)).toEqual({ label: "70 or above", tone: "over" });
    expect(rsiZone(85.5)).toEqual({ label: "70 or above", tone: "over" });
    expect(rsiZone(100)).toEqual({ label: "70 or above", tone: "over" });
  });

  it("labels readings at or below 30 as under", () => {
    expect(rsiZone(30)).toEqual({ label: "30 or below", tone: "under" });
    expect(rsiZone(14.5)).toEqual({ label: "30 or below", tone: "under" });
    expect(rsiZone(0)).toEqual({ label: "30 or below", tone: "under" });
  });

  it("labels readings strictly between 30 and 70 as neutral", () => {
    expect(rsiZone(50)).toEqual({ label: "between 30 and 70", tone: "neutral" });
    expect(rsiZone(30.01)).toEqual({ label: "between 30 and 70", tone: "neutral" });
    expect(rsiZone(69.99)).toEqual({ label: "between 30 and 70", tone: "neutral" });
  });
});
