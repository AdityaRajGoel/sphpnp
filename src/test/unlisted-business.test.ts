import { describe, expect, it } from "vitest";
import { businessOf, UNLISTED_BUSINESSES } from "@/lib/unlisted-business";
import { growthPct, shareOfRevenue, statementRatios, statementTitle } from "@/lib/unlisted-margins";
import { canonicalKey } from "../../supabase/functions/_shared/unlisted-sources";

describe("which business an unlisted company is in", () => {
  it("puts each company in one business only, under the slug its page uses", () => {
    const slugs = UNLISTED_BUSINESSES.flatMap((b) => b.unlisted);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs.filter((s) => canonicalKey(s) !== s)).toEqual([]);
  });

  it("never lists a company beside itself, listed or not", () => {
    expect(businessOf("zepto")?.unlisted).toEqual(["bigbasket", "blinkit", "flipkart-india"]);
    expect(businessOf("oravel-stays")?.listed).toContain("PRISMOYO");
    expect(businessOf("oravel-stays", "PRISMOYO")?.listed).not.toContain("PRISMOYO");
    expect(businessOf("no-such-company")).toBeNull();
  });
});

describe("growth and margins", () => {
  it("compares with the year before, and stays silent on a base that says nothing", () => {
    expect(growthPct(150, 100)).toBeCloseTo(50);
    expect(growthPct(150, null)).toBeNull();
    expect(growthPct(150, 0)).toBeNull();
    expect(growthPct(150, -20)).toBeNull();
  });

  it("shows a loss as a negative margin, and nothing without revenue", () => {
    expect(shareOfRevenue(-26, 100)).toBeCloseTo(-26);
    expect(shareOfRevenue(5, null)).toBeNull();
    expect(shareOfRevenue(5, 0)).toBeNull();
  });

  it("reads them off a statement, newest year first, without rows that hold nothing", () => {
    const rows = statementRatios([
      { title: "Revenue from Operations", values: [200, 100] },
      { title: "Profit After Tax", values: [20, 5] },
    ]);
    expect(rows).toEqual([
      { title: "Revenue growth", values: [100, null] },
      { title: "Net margin", values: [10, 5] },
    ]);
    expect(statementRatios([{ title: "Net Earned Premium", values: [1, 2] }])).toEqual([]);
  });

  it("cleans a row name that carries its own figures or a misspelling", () => {
    expect(statementTitle("Operating Expenses 470.5 613.9 543.2 891.0 1022.4")).toBe("Operating Expenses");
    expect(statementTitle("Profit beofore Tax")).toBe("Profit before Tax");
    expect(statementTitle("Net Commision")).toBe("Net commission");
    expect(statementTitle("Borrowings (2)")).toBe("Borrowings (2)");
  });
});
