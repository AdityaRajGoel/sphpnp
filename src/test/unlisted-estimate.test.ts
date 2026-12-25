import { describe, expect, it } from "vitest";
import { currentEstimate, priceHistoryRows } from "../../supabase/functions/_shared/unlisted-estimate";

const NOW = Date.parse("2026-12-26T03:00:00Z");
const quote = (price: number, as_of: string | null, fetched_at = "2026-12-26T02:30:00Z", company_name = "Acme Limited Unlisted Shares") => ({ company_name, price, as_of, fetched_at });

describe("currentEstimate", () => {
  it("takes the latest dated price, and the lower of two on one day", () => {
    expect(currentEstimate([quote(100, "2026-12-20"), quote(120, "2026-12-26"), quote(110, null)], NOW)).toEqual({ price: 110, asOf: "2026-12-26" });
  });
  it("ignores placeholders and quotes nobody has refreshed", () => {
    expect(currentEstimate([quote(0.01, null), quote(90, null, "2026-12-20T02:30:00Z")], NOW)).toBeNull();
  });
});

describe("priceHistoryRows", () => {
  it("keeps one row per company, dated as its estimate is", () => {
    expect(priceHistoryRows([quote(100, "2026-12-24"), quote(105, "2026-12-25"), quote(7, null, undefined, "Other Pvt Ltd")], new Set(), NOW)).toEqual([
      { match_key: "acme", price_date: "2026-12-25", price: 105 }, { match_key: "other", price_date: "2026-12-26", price: 7 },
    ]);
  });
  it("leaves out companies that have listed and dates still to come", () => {
    expect(priceHistoryRows([quote(100, null)], new Set(["acme"]), NOW)).toEqual([]);
    expect(priceHistoryRows([quote(100, "2027-12-24")], new Set(), NOW)).toEqual([]);
  });
});
