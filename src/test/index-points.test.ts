import { describe, expect, it } from "vitest";
import { indexPoints } from "@/lib/index-points";

const weights = new Map([["A", 60], ["B", 40]]);

describe("indexPoints", () => {
  it("shares the index's move out by weight", () => {
    // A up 1% at 60% and B down 0.5% at 40%: 10,000 goes up by 60 and down by 20.
    const move = indexPoints([{ symbol: "A", close: 101, prev_close: 100 }, { symbol: "B", close: 199, prev_close: 200 }], weights, { close: 10_040, prev: 10_000 });
    expect(move?.stocks.map((s) => [s.symbol, Math.round(s.points)])).toEqual([["A", 60], ["B", -20]]);
    expect(move).toMatchObject({ rose: 1, fell: 1 });
    expect(Math.round(move!.added)).toBe(60);
  });

  it("says nothing on a day a member split, when its price fell without the index falling", () => {
    expect(indexPoints([{ symbol: "A", close: 20, prev_close: 100 }, { symbol: "B", close: 200, prev_close: 200 }], weights, { close: 10_000, prev: 10_000 })).toBeNull();
  });

  it("says nothing when a member has no price", () => {
    expect(indexPoints([{ symbol: "A", close: 100, prev_close: 100 }], weights, { close: 10_000, prev: 10_000 })).toBeNull();
  });
});
