import { describe, it, expect } from "vitest";
import { isXbrl, parseShpDetail } from "../../supabase/functions/_shared/nse-disclosures";

/* A made-up filing in the shape of NSE's shareholding-pattern XBRL (Sep 2026). */
const fact = (name: string, ctx: string, v: string | number) => `<in-bse-shp:${name} contextRef="${ctx}">${v}</in-bse-shp:${name}>`;
const total = (group: string, pct: number, holders: number) =>
  fact("NumberOfShareholders", `${group}_ContextI`, holders) + fact("ShareholdingAsAPercentageOfTotalNumberOfShares", `${group}_ContextI`, pct);
const named = (dGroup: string, n: number, name: string, pct: number, extra = "") =>
  fact("NameOfTheShareholder", `D_${dGroup}_Context${n}`, name) + extra +
  fact("ShareholdingAsAPercentageOfTotalNumberOfShares", `${dGroup}_Context${n}`, pct);
const instant = (id: string, date: string) => `<xbrli:context id="${id}"><xbrli:period><xbrli:instant>${date}</xbrli:instant></xbrli:period></xbrli:context>`;
const limit = (id: string, used: number, max: number) => fact("PercentageOfLimitsUtilized", id, used) + fact("PercentageOfBoardApprovedLimits", id, max);

const groups = [
  total("MutualFundsOrUTI", 0.2, 30), total("InsuranceCompanies", 0.05, 6),
  total("InstitutionsForeignPortfolioInvestorCategoryOne", 0.15, 500),
  total("ResidentIndividualShareholdersHoldingNominalShareCapitalUpToRsTwoLakh", 0.08, 90000),
  total("BodiesCorporate", 0.02, 800),
];
const filing = (publicPct = 0.5, extra = "") => [
  instant("MainI", "2026-09-30"), instant("MainPYI", "2026-06-30"), limit("MainPYI", 0.19, 0.74), limit("MainI", 0.185, 0.74),
  ...groups, total("PublicShareholding", publicPct, 91336), total("ShareholdingPattern", 1, 91340),
  fact("NumberOfShares", "ShareholdingPattern_ContextI", 1000000), extra,
].join("");

describe("parseShpDetail", () => {
  it("reads shareholders, the finer split and the share count", () => {
    const d = parseShpDetail(filing())!;
    expect(d).toMatchObject({ shares: 1000000, holders: 91340, public_holders: 91336, public_pct: 50 });
    expect(d.groups![0]).toEqual({ key: "MutualFundsOrUTI", pct: 20, holders: 30 });
    expect(d.groups).toHaveLength(5);
  });

  it("leaves the split out when the groups do not add up to the public total", () => {
    expect(parseShpDetail(filing(0.502))!.groups).toBeNull();
    expect(parseShpDetail(filing(0.5009))!.groups).not.toBeNull();
  });

  it("gives each foreign-limit figure the date of its context, newest first", () => {
    expect(parseShpDetail(filing())!.foreign).toEqual([
      { date: "2026-09-30", held_pct: 18.5, limit_pct: 74 },
      { date: "2026-06-30", held_pct: 19, limit_pct: 74 },
    ]);
  });

  it("reports no limit where the company files zero", () => {
    const xml = instant("MainI", "2026-09-30") + limit("MainI", 0, 0) + total("ShareholdingPattern", 1, 5);
    expect(parseShpDetail(xml)!.foreign).toEqual([]);
  });

  it("names institutions and companies holding 1% or more, and nobody else", () => {
    const xml = filing(0.5, [
      named("MutualFundsOrUTI", 1, "Example Mutual Fund", 0.03),
      named("MutualFundsOrUTI", 2, "Small &amp; Sons Fund", 0.009),
      named("DetailsOfSharesHeldByInstitutionsForeignPortfolioInvestorOne", 3, "Government Pension Fund Global", 0.02),
      named("DetailsOfSharesHeldByBodiesCorporate", 4, "Widgets &amp; Co Private Limited", 0.015),
      named("DetailsOfSharesHeldByBodiesCorporate", 5, "Someone Family Trust", 0.05),
      named("DetailsOfSharesHeldByBodiesCorporate", 6, "A Plain Name", 0.05),
      named("InsuranceCompanies", 7, "A Plain Name", 0.05),
      named("InsuranceCompanies", 12, "Mr A Plain Name Trustee of B Trust", 0.05),
      named("DetailsOfSharesHeldByForeignCompanies", 13, "Overseas Widgets Inc", 0.012),
      named("DetailsOfSharesHeldByResidentIndividualShareholdersHoldingNominalShareCapitalInExcessOfRsTwoLakh", 8, "A Plain Name Limited", 0.05),
      named("OthersIndianShareholders", 9, "Promoter Holdings Limited", 0.3),
      named("OtherNonInstitutions", 10, "Some Trust", 0.05),
      named("DetailsOfSharesHeldByOtherInstitutionsForeign", 11, "Foreign Banks", 0.05, fact("WhetherACategoryOrMoreThan1PercentageOfShareholding", "D_DetailsOfSharesHeldByOtherInstitutionsForeign_Context11", "Category")),
    ].join(""));
    expect(parseShpDetail(xml)!.named).toEqual([
      { name: "Example Mutual Fund", group: "MutualFundsOrUTI", pct: 3 },
      { name: "Government Pension Fund Global", group: "InstitutionsForeignPortfolioInvestorCategoryOne", pct: 2 },
      { name: "Widgets & Co Private Limited", group: "BodiesCorporate", pct: 1.5 },
      { name: "Overseas Widgets Inc", group: "ForeignCompanies", pct: 1.2 },
    ]);
  });

  it("never carries a PAN through", () => {
    const xml = filing(0.5, fact("PermanentAccountNumberOfShareholder", "D_MutualFundsOrUTI_Context1", "ABCDE1234F") + named("MutualFundsOrUTI", 1, "Example Mutual Fund", 0.03));
    expect(JSON.stringify(parseShpDetail(xml))).not.toContain("ABCDE1234F");
  });

  it("returns null for a file without the pattern total", () => {
    expect(parseShpDetail("<xbrli:xbrl></xbrli:xbrl>")).toBeNull();
  });
});

describe("isXbrl", () => {
  it("tells a filing from a refusal page sent as a normal answer", () => {
    expect(isXbrl('<?xml version="1.0"?>\n<xbrli:xbrl xmlns:xbrli="x">')).toBe(true);
    expect(isXbrl("<html><body>Access Denied: xbrl</body></html>")).toBe(false);
    expect(isXbrl("")).toBe(false);
  });
});
