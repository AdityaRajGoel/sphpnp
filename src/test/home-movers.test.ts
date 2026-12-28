import { describe, it, expect } from "vitest";
import { breadthCounts, capBuckets, latestSession, pickMovers, type MoverRow } from "@/lib/home-movers";

const row = (symbol: string, over: Partial<MoverRow> = {}): MoverRow => ({
  symbol,
  name: symbol,
  price: 100,
  change_pct: 0,
  market_cap: 1000,
  volume: 1000,
  high_52: 120,
  low_52: 80,
  updated_at: "2026-12-11T06:00:00Z",
  ...over,
});

describe("capBuckets", () => {
  it("ranks by market cap: 1-100 large, 101-250 mid, 251+ small", () => {
    // Arrange: 300 stocks with distinct caps, plus one without a cap
    const rows = Array.from({ length: 300 }, (_, i) => row(`S${i + 1}`, { market_cap: 300 - i }));
    rows.push(row("NOCAP", { market_cap: 0 }));

    // Act
    const caps = capBuckets(rows);

    // Assert
    expect(caps.get("S1")).toBe("large");
    expect(caps.get("S100")).toBe("large");
    expect(caps.get("S101")).toBe("mid");
    expect(caps.get("S250")).toBe("mid");
    expect(caps.get("S251")).toBe("small");
    expect(caps.has("NOCAP")).toBe(false);
  });

  it("does not reorder its input", () => {
    const rows = [row("A", { market_cap: 1 }), row("B", { market_cap: 2 })];
    capBuckets(rows);
    expect(rows.map((r) => r.symbol)).toEqual(["A", "B"]);
  });
});

describe("latestSession", () => {
  it("keeps priced rows from the newest trading session only", () => {
    // Arrange: LATE was refreshed at 01:30 IST on the 11th, before that day's market opened, so it holds the 10th's move
    const rows = [
      row("LIVE", { updated_at: "2026-12-11T06:00:00Z" }),
      row("LATE", { updated_at: "2026-12-10T20:00:00Z" }),
      row("EOD", { updated_at: "2026-12-10T10:00:00Z" }),
      row("UNPRICED", { price: 0 }),
      row("BADTIME", { updated_at: "" }),
    ];

    // Act
    const session = latestSession(rows);

    // Assert
    expect(session.map((r) => r.symbol)).toEqual(["LIVE"]);
  });

  it("returns nothing for an empty set", () => {
    expect(latestSession([])).toEqual([]);
  });

  it("keeps the whole list while an overnight refresh is half done", () => {
    // One row refreshed at 23:50 IST, one at 00:05 IST: both carry the same session's close.
    const rows = [row("BEFORE", { updated_at: "2026-12-28T18:20:00Z" }), row("AFTER", { updated_at: "2026-12-28T18:35:00Z" })];
    expect(latestSession(rows).map((r) => r.symbol)).toEqual(["BEFORE", "AFTER"]);
  });
});

describe("pickMovers", () => {
  const rows = [
    row("UP1", { change_pct: 5, price: 10, volume: 100 }),
    row("UP2", { change_pct: 2, price: 1000, volume: 1000 }),
    row("FLAT", { change_pct: 0, price: 500, volume: 10 }),
    row("DN1", { change_pct: -1, price: 50, volume: 50 }),
    row("DN2", { change_pct: -7, price: 20, volume: 20 }),
  ];
  const caps = new Map([["UP1", "large"], ["UP2", "mid"], ["DN1", "large"], ["DN2", "small"]] as const);
  const fno = new Set(["UP2", "DN2"]);

  it("lists gainers by change, largest first, excluding flat and falling stocks", () => {
    const out = pickMovers(rows, caps, fno, { list: "gainers", segment: "all", cap: "all" });
    expect(out.map((r) => r.symbol)).toEqual(["UP1", "UP2"]);
  });

  it("lists losers by change, largest fall first", () => {
    const out = pickMovers(rows, caps, fno, { list: "losers", segment: "all", cap: "all" });
    expect(out.map((r) => r.symbol)).toEqual(["DN2", "DN1"]);
  });

  it("lists the most active by traded value (price x volume)", () => {
    const out = pickMovers(rows, caps, fno, { list: "active", segment: "all", cap: "all" }, 3);
    expect(out.map((r) => r.symbol)).toEqual(["UP2", "FLAT", "DN1"]);
  });

  it("filters by F&O segment and cap bucket together", () => {
    expect(pickMovers(rows, caps, fno, { list: "losers", segment: "fno", cap: "all" }).map((r) => r.symbol)).toEqual(["DN2"]);
    expect(pickMovers(rows, caps, fno, { list: "gainers", segment: "all", cap: "large" }).map((r) => r.symbol)).toEqual(["UP1"]);
    expect(pickMovers(rows, caps, fno, { list: "gainers", segment: "fno", cap: "large" })).toEqual([]);
  });

  it("caps the list at n and leaves its input untouched", () => {
    const before = rows.map((r) => r.symbol);
    const out = pickMovers(rows, caps, fno, { list: "active", segment: "all", cap: "all" }, 2);
    expect(out).toHaveLength(2);
    expect(rows.map((r) => r.symbol)).toEqual(before);
  });
});

describe("breadthCounts", () => {
  it("counts advances, declines, unchanged and 52-week extremes", () => {
    // Arrange
    const rows = [
      row("A", { change_pct: 1, price: 120, high_52: 120 }),
      row("B", { change_pct: 2 }),
      row("C", { change_pct: -1, price: 80, low_52: 80 }),
      row("D", { change_pct: 0 }),
      row("E", { change_pct: 0.5, price: 50, high_52: 0, low_52: 0 }),
    ];

    // Act
    const b = breadthCounts(rows);

    // Assert
    expect(b).toEqual({ total: 5, advances: 3, declines: 1, unchanged: 1, highs: 1, lows: 1 });
  });

  it("counts a stock whose day's high or low set the 52-week mark, as the live high_52 already includes today", () => {
    // Arrange: live rows carry the session's range; end-of-day rows have it as 0
    const rows = [
      row("TOUCHED_HIGH", { price: 118, high_52: 120, day_high: 120 }),
      row("TOUCHED_LOW", { price: 82, low_52: 80, day_low: 80 }),
      row("NO_RANGE", { price: 110, high_52: 120, low_52: 80, day_high: 0, day_low: 0 }),
    ];

    // Act
    const b = breadthCounts(rows);

    // Assert
    expect(b.highs).toBe(1);
    expect(b.lows).toBe(1);
  });
});
