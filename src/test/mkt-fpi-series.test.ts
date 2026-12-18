import { describe, it, expect } from "vitest";
import { fpiClassSeries, type FpiMonthlyRow } from "@/lib/monthly-datasets";

const row = (month: string, equity_cr: number | null): FpiMonthlyRow => ({
  month, partial: false, equity_cr, debt_general_cr: null, debt_vrr_cr: null, debt_far_cr: null, hybrid_cr: null,
  mf_equity_cr: null, mf_debt_cr: null, mf_hybrid_cr: null, mf_solution_cr: null, mf_other_cr: null, aif_cr: null, total_cr: null,
});

describe("FPI equity series", () => {
  it("carries the crore figures through under net_cr, the key the chart's bars read", () => {
    const series = fpiClassSeries([row("2026-10-01", -34843), row("2026-11-01", 156489), row("2026-09-01", null)], "equity");
    expect(series.map((p) => p.net_cr)).toEqual([-34843, 156489]);
  });
});
