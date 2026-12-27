import { describe, expect, it } from "vitest";
import { parseUsDebt, parseUsDebtRate, parseUsHolders, parseUsInterest, usDebtUrl, usInterestUrl } from "../../supabase/functions/_shared/us-debt";
import { usDebtFacts, type DebtPoint } from "@/lib/us-debt";

const answer = (rows: object[]) => ({ data: rows });

describe("the US Treasury's debt figures", () => {
  it("keeps the last working day of each month, in billions of dollars", () => {
    expect(parseUsDebt(answer([
      { record_date: "2026-11-27", tot_pub_debt_out_amt: "40700000000000.10" },
      { record_date: "2026-11-30", tot_pub_debt_out_amt: "40750123456789.10" },
      { record_date: "2026-12-23", tot_pub_debt_out_amt: "40833934536082.87" },
    ]))).toEqual([
      { series: "USDEBT", period: "2026-11-30", value: 40750.1 },
      { series: "USDEBT", period: "2026-12-23", value: 40833.9 },
    ]);
  });
  it("reads the average interest rate, and skips a month without one", () => {
    expect(parseUsDebtRate(answer([{ record_date: "2026-11-30", avg_interest_rate_amt: "3.627" }, { record_date: "2026-10-31", avg_interest_rate_amt: "null" }])))
      .toEqual([{ series: "USDEBTRATE", period: "2026-11-30", value: 3.627 }]);
  });
  it("adds up every kind of interest paid in a month", () => {
    expect(parseUsInterest(answer([
      { record_date: "2026-11-30", month_expense_amt: "100000000000.00" },
      { record_date: "2026-11-30", month_expense_amt: "29700000000.00" },
      { record_date: "2026-11-30", month_expense_amt: "null" },
      { record_date: "2026-10-31", month_expense_amt: "-500000000.00" },
      { record_date: "2026-10-31", month_expense_amt: "116000000000.00" },
    ]))).toEqual([{ series: "USINTEREST", period: "2026-10-31", value: 115.5 }, { series: "USINTEREST", period: "2026-11-30", value: 129.7 }]);
  });
  it("takes nothing from an answer of another shape", () => {
    for (const parse of [parseUsDebt, parseUsDebtRate, parseUsInterest]) expect(parse({ error: "Invalid" })).toEqual([]);
    expect(parseUsHolders("<html>Not found</html>")).toEqual([]);
  });
  it("asks for ten years in one page", () => {
    expect(usDebtUrl("2016-01-01")).toContain("record_date:gte:2016-01-01");
    expect(usInterestUrl("2016-01-01")).toContain("page%5Bsize%5D=10000");
  });
  it("reads who holds the bonds, by month, with the total", () => {
    const text = ["Table 5: Major Foreign Holders of Treasury Securities\t\t", "Billions of dollars\t\t", "\t\t", "Country\t2026-10\t2026-09", "Japan\t1094.0\t1063.1", "China, Mainland\t558.7\t563.9", "India\t222.6\t", "All Other\t1880.0\t1846.0", "Grand Total\t9326.0\t9241.2", "Of Which: Foreign Official\t3700.7\t3674.7", "\t\t", "The data in this table are collected primarily from U.S.-based custodians\t\t"].join("\n");
    const rows = parseUsHolders(text);
    expect(rows).toContainEqual({ series: "USHOLDER:China, Mainland", period: "2026-10-01", value: 558.7 });
    expect(rows).toContainEqual({ series: "USHOLDER:Grand Total", period: "2026-09-01", value: 9241.2 });
    expect(rows.filter((r) => r.series === "USHOLDER:India")).toHaveLength(1);
    expect(rows.some((r) => /Other|Of Which|data in/.test(r.series))).toBe(false);
  });
});

describe("what the page says about the debt", () => {
  const month = (i: number) => new Date(Date.UTC(2024, i, 28)).toISOString().slice(0, 10);
  const points: DebtPoint[] = [
    ...Array.from({ length: 24 }, (_, i) => ({ series: "USDEBT", period: month(i), value: 36000 + i * 200 })),
    ...Array.from({ length: 24 }, (_, i) => ({ series: "USINTEREST", period: month(i), value: i < 12 ? 90 : 110 })),
    { series: "USDEBTRATE", period: "2025-12-31", value: 3.6 },
    { series: "USHOLDER:Japan", period: "2024-12-01", value: 1000 }, { series: "USHOLDER:Japan", period: "2025-12-01", value: 1100 },
    { series: "USHOLDER:India", period: "2024-12-01", value: 200 }, { series: "USHOLDER:India", period: "2025-12-01", value: 220 },
    { series: "USHOLDER:Norway", period: "2025-12-01", value: 500 },
    { series: "USHOLDER:Sweden", period: "2024-12-01", value: 90 },
    { series: "USHOLDER:Grand Total", period: "2025-12-01", value: 9000 },
  ];
  const facts = usDebtFacts(points)!;
  it("gives the debt with its change over a year, and a line of month ends", () => {
    expect(facts.debt).toEqual({ period: "2025-12-28", value: 40600, yearAgo: 38200 });
    expect(facts.trend).toHaveLength(24);
  });
  it("adds up twelve months of interest beside the twelve before", () => {
    expect(facts.interest).toEqual({ period: "2025-12-28", value: 1320, yearAgo: 1080 });
  });
  it("ranks the holders in the newest month, and leaves out a country no longer listed", () => {
    expect(facts.holders.map((h) => [h.country, h.value, h.yearAgo])).toEqual([["Japan", 1100, 1000], ["Norway", 500, null], ["India", 220, 200]]);
    expect(facts.foreign).toEqual({ period: "2025-12-01", value: 9000 });
  });
  it("keeps one point a month when a half-finished month was stored twice", () => {
    const twice = usDebtFacts([...points, { series: "USDEBT", period: "2025-12-15", value: 1 }])!;
    expect(twice.debt.value).toBe(40600);
    expect(twice.trend).toHaveLength(24);
  });
  it("says nothing without the debt itself", () => expect(usDebtFacts([])).toBeNull());
  it("does not add up a year with a month missing", () => {
    expect(usDebtFacts(points.filter((p) => !(p.series === "USINTEREST" && p.period.startsWith("2025-06"))))!.interest).toBeNull();
  });
});
