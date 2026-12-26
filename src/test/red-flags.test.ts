import { describe, it, expect } from "vitest";
import { redFlags, type RedFlagInputs } from "../../supabase/functions/_shared/red-flags";

const NOW = Date.parse("2026-09-21T06:00:00Z");
const none: RedFlagInputs = { pledges: [], holdings: [], trades: [], surveillance: [], filings: [] };
const ids = (i: Partial<RedFlagInputs>) => redFlags({ ...none, ...i }, NOW).map((f) => f.id);

describe("exchange disclosures", () => {
  it("lists nothing for a company with nothing on record", () => {
    expect(redFlags(none, NOW)).toEqual([]);
  });

  it("lists a pledge that rose, and any pledge of 25% or more", () => {
    expect(ids({ pledges: [{ shp_date: "2026-06-30", pledged_pct_of_promoter: 5 }, { shp_date: "2026-03-31", pledged_pct_of_promoter: 2 }] })).toEqual(["pledge"]);
    expect(ids({ pledges: [{ shp_date: "2026-06-30", pledged_pct_of_promoter: 30 }] })).toEqual(["pledge"]);
    expect(ids({ pledges: [{ shp_date: "2026-06-30", pledged_pct_of_promoter: 5 }, { shp_date: "2026-03-31", pledged_pct_of_promoter: 5 }] })).toEqual([]);
  });

  it("counts only promoter open-market sales inside 90 days", () => {
    const sale = (value: number, mode = "Market Sale", traded_to = "2026-09-01", category = "Promoter Group") => ({ category, transaction: "sell", mode, value, traded_to });
    expect(ids({ trades: [sale(2e7)] })).toEqual(["promoter-selling"]);
    expect(ids({ trades: [sale(2e7, "Inter-se-Transfer")] })).toEqual([]);
    expect(ids({ trades: [sale(2e7, "Market Sale", "2026-05-01")] })).toEqual([]);
    expect(ids({ trades: [sale(2e7, "Market Sale", "2026-09-01", "Employees")] })).toEqual([]);
  });

  it("lists a promoter holding two points or more lower", () => {
    expect(ids({ holdings: [{ quarter_end: "2026-06-30", promoter_pct: 48 }, { quarter_end: "2025-06-30", promoter_pct: 50.5 }] })).toEqual(["holding-drop"]);
    expect(redFlags({ ...none, holdings: [{ quarter_end: "2026-06-30", promoter_pct: 48 }, { quarter_end: "2025-03-31", promoter_pct: 50.5 }] }, NOW)[0].detail)
      .toBe("48.00%, 2.50 pts lower than on 31 Mar 2025");
  });

  it("orders by date, newest first, and ignores routine and old filings", () => {
    expect(ids({
      surveillance: [{ flag: "asm_long", stage: "Stage 1", as_of: "2026-09-19" }],
      filings: [
        { subject: "Resignation of Statutory Auditor", critical: false, published_at: "2026-09-10T10:00:00Z" },
        { subject: "Shareholder Meeting / Postal Ballot-Outcome of AGM", critical: true, published_at: "2026-09-11T10:00:00Z" },
        { subject: "Resignation of Statutory Auditor", critical: true, published_at: "2026-07-01T10:00:00Z" },
        { subject: "Notice In Accordance With NCLT Order Regarding Merger Of A Subsidiary", critical: false, published_at: "2026-09-13T10:00:00Z" },
      ],
    })).toEqual(["surveillance-asm_long", "filing-2026-09-10T10:00:00Z"]);
  });

  it("carries no grading words", () => {
    const all = redFlags({
      ...none,
      pledges: [{ shp_date: "2026-06-30", pledged_pct_of_promoter: 30 }],
      trades: [{ category: "Promoter", transaction: "sell", mode: "Market Sale", value: 5e8, traded_to: "2026-09-01" }],
      surveillance: [{ flag: "gsm", stage: "Stage 2", as_of: "2026-09-19" }, { flag: "fo_ban", stage: null, as_of: "2026-09-19" }],
    }, NOW);
    for (const f of all) {
      expect(f).not.toHaveProperty("severity");
      expect(`${f.title} ${f.detail}`).not.toMatch(/\b(high|weak|red flag|warning|risky|danger)\b/i);
    }
  });
});
