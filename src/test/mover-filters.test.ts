import { describe, expect, it } from "vitest";
import type { Mover } from "@/lib/market-data";
import type { CapBucket, MoverRow } from "@/lib/home-movers";
import { rankPeriod, type PeriodChange } from "@/lib/period-returns";
import { tradedAt } from "@/lib/movers-universe";
import { NO_FILTER, filterListed, filterSearch, isFiltered, rankUniverse, readFilter, withListing, type MoverPool } from "@/lib/mover-filters";

const row = (symbol: string, over: Partial<MoverRow> = {}): MoverRow => ({
  symbol, name: `${symbol} Ltd`, price: 100, change_pct: 1, market_cap: 1000, volume: 1_000_000, high_52: 120, low_52: 80,
  updated_at: "2027-01-01T10:00:00Z", ...over,
});
const mover = (symbol: string, over: Partial<Mover> = {}): Mover => ({
  symbol, name: null, price: 100, change_pct: 1, value_cr: null, volume: null, volume_vs_week: null, ...over,
});
const pool = (rows: MoverRow[], caps: [string, CapBucket][] = [], fno: string[] = [], members: string[] | null = null): MoverPool => ({
  rows, caps: new Map(caps), fno: new Set(fno), members: members && new Set(members),
});

describe("readFilter and filterSearch", () => {
  it("reads a shared link and writes the same one back", () => {
    const search = "segment=fno&size=mid&index=nifty-bank&traded=10";
    const filter = readFilter(new URLSearchParams(search));
    expect(filter).toEqual({ segment: "fno", cap: "mid", index: "NIFTY BANK", minValueCr: 10, period: "1d" });
    expect(filterSearch(filter)).toBe(`?${search}`);
  });

  it("ignores values it does not offer", () => {
    expect(readFilter(new URLSearchParams("segment=x&size=huge&index=nope&traded=-5&period=9y"))).toEqual(NO_FILTER);
  });

  it("keeps a period in the address", () => {
    expect(readFilter(new URLSearchParams("period=3m"))).toEqual({ ...NO_FILTER, period: "3m" });
    expect(filterSearch({ ...NO_FILTER, period: "3m", segment: "fno" })).toBe("?period=3m&segment=fno");
  });

  it("adds nothing to the address when no filter is set", () => {
    expect(filterSearch(NO_FILTER)).toBe("");
    expect(isFiltered(NO_FILTER)).toBe(false);
    expect(isFiltered({ ...NO_FILTER, minValueCr: 1 })).toBe(true);
  });
});

describe("rankUniverse", () => {
  const rows = [row("BIG", { change_pct: 2 }), row("MID", { change_pct: 5 }), row("TINY", { change_pct: 9, volume: 10 }), row("DOWN", { change_pct: -3 })];

  it("ranks the gainers inside the segment", () => {
    const p = pool(rows, [], ["BIG", "DOWN"]);
    expect(rankUniverse(p, "gainers", { ...NO_FILTER, segment: "fno" }).map((m) => m.symbol)).toEqual(["BIG"]);
    expect(rankUniverse(p, "gainers", { ...NO_FILTER, segment: "cash" }).map((m) => m.symbol)).toEqual(["TINY", "MID"]);
  });

  it("applies size, index and traded value together", () => {
    const p = pool(rows, [["BIG", "large"], ["MID", "mid"], ["TINY", "mid"]], [], ["MID", "TINY"]);
    expect(rankUniverse(p, "gainers", { ...NO_FILTER, cap: "mid", index: "NIFTY BANK", minValueCr: 1 }).map((m) => m.symbol)).toEqual(["MID"]);
  });

  it("carries the traded value in crore", () => {
    expect(rankUniverse(pool(rows), "losers", NO_FILTER)[0]).toMatchObject({ symbol: "DOWN", value_cr: 10, volume: 1_000_000, name: "DOWN Ltd" });
  });
});

describe("rankPeriod", () => {
  const change = (symbol: string, pct: number, close = 50): PeriodChange => ({ symbol, trade_date: "2027-01-01", close, pct });
  const rows = [row("BIG", { change_pct: -1 }), row("MID"), row("TINY", { volume: 10 })];
  const changes = [change("BIG", 12), change("MID", 30, 75), change("TINY", 90), change("DROPPED", 500)];

  it("ranks by the period's change, at the period's closing price, leaving out a stock we do not list", () => {
    const ranked = rankPeriod(pool(rows), changes, "gainers", NO_FILTER);
    expect(ranked.map((m) => m.symbol)).toEqual(["TINY", "MID", "BIG"]);
    expect(ranked[1]).toMatchObject({ price: 75, change_pct: 30 });
  });

  it("applies the other filters, with traded value from the latest day", () => {
    const p = pool(rows, [["BIG", "large"], ["MID", "mid"], ["TINY", "mid"]], ["BIG"], ["BIG", "TINY"]);
    expect(rankPeriod(p, changes, "gainers", { ...NO_FILTER, minValueCr: 1 }).map((m) => m.symbol)).toEqual(["BIG"]);
    expect(rankPeriod(p, changes, "gainers", { ...NO_FILTER, cap: "mid" }).map((m) => m.symbol)).toEqual(["TINY"]);
    expect(rankPeriod(p, changes, "losers", NO_FILTER)).toEqual([]);
  });
});

describe("filterListed", () => {
  it("narrows NSE's own list and keeps its order", () => {
    const list = [mover("C"), mover("A"), mover("B")];
    const p = pool([row("A"), row("B"), row("C")], [["A", "small"], ["C", "small"], ["B", "large"]]);
    expect(filterListed(list, p, { ...NO_FILTER, cap: "small" }).map((m) => m.symbol)).toEqual(["C", "A"]);
  });

  it("uses NSE's traded value first and ours when NSE gives none", () => {
    const list = [mover("A", { value_cr: 0.5 }), mover("B"), mover("UNKNOWN")];
    expect(filterListed(list, pool([row("A"), row("B")]), { ...NO_FILTER, minValueCr: 1 }).map((m) => m.symbol)).toEqual(["B"]);
  });
});

describe("withListing", () => {
  const listing = { names: new Map([["UEL", "Ujaas Energy Limited"]]), funds: new Set(["MOGSEC"]) };

  it("drops funds and government bonds, and names the companies NSE leaves unnamed", () => {
    const list = [mover("UEL"), mover("MOGSEC", { name: "Motilal Oswal G-Sec ETF" }), mover("698GR2054")];
    expect(withListing(list, listing)).toEqual([mover("UEL", { name: "Ujaas Energy Limited" })]);
  });

  it("keeps a company that listed too recently for our lists, and one whose symbol starts with a number", () => {
    const list = [mover("KBUILD"), mover("3PLAND"), mover("21STCENMGM")];
    expect(withListing(list, listing)).toEqual(list);
    expect(withListing(list, undefined)).toEqual(list);
  });
});

describe("tradedAt", () => {
  it("gives the close for a refresh after 3:30 pm and the refresh itself during the session", () => {
    expect(tradedAt("2027-01-01T15:07:59.542+00:00")).toBe("2027-01-01T10:00:00.000Z");
    expect(tradedAt("2027-01-01T06:00:00Z")).toBe("2027-01-01T06:00:00Z");
    expect(tradedAt("")).toBeNull();
  });
});
