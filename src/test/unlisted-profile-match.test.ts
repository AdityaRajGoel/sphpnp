import { describe, expect, it } from "vitest";
import { profileCandidateFilter, profileKeyMatches, rankProfileRows } from "../../supabase/functions/_shared/unlisted-profile";

describe("profileKeyMatches", () => {
  it.each([
    ["care-health-insurance", "care-health-insurance-company"],
    ["esds-software-solutions", "esds"],
    ["inox-leasing-finance", "inox-leasing-and-finance"],
    ["bira91", "bira"],
    ["bira91", "b9-beverages"],
    ["tata-capital", "tata-capital"],
    ["tata-capital-financial-services", "tata-capital"],
  ])("matches %s with %s", (slug, key) => {
    expect(profileKeyMatches(slug, key)).toBe(true);
    expect(profileKeyMatches(key, slug)).toBe(true);
  });

  it.each([
    ["inox-leasing-finance", "inox-clean-energy"],
    ["sbi-general-insurance", "sbi-fund-management"],
    ["cremica-agro-foods", "cremica-foods-industries"],
    ["sbi-general-insurance", "sbi"],
    ["pharmeasy", "phonepe"],
  ])("does not match %s with %s", (slug, key) => {
    expect(profileKeyMatches(slug, key)).toBe(false);
  });
});

describe("rankProfileRows", () => {
  const rows = [
    { name_key: "esds", isin: null, id: "prefix" },
    { name_key: "esds-software-solutions", isin: null, id: "exact" },
    { name_key: "esds-software", isin: null, id: "prefix2" },
    { name_key: "esds-other", isin: null, id: "none" },
    { name_key: "different", isin: "INE000A01010", id: "isin" },
  ];

  it("orders exact first, an ISIN match as exact, then prefixes, and drops the rest", () => {
    const ids = rankProfileRows("esds-software-solutions", "INE000A01010", rows).map((r) => r.id);
    expect(ids.slice(0, 2)).toEqual(["exact", "isin"]);
    expect(ids).toContain("prefix");
    expect(ids).not.toContain("none");
  });
});

describe("profileCandidateFilter", () => {
  it("queries by the first meaningful word and the ISIN", () => {
    expect(profileCandidateFilter("the-esds-software", "INE000A01010")).toBe("name_key.like.esds*,isin.eq.INE000A01010");
    expect(profileCandidateFilter("bira91", null)).toBe("name_key.like.bira*,name_key.eq.b9-beverages");
  });
  it("refuses a slug that is not plain", () => {
    expect(profileCandidateFilter("a,b)", null)).toBeNull();
  });
});
