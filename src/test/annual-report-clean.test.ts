import { describe, expect, it } from "vitest";
import { cleanReport, hasFacts } from "../../supabase/functions/_shared/annual-report-clean";
import { readReport } from "../../supabase/functions/_shared/annual-report";

const URL = "https://www.bseindia.com/xml-data/corpfiling/AttachHis/0f1c2d3e.pdf";
const report = (over: Record<string, unknown> = {}) => ({ symbol: "M&M", fiscal_year: 2026, url: URL, foreign: null, regions: null, customers: null, research: null, ...over });

describe("cleanReport", () => {
  it("keeps a report's facts", () => {
    const sent = report({ foreign: { earned: [100, 90], spent: null }, regions: { rows: [{ name: "India", now: 60, before: 50 }, { name: "Europe", now: 40, before: null }], total: [100, 90] }, customers: { count: 0, said: "No customer above 10%." }, research: [5, null] });
    const kept = cleanReport(sent);
    expect(kept).toEqual(sent);
    expect(hasFacts(kept!)).toBe(true);
  });
  it("refuses a report that does not say what it is about", () => {
    for (const bad of [null, [], report({ symbol: "x'; drop" }), report({ url: "https://example.com/a.pdf" }), report({ url: "javascript:alert(1)" }), report({ fiscal_year: 26 }), report({ fiscal_year: "2026" })]) expect(cleanReport(bad)).toBeNull();
  });
  it("drops one bad fact and keeps the report", () => {
    const kept = cleanReport(report({
      foreign: { earned: [-5, 1], spent: "lots" }, research: [Number.NaN, 1],
      regions: { rows: [{ name: "India", now: 60 }, { name: "Europe", now: 10 }], total: [100, null] },
      customers: { count: 2.5, said: "<b>two</b>" },
    }))!;
    expect(kept).toMatchObject({ foreign: null, regions: null, customers: null, research: null });
    expect(hasFacts(kept)).toBe(false);
  });
});

describe("readReport", () => {
  const CR = 1e7;
  const fx = "Foreign exchange earnings and outgo (₹ in crore)\nParticulars   2025-26   2024-25\nForeign exchange earned   120.50   100.00\nForeign exchange outgo   40.25   30.00";
  it("needs two readers for foreign exchange, and drops an amount far above the sales", () => {
    const page = (own: string, others: string[]) => [{ kinds: ["foreign"], own, others }];
    expect(readReport(page(fx, [fx, "nothing"]), 500 * CR).foreign).toEqual({ earned: [120.5 * CR, 100 * CR], spent: [40.25 * CR, 30 * CR] });
    expect(readReport(page(fx, ["nothing", "nothing"]), 500 * CR).foreign).toBeNull();
    expect(readReport(page(fx, [fx]), 20 * CR).foreign).toEqual({ earned: null, spent: [40.25 * CR, 30 * CR] });
  });
  it("takes the group's word on customers, which comes after the parent's", () => {
    const say = (own: string) => ({ kinds: ["customers"], own, others: [] });
    expect(readReport([say("One customer contributed more than 10% of the Company's revenue."), say("No customer contributed more than 10% of the Group's revenue.")], null).customers?.count).toBe(0);
  });
});
