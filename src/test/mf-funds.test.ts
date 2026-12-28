import { describe, expect, it } from "vitest";
import { fundFields, fundSlug, isCurrent, plansOf, usualNavDate, type PlanRow } from "../../supabase/functions/_shared/mf-funds";

const row = (over: Partial<PlanRow>): PlanRow => ({ scheme_code: "1", plan: "direct", nav: 10, nav_date: "2026-12-24", ret_1y: null, ret_3y: null, ret_5y: null, ...over });

describe("fundSlug: one address for every plan of a fund", () => {
  it("drops the plan and option words, however AMFI writes them", () => {
    const names = ["HDFC Large Cap Fund - Growth Option - Direct Plan", "HDFC Large Cap Fund - Regular Plan - Growth", "HDFC LARGE CAP FUND-DIRECT PLAN-GROWTH"];
    expect(names.map(fundSlug)).toEqual(Array(3).fill("hdfc-large-cap-fund"));
  });
  it("leaves out the note about an earlier name, which AMFI removes later", () => {
    expect(fundSlug("Sundaram Nifty 100 Equal Weight Fund (Formerly Known as Principal Nifty 100 Equal Weight Fund) - Direct Plan - Growth")).toBe("sundaram-nifty-100-equal-weight-fund");
    expect(fundSlug("SBI Quant Fund (erstwhile SBI Alpha Fund)")).toBe("sbi-quant-fund");
  });
  it("keeps the words and numbers that tell two funds apart", () => {
    expect(fundSlug("Axis Children's Fund")).toBe("axis-childrens-fund");
    expect(fundSlug("Nippon India Nifty 50 Value 20 Index Fund - Direct Plan - Growth Plan")).toBe("nippon-india-nifty-50-value-20-index-fund");
    expect(fundSlug("Franklin India Growth & Income Fund - Direct - Growth")).toBe("franklin-india-growth-and-income-fund");
    expect(fundSlug("ICICI Prudential S&P BSE 500 ETF FOF")).toBe("icici-prudential-s-and-p-bse-500-etf-fof");
  });
});

describe("plansOf: which plan the page opens on", () => {
  it("pairs one direct with one regular plan", () => {
    const [d, r] = [row({ scheme_code: "2" }), row({ scheme_code: "3", plan: "regular" })];
    expect(plansOf([r, d])).toEqual({ direct: d, regular: r, others: [] });
  });
  it("takes the plan with the longest record where a fund has several, and lists the rest", () => {
    const old = row({ scheme_code: "9", ret_1y: 5, ret_3y: 6, ret_5y: 7 });
    const young = row({ scheme_code: "4", ret_1y: 5 });
    expect(plansOf([young, old])).toEqual({ direct: old, regular: null, others: [young] });
  });
  it("breaks a tie by the lower scheme code, so the page never flips between two plans", () => {
    const [a, b] = [row({ scheme_code: "112210", plan: "regular" }), row({ scheme_code: "99713", plan: "regular" })];
    expect(plansOf([a, b]).regular).toBe(b);
    expect(plansOf([b, a]).regular).toBe(b);
  });
});

describe("a plan with an old NAV", () => {
  it("is not current once it is a month behind the usual date", () => {
    expect(isCurrent({ nav_date: "2026-12-10" }, "2026-12-24")).toBe(true);
    expect(isCurrent({ nav_date: "2026-09-30" }, "2026-12-24")).toBe(false);
    expect(isCurrent({ nav_date: "2020-07-08" }, "2026-12-24")).toBe(false);
  });
  it("measures from the date most plans share, not from one dated ahead over a weekend", () => {
    expect(usualNavDate([{ nav_date: "2026-12-24" }, { nav_date: "2026-12-24" }, { nav_date: "2026-12-27" }])).toBe("2026-12-24");
    expect(usualNavDate([])).toBeNull();
  });
});

describe("fundFields: what the sync stores for the pages", () => {
  it("gives the address, the group and the category", () => {
    expect(fundFields({ scheme_name: "HDFC Large Cap Fund - Direct Plan - Growth", category: "Equity Schemes - Large Cap Fund" }))
      .toEqual({ slug: "hdfc-large-cap-fund", fund_group: "Equity", fund_category: "Large Cap" });
  });
});
