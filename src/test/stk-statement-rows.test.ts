import { describe, expect, it } from "vitest";
import { hasFinancingProfit, withComputedGrowth } from "@/lib/stock-statement-rows";
import type { StatementGrid } from "@/lib/statements";

const grid = (over: Partial<StatementGrid>, yoy: (number | null)[]): StatementGrid => ({
  statement: "quarter_results",
  periods: ["Jun 2023", "Sep 2023", "Dec 2023", "Mar 2024", "Jun 2024", "Sep 2024"],
  period_ends: [],
  rows: [
    { label: "Sales", values: [100, 110, 120, 130, 130, 143] },
    { label: "YoY Sales growth", values: yoy },
  ],
  verified: true,
  fetched_at: "2026-01-01",
  ...over,
});

describe("withComputedGrowth", () => {
  it("computes YoY from the quarter four columns back and never emits a stray 0", () => {
    const out = withComputedGrowth(grid({}, [null, null, null, null, null, 0]));
    const row = out.rows.find((r) => r.label === "YoY Sales growth %")!;
    expect(row.values).toEqual([null, null, null, null, 30, 30]);
  });
  it("drops the row when no column can be computed", () => {
    const out = withComputedGrowth(grid({ periods: ["a", "b", "c"], rows: [{ label: "Sales", values: [1, 2, 3] }, { label: "YoY Sales growth", values: [0, 0, 0] }] }, []));
    expect(out.rows.map((r) => r.label)).toEqual(["Sales"]);
  });
  it("leaves grids without the row untouched", () => {
    const g = grid({ rows: [{ label: "Sales", values: [1] }] }, []);
    expect(withComputedGrowth(g)).toBe(g);
  });
  it("detects bank financing profit", () => {
    expect(hasFinancingProfit(grid({ rows: [{ label: "Financing Profit", values: [1] }] }, []))).toBe(true);
    expect(hasFinancingProfit(grid({}, []))).toBe(false);
  });
});
