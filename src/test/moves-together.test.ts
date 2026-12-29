import { describe, expect, it } from "vitest";
import { extremes, fromMonth, linkWords, monthEndSeries, moveCounts, pairHref, pairLink, pairMoves, rankAgainst, seriesFrom, shadeStep, toGrowth, yearsFrom, type Series } from "@/lib/moves-together";

const month = (i: number) => `${2020 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
/** Levels that follow the given monthly moves from 100. */
const series = (moves: number[], from = 0): Series => moves.reduce((s, m, i) => s.set(month(from + i + 1), s.get(month(from + i))! * (1 + m)), new Map([[month(from), 100]]));
const wave = (n: number) => Array.from({ length: n }, (_, i) => ((i * 7) % 11) / 100 - 0.05);

describe("moves together", () => {
  it("reads a stored growth series month by month", () => {
    const s = seriesFrom({ from: "2025-11", inr: [100000, 101000, 99000] });
    expect([...s]).toEqual([["2025-11", 100000], ["2025-12", 101000], ["2026-01", 99000]]);
    expect(seriesFrom(null).size).toBe(0);
  });
  it("gives 1 for a series with itself and -1 for its mirror", () => {
    const a = series(wave(40));
    expect(pairLink(a, a, 5)!.correlation).toBeCloseTo(1, 10);
    expect(pairLink(a, series(wave(40).map((m) => -m)), 5)!.correlation).toBeCloseTo(-1, 10);
  });
  it("pairs by month, never by position", () => {
    const moves = wave(60);
    const long = series(moves);
    const late = new Map([...long].slice(20));
    const link = pairLink(long, late, 5)!;
    expect(link.correlation).toBeCloseTo(1, 10);
    expect(link).toMatchObject({ months: 40, from: month(21), to: month(60) });
  });
  it("skips a month one side lacks instead of joining across it", () => {
    const a = series(wave(40));
    const b = new Map(a);
    b.delete(month(10));
    expect(pairMoves(a, b, 5)).toHaveLength(38);
  });
  it("keeps to the period and needs 24 shared months", () => {
    const a = series(wave(100));
    expect(pairLink(a, a, 3)!.months).toBe(36);
    expect(pairLink(series(wave(24)), series(wave(24)), 5)!.months).toBe(24);
    expect(pairLink(series(wave(23)), series(wave(23)), 5)).toBeNull();
    expect(pairLink(a, new Map(), 5)).toBeNull();
    expect(pairLink(a, series(Array(100).fill(0)), 5)).toBeNull();
  });
  it("counts the months and finds the best and worst of each", () => {
    const moves = [
      { month: "2026-01", a: 0.1, b: 0.02 }, { month: "2026-02", a: -0.2, b: -0.01 },
      { month: "2026-03", a: 0.05, b: -0.3 }, { month: "2026-04", a: 0, b: 0.4 },
    ];
    expect(moveCounts(moves)).toEqual({ rose: 1, fell: 1, apart: 1, flat: 1 });
    expect(extremes(moves, "a")).toEqual({ best: moves[0], worst: moves[1] });
    expect(extremes(moves, "b")).toEqual({ best: moves[3], worst: moves[2] });
    expect(extremes([], "a")).toBeNull();
  });
  it("words and shades a figure", () => {
    expect([0.9, 0.45, 0.1, -0.29, -0.45, -0.8].map(linkWords)).toEqual(["usually moved the same way", "often moved the same way", "no steady link", "no steady link", "often moved opposite ways", "usually moved opposite ways"]);
    expect([0.05, -0.25, 0.5, 0.7, -0.95].map(shadeStep)).toEqual([0, 1, 2, 3, 4]);
  });
  it("takes month-end levels and the unbroken run for the chart", () => {
    const s = monthEndSeries([{ date: "2026-01-02", close: 5 }, { date: "2026-01-30", close: 6 }, { date: "2026-03-31", close: 8 }, { date: "2026-04-30", close: 10 }]);
    expect([...s]).toEqual([["2026-01", 6], ["2026-03", 8], ["2026-04", 10]]);
    expect(toGrowth(s)).toEqual({ from: "2026-03", inr: [100000, 125000] });
    expect(toGrowth(new Map())).toBeNull();
  });
  it("orders the others by how closely they moved, leaving out itself and short histories", () => {
    const a = series(wave(40));
    const others = { self: a, twin: series(wave(40)), mirror: series(wave(40).map((m) => -m)), short: series(wave(5)) };
    expect(rankAgainst("self", a, new Map(Object.entries(others)), 5).map((r) => r.symbol)).toEqual(["twin", "mirror"]);
  });
  it("keeps the choice in the address", () => {
    expect([null, "3", "10", "7"].map(yearsFrom)).toEqual([5, 3, 10, 5]);
    expect(pairHref("^NSEI", "GC=F", 5)).toBe("/global-markets/moves-together?a=%5ENSEI&b=GC%3DF");
    expect(pairHref("^NSEI", "GC=F", 3)).toBe("/global-markets/moves-together?a=%5ENSEI&b=GC%3DF&y=3");
    expect([...fromMonth(series(wave(6)), month(5)).keys()]).toEqual([month(4), month(5), month(6)]);
  });
});
