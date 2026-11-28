import { describe, expect, it } from "vitest";
import { parseVix } from "../../supabase/functions/_shared/market-files";

describe("parseVix", () => {
  it("reads India VIX from NSE's allIndices, as NSE published it", () => {
    const raw = {
      timestamp: "27-Nov-2026 15:30",
      data: [
        { key: "BROAD MARKET INDICES", index: "NIFTY 50", last: 25607.2, variation: -277.3, percentChange: -1.07, previousClose: 25884.5 },
        { key: "BROAD MARKET INDICES", index: "INDIA VIX", indexSymbol: "INDIA VIX", last: 16.68, variation: -0.16, percentChange: -0.95, previousClose: 16.84 },
      ],
    };
    expect(parseVix(raw)).toEqual({ last: 16.68, change: -0.16, change_pct: -0.95, prev_close: 16.84, as_of: "2026-11-27T10:00:00.000Z" });
  });

  it("gives nothing for a response without VIX rather than a zero", () => {
    expect(parseVix({ data: [{ index: "NIFTY 50", last: 1 }] })).toBeNull();
    expect(parseVix(null)).toBeNull();
  });
});
