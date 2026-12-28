import { describe, expect, it } from "vitest";
import { fundTitle as savedTitle, fundsFrom, renderFundPage } from "../../scripts/lib/fund-routes.mjs";
import { calendarYearReturns, compareWithCategory, fundDescription, fundFrom, fundTitle, navCloses, type FundRow } from "@/lib/fund-page";

const row = (over: Partial<FundRow>): FundRow => ({
  scheme_code: "1", scheme_name: "HDFC Large Cap Fund - Direct Plan - Growth", slug: "hdfc-large-cap-fund", amc: "HDFC Mutual Fund", fund_group: "Equity", fund_category: "Large Cap",
  plan: "direct", isin: "INF1", nse_symbol: null, nav: 100, nav_date: "2026-12-24", ret_1m: 1, ret_3m: 2, ret_6m: 3, ret_1y: 10, ret_3y: 12, ret_5y: 14, ...over,
});

describe("fundFrom: the rows of one address as one fund", () => {
  it("puts direct and regular together under a clean name", () => {
    const fund = fundFrom([row({ plan: "regular", scheme_code: "2", nav: 90 }), row({})])!;
    expect([fund.name, fund.direct?.scheme_code, fund.regular?.scheme_code, fund.others]).toEqual(["HDFC Large Cap Fund", "1", "2", []]);
  });
  it("is null when nothing is stored at that address", () => {
    expect(fundFrom([])).toBeNull();
  });
});

describe("compareWithCategory", () => {
  const peers = [row({ slug: "a", ret_1y: 10 }), row({ slug: "b", scheme_code: "3", ret_1y: 20 }), row({ slug: "c", scheme_code: "4", ret_1y: 5 }), row({ slug: "d", scheme_code: "5", ret_1y: null })];
  it("sets the fund's return beside its category's median, counting only funds with a figure", () => {
    const oneYear = compareWithCategory(peers[0], peers).find((r) => r.key === "ret_1y")!;
    expect(oneYear).toMatchObject({ fund: 10, median: 10, position: 2, of: 3 });
  });
  it("gives no position to a fund without a figure", () => {
    expect(compareWithCategory(peers[3], peers).find((r) => r.key === "ret_1y")).toMatchObject({ fund: null, position: null, of: 3 });
  });
  it("counts a fund once however many plans it has", () => {
    const twice = [...peers, row({ slug: "b", scheme_code: "9", ret_1y: 19 })];
    expect(compareWithCategory(peers[0], twice).find((r) => r.key === "ret_1y")?.of).toBe(3);
  });
  it("sets a direct plan beside direct plans only, and an ETF beside every ETF", () => {
    const regular = row({ slug: "e", scheme_code: "7", plan: "regular", ret_1y: 30 });
    expect(compareWithCategory(peers[0], [...peers, regular]).find((r) => r.key === "ret_1y")?.of).toBe(3);
    const etfs = [...peers, regular].map((p) => ({ ...p, fund_category: "Gold ETFs" }));
    expect(compareWithCategory(etfs[0], etfs).find((r) => r.key === "ret_1y")?.of).toBe(4);
  });
  it("leaves out a wound-up fund's last figure", () => {
    const stale = [...peers, row({ slug: "z", scheme_code: "8", ret_1y: 50, nav_date: "2022-01-27" })];
    expect(compareWithCategory(peers[0], stale).find((r) => r.key === "ret_1y")).toMatchObject({ position: 2, of: 3 });
  });
});

describe("calendarYearReturns", () => {
  it("runs from the last NAV of one December to the last of the next, and marks the year in progress", () => {
    const navs = [{ date: "2023-12-29", nav: 100 }, { date: "2024-06-03", nav: 90 }, { date: "2024-12-31", nav: 120 }, { date: "2025-12-31", nav: 108 }, { date: "2026-12-24", nav: 118.8 }];
    expect([...calendarYearReturns(navs)].map(([y, v]) => [y, Number(v.toFixed(2))])).toEqual([[2024, 20], [2025, -10], [2026, 10]]);
  });
  it("has nothing to say about a fund's first, part year", () => {
    expect(calendarYearReturns([{ date: "2026-03-02", nav: 10 }, { date: "2026-12-24", nav: 11 }]).size).toBe(0);
  });
});

describe("the page's head", () => {
  it("fits a search result and carries only stored figures", () => {
    const fund = fundFrom([row({}), row({ plan: "regular", scheme_code: "2" })])!;
    expect(fundTitle(fund.name)).toBe("HDFC Large Cap Fund: NAV, Returns & Category Median");
    expect(fundTitle("Aditya Birla Sun Life CRISIL IBX Financial Services 3 to 6 Months Debt Index Fund").length).toBeLessThanOrEqual(60);
    const text = fundDescription(fund);
    expect(text).toContain("NAV ₹100.0000 on 24 Dec 2026");
    expect(text).toContain("+12.00% a year over three years");
    expect(text.length).toBeLessThanOrEqual(160);
  });
});

it("navCloses turns a NAV history into the closes the risk maths reads", () => {
  expect(navCloses([{ date: "2026-12-24", nav: 12.5 }])).toEqual([{ trade_date: "2026-12-24", close: 12.5 }]);
});

describe("the saved copy of a fund's page", () => {
  const SHELL = '<html><head><title>App</title></head><body><div id="root"></div><noscript>Turn on JavaScript</noscript></body></html>';
  it("keeps the same title as the live page", () => {
    for (const name of ["HDFC Large Cap Fund", "Aditya Birla Sun Life CRISIL IBX Financial Services 3 to 6 Months Debt Index Fund", "SBI Quant Fund"]) expect(savedTitle(name)).toBe(fundTitle(name));
  });
  it("is one per address, without wound-up funds or rows that have no address yet", () => {
    const rows = [row({}), row({ plan: "regular", scheme_code: "2" }), row({ slug: "old-fund", scheme_code: "3", nav_date: "2020-07-08" }), { ...row({ scheme_code: "4" }), slug: null }];
    expect(fundsFrom(rows).map((f: { slug: string; scheme_code: string }) => [f.slug, f.scheme_code])).toEqual([["hdfc-large-cap-fund", "1"]]);
  });
  it("names the fund, its NAV and its returns for a reader without scripts", () => {
    const html = renderFundPage(SHELL, row({ ret_3y: -1.5 }));
    expect(html).toContain("<h1>HDFC Large Cap Fund</h1>");
    expect(html).toContain("NAV ₹100.0000 on 24 Dec 2026");
    expect(html).toContain("−1.50% a year over three years");
    expect(html).toContain('<link rel="canonical" href="https://www.sphpnp.com/mutual-funds/hdfc-large-cap-fund" />');
    expect(html).not.toContain("noindex");
  });
});
