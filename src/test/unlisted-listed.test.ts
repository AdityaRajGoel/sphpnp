import { describe, expect, it } from "vitest";
import { findListed } from "../../supabase/functions/_shared/unlisted-listed";

const securities = [
  { symbol: "TATACAP", name: "Tata Capital Limited", isin: "INE976I01016" },
  { symbol: "NSDL", name: "National Securities Depository Limited", isin: "INE301O01023" },
  { symbol: "ABC1", name: "ABC Industries Limited", isin: null },
  { symbol: "ABC2", name: "ABC Industries Ltd", isin: null },
];

describe("findListed", () => {
  it("matches by ISIN first, whatever the dealer calls the company", () => {
    expect(findListed([{ key: "nsdl", isin: "INE301O01023" }], securities)).toEqual([{ match_key: "nsdl", symbol: "NSDL", matched_by: "isin" }]);
  });

  it("falls back to the company name, as the dealer feed spells it", () => {
    expect(findListed([{ key: "tata-capital", isin: null }], securities)).toEqual([{ match_key: "tata-capital", symbol: "TATACAP", matched_by: "name" }]);
  });

  it("leaves a company unlisted when the name fits two listed securities or none", () => {
    expect(findListed([{ key: "abc-industries", isin: null }, { key: "chennai-super-kings-cricket", isin: "INE852S01026" }], securities)).toEqual([]);
  });
});
