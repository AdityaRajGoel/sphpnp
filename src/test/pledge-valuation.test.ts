import { describe, expect, it } from "vitest";
import { pledgeSentence, pledgeSeries } from "@/lib/pledge-trend";
import { valuationSentence } from "@/lib/valuation-sentence";

const label = (d: string) => d.slice(0, 7);

describe("pledgeSeries", () => {
  it("sorts oldest first, drops blanks and duplicate dates, and keeps the last eight", () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ date: `2025-${String(i + 1).padStart(2, "0")}-30`, pct: i }));
    const out = pledgeSeries([{ date: null, pct: 1 }, { date: "2025-01-30", pct: null }, ...rows.reverse(), { date: "2025-10-30", pct: 99 }]);
    expect(out).toHaveLength(8);
    expect(out[0].date).toBe("2025-03-30");
    expect(out[7]).toEqual({ date: "2025-10-30", pct: 99 });
  });
});

describe("pledgeSentence", () => {
  it("states the change without judging it", () => {
    expect(pledgeSentence([{ date: "2025-12-31", pct: 6.1 }, { date: "2026-09-30", pct: 9.84 }], label)).toBe("9.8% in 2026-09, up from 6.1% in 2025-12.");
    expect(pledgeSentence([{ date: "2025-12-31", pct: 9 }, { date: "2026-09-30", pct: 4 }], label)).toContain("down from 9.0%");
  });
  it("says so when nothing is pledged", () => {
    expect(pledgeSentence([{ date: "a", pct: 0 }, { date: "b", pct: 0 }], label)).toBe("No promoter shares were pledged in any of the last 2 filings.");
  });
  it("needs two filings", () => expect(pledgeSentence([{ date: "a", pct: 3 }], label)).toBeNull());
});

describe("valuationSentence", () => {
  const history = (n: number, last: number) => Array.from({ length: n }, (_, i) => ({ trade_date: `${2015 + Math.floor(i / 250)}-01-${String((i % 28) + 1).padStart(2, "0")}`, pe: i === n - 1 ? last : 10 + (i % 10) }));
  it("names the index, today's P/E and the share of earlier days it is higher than", () => {
    const rows = history(100, 25);
    expect(valuationSentence("Nifty 50", rows)).toBe("Nifty 50 P/E is 25.0, higher than on 100% of days since 2015.");
  });
  it("uses the same wording for a low reading", () => {
    expect(valuationSentence("Nifty 50", history(100, 5))).toBe("Nifty 50 P/E is 5.0, higher than on 0% of days since 2015.");
  });
  it("returns null with too little history", () => expect(valuationSentence("Nifty 50", history(10, 20))).toBeNull());
});
