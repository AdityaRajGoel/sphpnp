import { describe, expect, it } from "vitest";
import { crores, growth, largestChange, rangeText, readSeason, type SeasonRow } from "@/lib/results-season";

const row = (o: Partial<SeasonRow>): SeasonRow => ({
  quarter: "2026-09-30", sector: "Auto", lender: false, expected: 10, filed: 10, compared: 10, jumped: 0,
  sales_now: 120, sales_before: 100, profit_now: 11, profit_before: 10, profit_up: 6, profit_down: 4,
  top_symbol: "AAA", top_now: 5, top_before: 4, fetched_at: "2026-12-20T00:00:00Z", ...o,
});

describe("growth", () => {
  it("has no percentage when either total is a loss, zero or missing", () => {
    expect(growth(120, 100)).toBeCloseTo(20);
    expect(growth(10, -5)).toBeNull();
    expect(growth(-5, 10)).toBeNull();
    expect(growth(10, 0)).toBeNull();
    expect(growth(null, 10)).toBeNull();
  });
});

describe("crores", () => {
  it("writes lakh crore from one lakh, and keeps the sign of a loss", () => {
    expect(crores(5308528.6)).toBe("₹53.09 lakh crore");
    expect(crores(8030)).toBe("₹8,030 crore");
    expect(crores(-5451)).toBe("−₹5,451 crore");
  });
});

describe("readSeason", () => {
  it("returns null without rows", () => {
    expect(readSeason([])).toBeNull();
  });

  it("adds the market, keeping lenders' interest income out of sales", () => {
    const s = readSeason([row({}), row({ sector: "", jumped: 2, compared: 7, filed: 10 }), row({ sector: "Banking", lender: true, sales_now: "50" as never, sales_before: "40" as never })])!;
    expect(s.early).toBe(false);
    expect(s.shown.all).toMatchObject({ filed: 30, expected: 30, compared: 27, jumped: 2, otherOut: 1, profitNow: 33 });
    expect(s.shown.companies.salesNow).toBe(240);
    expect(s.shown.lenders.salesNow).toBe(50);
    expect(s.shown.companyLines.map((l) => l.sector)).toEqual(["Auto", ""]);
    expect(s.shown.lenderLines.map((l) => l.sector)).toEqual(["Banking"]);
  });

  it("shows the quarter before while only a few have filed the new one", () => {
    const s = readSeason([row({}), row({ quarter: "2026-12-31", filed: 1, compared: 1, sales_now: null })])!;
    expect(s.early).toBe(true);
    expect(s.newest.quarter).toBe("2026-12-31");
    expect(s.newest.all.filed).toBe(1);
    expect(s.shown.quarter).toBe("2026-09-30");
  });

  it("still reads when the only quarter is barely filed, and has no totals rather than zeros", () => {
    const s = readSeason([row({ quarter: "2026-12-31", filed: 0, compared: 0, sales_now: null, sales_before: null, profit_now: null, profit_before: null })])!;
    expect(s.early).toBe(true);
    expect(s.shown.all.salesNow).toBeNull();
    expect(s.shown.all.profitNow).toBeNull();
  });

  it("names the largest single change only when it is a big part of the total, and keeps the newest read date", () => {
    const s = readSeason([row({ profit_before: 98527, profit_now: 20678, top_symbol: "TMPV", top_before: 76248, top_now: -5451 }), row({ sector: "IT", fetched_at: "2026-12-28T00:00:00Z" })])!;
    const [auto, it_] = s.shown.companyLines;
    expect(largestChange(auto.totals)).toBe(true);
    expect(largestChange(it_.totals)).toBe(false);
    expect(rangeText(auto.totals.top!.before, auto.totals.top!.now)).toBe("₹76,248 crore to −₹5,451 crore");
    expect(s.asOf).toBe("2026-12-28T00:00:00Z");
  });
});
