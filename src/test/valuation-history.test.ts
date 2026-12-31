import { describe, expect, it } from "vitest";
import { buildValuationHistory, epsQuarters, weeklyCloses, type Quarter } from "@/lib/valuation-history";

const ENDS = ["2023-09-30", "2023-12-31", "2024-03-31", "2024-06-30", "2024-09-30", "2024-12-31", "2025-03-31", "2025-06-30"];
const grid = (eps: (number | null)[], profit: (number | null)[] = eps.map((e) => (e === null ? null : e * 100))) => ({
  period_ends: ENDS.slice(0, eps.length),
  rows: [{ label: "Net Profit", values: profit }, { label: "EPS in Rs", values: eps }],
});
const quarters = (eps: (number | null)[]): Quarter[] => epsQuarters(grid(eps), [], [], "2026-01-01");

/** A close every Friday from `from`. */
const fridays = (from: string, weeks: number, close = 100) =>
  Array.from({ length: weeks }, (_, i) => ({ date: new Date(Date.parse(from) + i * 7 * 86_400_000).toISOString().slice(0, 10), close }));

describe("epsQuarters", () => {
  it("uses the filing day, and 60 days after the quarter when there is none", () => {
    const q = epsQuarters(grid([1, 2]), [{ period_end: "2023-09-30", filed_at: "2023-10-10T19:00:00+00:00" }], [], "2024-01-01");
    expect(q[0].known).toBe("2023-10-11");
    expect(q[1].known).toBe("2024-02-29");
  });
  it("restates quarters the results table left on the old share count", () => {
    const q = epsQuarters(grid([20, 20, 10, 10], [2000, 2000, 2000, 2000]), [], [{ ex_date: "2024-02-01", description: "Bonus 1:1" }], "2025-01-01");
    expect(q.map((x) => x.eps)).toEqual([10, 10, 10, 10]);
  });
  it("leaves restated quarters alone", () => {
    const q = epsQuarters(grid([10, 10, 10, 10]), [], [{ ex_date: "2024-02-01", description: "Bonus 1:1" }], "2025-01-01");
    expect(q.map((x) => x.eps)).toEqual([10, 10, 10, 10]);
  });
  it("restates everything for a split after the table was fetched", () => {
    const q = epsQuarters(grid([10, 10]), [], [{ ex_date: "2024-05-01", description: "Bonus 1:1" }], "2024-04-01");
    expect(q.map((x) => x.eps)).toEqual([5, 5]);
  });
});

describe("weeklyCloses", () => {
  it("keeps the last close of each week", () => {
    expect(weeklyCloses([{ date: "2025-01-06", close: 1 }, { date: "2025-01-10", close: 2 }, { date: "2025-01-13", close: 3 }]))
      .toEqual([{ date: "2025-01-10", close: 2 }, { date: "2025-01-13", close: 3 }]);
  });
});

describe("buildValuationHistory", () => {
  it("divides each week's close by the four quarters known then", () => {
    const h = buildValuationHistory(quarters([1, 1, 1, 2, 3]), fridays("2024-09-06", 60), 100 / 7)!;
    expect(h.points[0].pe).toBeCloseTo(20); // four quarters to June 2024: 5
    expect(h.latest).toBeCloseTo(100 / 7); // to September 2024: 7
    expect(h.low.pe).toBeCloseTo(100 / 7);
    expect(h.high).toEqual({ pe: 20, date: "2024-09-06" });
    expect(h.weeks).toBe(60);
    expect(h.months).toBe(14);
  });
  it("leaves a gap over a loss and says when", () => {
    const h = buildValuationHistory(quarters([1, 1, 1, 1, -5, 4, 4, 4]), fridays("2024-09-06", 100), 100 / 7)!;
    expect(h.points.some((p) => p.pe === null)).toBe(true);
    expect(h.losses).toHaveLength(1);
    expect(h.losses[0].from < h.losses[0].to).toBe(true);
  });
  it("renders nothing below 40 weeks of P/E", () => {
    expect(buildValuationHistory(quarters([1, 1, 1, 1]), fridays("2024-09-06", 39), 25)).toBeNull();
  });
  it("does not add up four quarters with a hole in them", () => {
    expect(buildValuationHistory(quarters([1, null, 1, 1, 1, 1]), fridays("2023-10-06", 80), 25)).toBeNull();
  });
  it("renders nothing when it cannot agree with the P/E on the page", () => {
    const q = quarters([1, 1, 1, 1]);
    expect(buildValuationHistory(q, fridays("2024-09-06", 60), 40)).toBeNull();
    expect(buildValuationHistory(q, fridays("2024-09-06", 60), null)).toBeNull();
  });
  it("shows the past of a company that makes a loss today", () => {
    const h = buildValuationHistory(quarters([1, 1, 1, 1, 1, 1, 1, -10]), fridays("2024-09-06", 80), null)!;
    expect(h.latest).toBeNull();
  });
});
