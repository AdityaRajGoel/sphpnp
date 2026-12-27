import { describe, expect, it } from "vitest";
import {
  axisText, changeText, figureText, monthFigures, monthsLabel, quarterFigures, quarterOf, resultState, salesGrowth, sectorOf, updateTitle, type Indicator,
} from "@/lib/early-numbers";
import type { StatementGrid } from "@/lib/statements";

const flow = (points: Indicator["points"]) => ({ metric: "life_premium" as const, points });
const running = (points: Indicator["points"]) => ({ metric: "general_premium" as const, points });

describe("months and quarters", () => {
  it("puts each month in its quarter, across the year end", () => {
    expect(["2026-10-01", "2026-12-01", "2026-01-01", "2026-03-01"].map(quarterOf)).toEqual(["2026-12-01", "2026-12-01", "2026-03-01", "2026-03-01"]);
  });
  it("names the months counted so far", () => {
    expect(monthsLabel(["2026-10-01"])).toBe("October 2026");
    expect(monthsLabel(["2026-10-01", "2026-11-01"])).toBe("October and November 2026");
    expect(monthsLabel(["2026-10-01", "2026-11-01", "2026-12-01"])).toBe("October to December 2026");
  });
  it("takes a month out of a running total, and starts afresh in April", () => {
    const months = monthFigures(running([["2026-03-01", 900, 800], ["2026-04-01", 100, 80], ["2026-05-01", 230, 170], ["2026-07-01", 400, 300]]));
    // March has no February before it and July no June, so neither can be split out.
    expect(months).toEqual([{ period: "2026-04-01", value: 100, yearAgo: 80 }, { period: "2026-05-01", value: 130, yearAgo: 90 }]);
  });
  it("uses last year's own month when the report gives no comparison", () => {
    const months = monthFigures(flow([["2025-10-01", 50, null], ["2026-10-01", 60, null]]));
    expect(months[1].yearAgo).toBe(50);
  });
});

describe("the quarter so far", () => {
  it("adds up its months and compares them with the same months a year earlier", () => {
    const [now, before] = quarterFigures(flow([["2026-07-01", 10, 8], ["2026-08-01", 10, 8], ["2026-09-01", 10, 9], ["2026-10-01", 30, 20], ["2026-11-01", 25, 30]]));
    expect(now).toMatchObject({ period: "2026-12-01", value: 55, yearAgo: 50, months: ["2026-10-01", "2026-11-01"], complete: false });
    expect(now.growth).toBeCloseTo(10);
    expect(before).toMatchObject({ value: 30, yearAgo: 25, complete: true });
  });
  it("leaves out a quarter whose first month is missing", () => {
    expect(quarterFigures(flow([["2026-11-01", 25, 30]]))).toEqual([]);
  });
  it("gives no growth when a month has nothing to compare with", () => {
    expect(quarterFigures(flow([["2026-10-01", 30, 20], ["2026-11-01", 25, null]]))[0]).toMatchObject({ value: 55, yearAgo: null, growth: null });
  });
  it("takes the latest month for a month-end count, and a quarterly average as it is", () => {
    const cards = quarterFigures({ metric: "cards", points: [["2025-11-01", 80, null], ["2026-10-01", 90, null], ["2026-11-01", 100, null]] });
    expect(cards[0]).toMatchObject({ value: 100, yearAgo: 80, growth: 25 });
    expect(quarterFigures({ metric: "aum", points: [["2025-09-01", 200, null], ["2026-09-01", 300, null]] })[0])
      .toMatchObject({ value: 300, growth: 50, complete: true, months: ["2026-07-01", "2026-08-01", "2026-09-01"] });
  });
});

describe("beside the results", () => {
  it("works out the change in reported sales by quarter", () => {
    const grid = { periods: ["Jun 2025", "Sep 2025", "Jun 2026", "Sep 2026"], rows: [{ label: "Sales", values: [100, null, 120, 130] }] } as unknown as StatementGrid;
    expect([...salesGrowth({ quarter_results: grid })].map(([p, g]) => [p, Math.round(g)])).toEqual([["2026-06-01", 20]]);
  });
  it("reads standalone quarters, and never sets one beside a consolidated one", () => {
    const quarters = (periods: string[], values: number[]) => ({ quarter_results: { periods, rows: [{ label: "Revenue", values }] } as unknown as StatementGrid });
    expect([...salesGrowth(quarters(["Sep 2025 (S)", "Sep 2026 (S)"], [100, 125]))]).toEqual([["2026-09-01", 25]]);
    expect(salesGrowth(quarters(["Sep 2025", "Sep 2026 (S)"], [100, 125])).size).toBe(0);
  });
  it("says whether results are out, due, or not yet dated", () => {
    const dates = { declared: [{ symbol: "LICI", period_end: "2026-09-30", filed_at: "2026-11-06T10:00:00Z" }], due: [{ symbol: "LICI", event_date: "2027-02-08" }, { symbol: "LICI", event_date: "2027-02-05" }] };
    expect(resultState("LICI", "2026-09-01", dates)).toEqual({ kind: "declared", on: "2026-11-06" });
    expect(resultState("LICI", "2026-12-01", dates)).toEqual({ kind: "due", on: "2027-02-05" });
    expect(resultState("HDFCLIFE", "2026-12-01", dates)).toEqual({ kind: "waiting" });
  });
  it("knows which sector a company's figures come from", () => {
    expect(sectorOf("SBICARD")?.id).toBe("cards");
    expect(sectorOf("TCS")).toBeUndefined();
    expect(sectorOf("M&M")?.metrics).toEqual(["vehicles_car", "vehicles_cv", "vehicles_three", "vehicles_tractor"]);
    expect(sectorOf("EICHERMOT")?.metrics).toEqual(["vehicles_two", "vehicles_cv"]);
  });
});

describe("how it reads", () => {
  it("writes amounts and counts in lakh and crore", () => {
    expect(figureText("life_premium", 20_441.02)).toBe("₹20,441 crore");
    expect(figureText("aum", 969_075.95)).toBe("₹9.69 lakh crore");
    expect(figureText("cards", 23_421_281)).toBe("2.34 crore");
    expect(figureText("life_policies", 110_740)).toBe("1.11 lakh");
    expect([changeText(12.34), changeText(-3), changeText(null)]).toEqual(["+12.3%", "−3.0%", "—"]);
  });
  it("shortens amounts for a chart's axis", () => {
    expect([axisText("life_premium", 45_000), axisText("aum", 1_200_000), axisText("cards", 30_000_000), axisText("life_policies", 250_000), axisText("cards", 0)]).toEqual(["₹45K\u00a0Cr", "₹12L\u00a0Cr", "3\u00a0Cr", "2.5L", "0"]);
  });
  it("replaces a heading that only quotes the rule", () => {
    expect(updateTitle("Announcement under Regulation 30 (LODR)-Monthly Business Updates")).toBe("Monthly business update");
    expect(updateTitle("Maruti Suzuki Production Volume: November 2026")).toBe("Maruti Suzuki Production Volume: November 2026");
    expect(updateTitle("Pursuant To Regulation 30 Of The SEBI (LODR) Regulations, 2015, We Are Enclosing Herewith The Business Update Of The Company.")).toBe("Business update");
    expect(updateTitle("Announcement Under Regulation 30 Of SEBI (LODR) Regulations, 2015 - Business Updates For Q2 FY 2026-27")).toBe("Business Updates For Q2 FY 2026-27");
    expect(updateTitle("Disclosure Under Regulation 30 Of The Provisional Figures")).toBe("Provisional business figures");
    expect(updateTitle("Company''s Business Update")).toBe("Company's Business Update");
  });
});
