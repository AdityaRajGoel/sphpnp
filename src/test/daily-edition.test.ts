import { describe, expect, it } from "vitest";
import {
  comingWeek, crores, headline, inShort, isDailyData, longShare, monthGroups, neighbours, noticeText, type DailyData,
} from "@/lib/daily-edition";

const none = { count: 0, valued: 0, amount: null, list: [] };
const day = (o: Partial<DailyData> = {}): DailyData => ({
  indices: [{ name: "Nifty 50", close: 25274.85, changePct: -0.46 }],
  sectors: [{ name: "Nifty IT", close: 1, changePct: 0.5 }, { name: "Nifty Auto", close: 1, changePct: -1 }, { name: "Nifty Metal", close: 1, changePct: -0.2 }],
  breadth: { advances: 1061, declines: 1877, unchanged: 54 },
  flows: { fii: { buy: 13090.16, sell: 8359.14 }, dii: { buy: 14085.27, sell: 16179.36 }, month: null },
  fiiFutures: null, gainers: [], losers: [], traded: [], unusual: { count: 47, list: [] },
  extremes: { highs: 30, lows: 1, considered: 2100, highList: [], lowList: [] },
  orders: { count: 2, valued: 1, amount: 34400900000, list: [{ symbol: "SOLARINDS", name: "SOLAR INDUSTRIES INDIA LIMITED", party: null, amount: 34400900000, salesPct: 34.97, yearEnd: "2026-03-31", url: "https://x" }] },
  acquisitions: none, deals: { bulk: 0, block: 0, list: [] }, results: { count: 0, list: [] }, coming: { events: [], ipos: [] },
  ...o,
});
const nifty = (close: number, changePct: number | null) => day({ indices: [{ name: "Nifty 50", close, changePct }] });

describe("headline", () => {
  it("says the close and the way it moved", () => {
    expect(headline("2026-12-29", day())).toBe("Nifty 50 closed at 25,274.85, down 0.46%.");
    expect(headline("2026-12-29", nifty(25000, 1.2))).toBe("Nifty 50 closed at 25,000.00, up 1.20%.");
  });
  it("calls a move that rounds to nothing unchanged", () => {
    expect(headline("2026-12-29", nifty(25000, -0.001))).toBe("Nifty 50 closed at 25,000.00, unchanged on the day.");
  });
  it("leaves the change out when it is not stored", () => {
    expect(headline("2026-12-29", nifty(25000, null))).toBe("Nifty 50 closed at 25,000.00.");
  });
  it("falls back to the date when the index is not out", () => {
    expect(headline("2026-12-29", day({ indices: [] }))).toBe("NSE session of 29 Dec 2026.");
  });
});

describe("the short lines", () => {
  it("states breadth, money, sectors, extremes and the largest order", () => {
    expect(inShort(day())).toEqual([
      "1,061 stocks rose, 1,877 fell and 54 were unchanged.",
      "Foreign investors (FII) bought a net ₹4,731 crore of shares.",
      "Domestic institutions (DII) sold a net ₹2,094 crore of shares.",
      "Sector indices: 1 rose and 2 fell.",
      "New 52-week highs: 30. New 52-week lows: 1.",
      "Largest order filed with a value: Solar Industries India, ₹3,440 crore.",
    ]);
  });
  it("says flows are not out rather than showing zero", () => {
    const lines = inShort(day({ flows: { fii: null, dii: null, month: null } }));
    expect(lines).toContain("FII and DII cash figures for this day are not out yet.");
    expect(lines.join(" ")).not.toMatch(/₹0/);
  });
  it("gives the one side that is out", () => {
    const lines = inShort(day({ flows: { fii: { buy: 5, sell: 5 }, dii: null, month: null } }));
    expect(lines).toContain("Foreign investors (FII) bought and sold about equal amounts of shares.");
    expect(lines.some((l) => l.startsWith("Domestic"))).toBe(false);
  });
  it("never has more than six lines and omits what is missing", () => {
    expect(inShort(day({ breadth: null, extremes: null, orders: none, sectors: [] }))).toHaveLength(2);
    expect(inShort(day()).length).toBeLessThanOrEqual(6);
  });
});

describe("figures and navigation", () => {
  it("writes crore in Indian grouping, with decimals only when small", () => {
    expect(crores(123456.7)).toBe("₹1,23,457 crore");
    expect(crores(12.345)).toBe("₹12.35 crore");
  });
  it("turns FII index futures into a long share, with the earlier session", () => {
    expect(longShare({ long: 32416, short: 117633, prevLong: 52097, prevShort: 168100, prevDate: "2026-12-28" })).toEqual({ now: expect.closeTo(21.6, 1), before: expect.closeTo(23.7, 1), beforeDate: "2026-12-28" });
    expect(longShare({ long: 1, short: 3, prevLong: null, prevShort: null, prevDate: null })).toEqual({ now: 25, before: null, beforeDate: null });
  });
  const dates = ["2027-01-01", "2026-12-31", "2026-12-29"];
  it("finds the sessions either side", () => {
    expect(neighbours(dates, "2026-12-31")).toEqual({ prev: "2026-12-29", next: "2027-01-01" });
    expect(neighbours(dates, "2027-01-01")).toEqual({ prev: "2026-12-31", next: null });
    expect(neighbours(dates, "2026-12-29")).toEqual({ prev: null, next: "2026-12-31" });
  });
  it("groups sessions by month, newest first", () => {
    expect(monthGroups(dates)).toEqual([{ month: "Jan 2027", dates: ["2027-01-01"] }, { month: "Dec 2026", dates: ["2026-12-31", "2026-12-29"] }]);
  });
  it("keeps the next five trading days, skipping weekends and holidays", () => {
    const coming = { events: [{ date: "2027-01-02", results: 1, other: 0, names: [] }, { date: "2026-12-31", results: 4, other: 1, names: [] }],
      ipos: [{ slug: "a", name: "A", board: "sme", open: "2026-12-28", close: "2026-12-30" }, { slug: "b", name: "B", board: "sme", open: "2027-02-01", close: "2027-02-03" }] };
    const week = comingWeek(coming, "2026-12-29");
    expect(week.days).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-04", "2027-01-05"]);
    expect(week.events.map((e) => e.date)).toEqual(["2026-12-31"]);
    expect(week.ipos.map((i) => i.slug)).toEqual(["a"]);
  });
  it("refuses a stored row that is not a day's figures", () => {
    expect(isDailyData(day())).toBe(true);
    expect(isDailyData({})).toBe(false);
    expect(isDailyData(null)).toBe(false);
  });
});

describe("what a company filed beside its move", () => {
  it("names the filing and its size, the results and the deals", () => {
    expect(noticeText({ kind: "order", party: "X", amount: 6.72e9, url: "https://x" })).toBe("Order won, ₹672 crore");
    expect(noticeText({ kind: "launch", amount: null, url: "https://x" })).toBe("Product launch");
    expect(noticeText({ kind: "started", url: "https://x", later: true })).toBe("Expected to start");
    expect(noticeText({ kind: "results", periodEnd: "2026-09-30" })).toBe("Results for Sept 2026");
    expect(noticeText({ kind: "bulk_deal", count: 1 })).toBe("1 bulk deal");
    expect(noticeText({ kind: "block_deal", count: 3 })).toBe("3 block deals");
  });
});
