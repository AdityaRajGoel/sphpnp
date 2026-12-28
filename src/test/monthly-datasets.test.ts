import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { aumMix, categoriesOfMonth, fpiClassSeries, lakhCrore, netFlowByMonth, type MfCategoryRow, type FpiMonthlyRow } from "@/lib/monthly-datasets";
import { amfiGroup, amfiReportUrl, num, parseAmfiMonthlyGrid, parseAmfiSip, parseCdslAccounts, parseFpiMonthly, tableRows } from "../../supabase/functions/_shared/monthly-datasets";

const dir = "src/test/fixtures/monthly/";
const grid = (name: string) => JSON.parse(readFileSync(`${dir}${name}`, "utf-8"));
const html = (name: string) => readFileSync(`${dir}${name}`, "utf-8");

describe("num", () => {
  it("reads Indian grouping, brackets and rejects text", () => {
    expect(num("2,54,723")).toBe(254723);
    expect(num("(136.43)")).toBe(-136.43);
    expect(num("-35962")).toBe(-35962);
    expect(num("## 164")).toBeNull();
    expect(num("")).toBeNull();
  });
});

describe("amfiReportUrl", () => {
  it("names the workbook by month and year", () => {
    expect(amfiReportUrl(2026, 10)).toBe("https://portal.amfiindia.com/spages/amnov2026repo.xls");
  });
});

// Three layouts: April 2024 (old categories, 14 columns), July 2025 (same, 11), November 2026 (post-recategorisation).
describe("parseAmfiMonthlyGrid", () => {
  const nov = parseAmfiMonthlyGrid(grid("amfi-2026-11.json"));
  const jul = parseAmfiMonthlyGrid(grid("amfi-2025-07.json"));
  const apr = parseAmfiMonthlyGrid(grid("amfi-2024-04.json"));

  it("takes the month from the header text", () => {
    expect(new Set(nov.map((r) => r.month))).toEqual(new Set(["2026-11-01"]));
    expect(new Set(jul.map((r) => r.month))).toEqual(new Set(["2025-07-01"]));
    expect(new Set(apr.map((r) => r.month))).toEqual(new Set(["2024-04-01"]));
  });

  it("reads a category row with its figures", () => {
    expect(nov.find((r) => r.category === "Small Cap Fund")).toMatchObject({
      part: "open", section: "Equity Schemes", kind: "category", grp: "Equity",
      schemes: 37, folios: 30914431, net_cr: 5258.28730483,
    });
    expect(nov.find((r) => r.category === "Gold ETF")).toMatchObject({ grp: "Passive", net_cr: 9076.7702449 });
  });

  it("keeps same-named categories in different sections apart", () => {
    const sectoral = nov.filter((r) => r.category === "Sectoral Fund");
    expect(sectoral.map((r) => r.grp).sort()).toEqual(["Debt", "Equity"]);
  });

  it("reads totals and leaves the foot-notes and the memo FoF row out", () => {
    expect(nov.find((r) => r.kind === "total" && r.category === "Grand Total")).toMatchObject({ aum_cr: 8888835.316524241, folios: 289598432 });
    expect(nov.find((r) => r.category === "Total A-Open ended Schemes")?.part).toBe("open");
    expect(nov.some((r) => /Fund of Funds Scheme \(Domestic\)/.test(r.category))).toBe(false);
  });

  it("group sums of open-ended leaves match AMFI's own open-ended total", () => {
    for (const rows of [nov, jul, apr]) {
      const leaves = rows.filter((r) => r.part === "open" && r.kind === "category" && r.grp);
      const total = rows.find((r) => r.category === "Total A-Open ended Schemes")!;
      const sum = (k: "net_cr" | "aum_cr") => leaves.reduce((a, r) => a + (r[k] ?? 0), 0);
      // The memo row sits outside the sum; domestic FoF is already inside its parent categories.
      expect(sum("aum_cr")).toBeCloseTo(total.aum_cr!, 0);
      expect(sum("net_cr")).toBeCloseTo(total.net_cr!, 0);
    }
  });

  it("reads close-ended and interval rows of the old layout", () => {
    expect(apr.find((r) => r.part === "interval" && r.kind === "category")).toMatchObject({ schemes: 12 });
    expect(apr.find((r) => r.part === "close" && r.kind === "subtotal" && r.section.startsWith("Income"))).toMatchObject({ schemes: 89 });
  });

  it("has unique keys per month", () => {
    for (const rows of [nov, jul, apr]) {
      expect(new Set(rows.map((r) => `${r.part}|${r.section}|${r.category}`)).size).toBe(rows.length);
    }
  });

  it("keeps a category whose serial AMFI mistyped as a scheme name (Aug 2025 credit risk fund)", () => {
    const aug = parseAmfiMonthlyGrid(grid("amfi-2025-08.json"));
    expect(aug.find((r) => r.category === "Credit Risk Fund")).toMatchObject({ grp: "Debt", schemes: 14 });
    const leaves = aug.filter((r) => r.part === "open" && r.kind === "category" && r.grp);
    const total = aug.find((r) => r.category === "Total A-Open ended Schemes")!;
    expect(leaves.reduce((a, r) => a + (r.aum_cr ?? 0), 0)).toBeCloseTo(total.aum_cr!, 0);
  });

  it("returns nothing for a sheet that is not the report", () => {
    expect(parseAmfiMonthlyGrid([["Income/Debt Oriented Schemes", "Scheme Name", "No of Schemes", "Amt."]])).toEqual([]);
    expect(parseAmfiMonthlyGrid([])).toEqual([]);
  });
});

describe("amfiGroup", () => {
  it("files index funds and ETFs as passive whichever section holds them", () => {
    expect(amfiGroup("Other Schemes", "GOLD ETF")).toBe("Passive");
    expect(amfiGroup("Index Funds", "Equity Funds")).toBe("Passive");
    expect(amfiGroup("Overseas Fund of Funds", "Fund of Funds investing overseas")).toBe("Other");
  });
});

describe("parseAmfiSip", () => {
  const rows = parseAmfiSip(html("amfi-sip-2026-11.html"));
  const at = (m: string) => rows.find((r) => r.month === m);

  it("reads the month x financial-year grid", () => {
    expect(at("2025-03-01")?.contribution_cr).toBe(25926); // FY 2024-25, March
    expect(at("2026-03-01")?.contribution_cr).toBe(32087); // FY 2025-26, March
    expect(at("2025-04-01")?.contribution_cr).toBe(26632);
    expect(at("2026-12-01")).toBeUndefined(); // blank in the current year
  });

  it("adds the current year's account counts and SIP AUM", () => {
    expect(at("2026-11-01")).toMatchObject({
      contribution_cr: 31965, outstanding_accounts_lakh: 1079.21, new_sips_lakh: 49.62,
      discontinued_lakh: 50.87, contributing_accounts_lakh: 998.92, sip_aum_cr: 1947452,
    });
    expect(at("2026-07-01")?.outstanding_accounts_lakh).toBe(1062.74); // "July -26"
  });

  it("skips the year-total rows", () => {
    expect(rows.every((r) => /^\d{4}-\d{2}-01$/.test(r.month))).toBe(true);
    expect(rows.length).toBeGreaterThan(100);
  });
});

describe("parseFpiMonthly", () => {
  it("reads each month's twelve INR-crore figures", () => {
    const rows = parseFpiMonthly(html("nsdl-fpi-monthly-2026.html"));
    expect(rows).toHaveLength(12);
    expect(rows[0]).toEqual({
      month: "2026-01-01", partial: false, equity_cr: -35962, debt_general_cr: -7308, debt_vrr_cr: 60, debt_far_cr: 13261, hybrid_cr: 232,
      mf_equity_cr: 312, mf_debt_cr: 42, mf_hybrid_cr: 0, mf_solution_cr: 0, mf_other_cr: 128, aif_cr: -4, total_cr: -29240,
    });
  });

  it("marks the running month as partial", () => {
    const rows = parseFpiMonthly(html("nsdl-fpi-monthly-2026.html"));
    expect(rows.filter((r) => r.partial).map((r) => r.month)).toEqual(["2026-12-01"]);
  });

  it("reads another year from its own heading", () => {
    const rows = parseFpiMonthly(html("nsdl-fpi-monthly-2025.html"));
    expect(rows[0]).toMatchObject({ month: "2025-01-01", equity_cr: -78027, total_cr: -77211 });
  });

  it("refuses a page whose columns were re-ordered", () => {
    const swapped = html("nsdl-fpi-monthly-2026.html").replace("Debt-VRR", "Debt-XYZ");
    expect(parseFpiMonthly(swapped)).toEqual([]);
  });
});

describe("tableRows", () => {
  it("decodes an entity once, so a written-out &lt; stays as written", () => {
    expect(tableRows("<table><tr><td>A &amp;lt; B</td><td>C &amp; D</td></tr></table>")).toEqual([["A &lt; B", "C & D"]]);
  });
});

describe("parseCdslAccounts", () => {
  it("does not read a figure out of a script, however its end tag is spaced", () => {
    const update = "CDSL Update Date : 30-Nov-2026", accounts = (n: string) => `Investor accounts (Excluding closed accounts) ${n}`;
    expect(parseCdslAccounts(`${update} <script>${accounts("11,11,11,111")}</script > ${accounts("19,84,25,004")}`)?.accounts).toBe(198425004);
  });
  it("reads the update date and investor accounts", () => {
    expect(parseCdslAccounts(html("cdsl-our-business-2026-11.html"))).toEqual({ depository: "CDSL", as_of: "2026-11-30", accounts: 198425004 });
  });
  it("returns null for another page", () => {
    expect(parseCdslAccounts("<html>nothing</html>")).toBeNull();
  });
});

describe("lib helpers", () => {
  const rows: MfCategoryRow[] = [
    { month: "2026-10-01", grp: "Equity", section: "Equity Schemes", category: "Mid Cap Fund", schemes: 34, folios: 1, mobilised_cr: 0, redeemed_cr: 0, net_cr: 100, aum_cr: 300 },
    { month: "2026-11-01", grp: "Equity", section: "Equity Schemes", category: "Mid Cap Fund", schemes: 34, folios: 1, mobilised_cr: 0, redeemed_cr: 0, net_cr: -50, aum_cr: 300 },
    { month: "2026-11-01", grp: "Equity", section: "Equity Schemes", category: "Small Cap Fund", schemes: 37, folios: 1, mobilised_cr: 0, redeemed_cr: 0, net_cr: 80, aum_cr: 100 },
    { month: "2026-11-01", grp: "Debt", section: "Debt Schemes", category: "Liquid Fund", schemes: 44, folios: 1, mobilised_cr: 0, redeemed_cr: 0, net_cr: 10, aum_cr: 600 },
  ];
  it("sums a group's net flow by month and keeps the sign", () => {
    expect(netFlowByMonth(rows, "Equity")).toEqual([{ month: "2026-10-01", net_cr: 100 }, { month: "2026-11-01", net_cr: 30 }]);
  });
  it("shares month-end assets across groups", () => {
    const mix = aumMix(rows, "2026-11-01");
    expect(mix.map((m) => m.grp)).toEqual(["Debt", "Equity"]);
    expect(mix[0].share).toBeCloseTo(0.6);
  });
  it("lists a group's categories largest inflow first", () => {
    expect(categoriesOfMonth(rows, "2026-11-01", "Equity").map((r) => r.category)).toEqual(["Small Cap Fund", "Mid Cap Fund"]);
  });
  it("adds debt and mutual-fund columns into one asset class", () => {
    const r = { month: "2026-01-01", partial: false, equity_cr: 1, debt_general_cr: -7308, debt_vrr_cr: 60, debt_far_cr: 13261, hybrid_cr: 232, mf_equity_cr: 312, mf_debt_cr: 42, mf_hybrid_cr: 0, mf_solution_cr: 0, mf_other_cr: 128, aif_cr: -4, total_cr: 0 } as FpiMonthlyRow;
    expect(fpiClassSeries([r], "debt")[0].net_cr).toBe(6013);
    expect(fpiClassSeries([r], "mf")[0].net_cr).toBe(482);
  });
  it("writes assets in lakh crore", () => {
    expect(lakhCrore(8_888_835)).toBe("₹88.9 lakh crore");
  });
});
