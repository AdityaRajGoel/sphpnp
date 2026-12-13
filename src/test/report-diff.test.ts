import { describe, it, expect } from "vitest";
import { reportChanges } from "../../supabase/functions/_shared/report-diff";

const sd = (support: number, resistance: number) => ({
  // Old cached reports still carry these; they must never surface.
  action_verdict: "HOLD", sentiment_score: 50, price_targets: { support, resistance, target_3m: 999 },
});

describe("reportChanges", () => {
  it("returns nothing on a stock's first report", () => {
    expect(reportChanges(null, { sd: sd(90, 110), price: 100 })).toBeNull();
  });

  it("names the levels and price that moved, never a score, verdict or target", () => {
    const out = reportChanges(
      { sd: sd(900, 1000), price: 950, createdAt: "2026-09-18T04:00:00Z" },
      { sd: sd(920, 1000), price: 1000 },
    )!;
    expect(out.since).toBe("2026-09-18T04:00:00Z");
    expect(out.items).toEqual([
      "Support level moved from ₹900 to ₹920",
      "Price up 5.3% since then (₹950 → ₹1000)",
    ]);
  });

  it("says so when nothing material moved", () => {
    expect(reportChanges({ sd: sd(90, 110), price: 100, createdAt: "x" }, { sd: sd(90, 110), price: 100 })!.items).toEqual(["No material change in price or levels"]);
  });
});
