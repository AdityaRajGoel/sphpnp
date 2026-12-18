import { companyKey } from "../../supabase/functions/_shared/unlisted-sources";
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

describe("findListed, a company listed only on BSE", () => {
  it("labels NSE India listed (BSE, 24 Sep 2026) from the site's own stock list", () => {
    const securities = [
      { symbol: "HDBFS", name: "HDB Financial Services Limited", isin: "INE756I01012" },
      { symbol: "NSE", name: "National Stock Exchange of India", isin: null },
    ];
    expect(findListed([{ key: companyKey("NSE India Unlisted Shares"), isin: null }], securities)).toEqual([{ match_key: "nse-india", symbol: "NSE", matched_by: "name" }]);
    expect(findListed([{ key: companyKey("HDB Financial Services Pre-IPO"), isin: null }], securities)).toEqual([{ match_key: "hdb-financial-services", symbol: "HDBFS", matched_by: "name" }]);
  });
});
