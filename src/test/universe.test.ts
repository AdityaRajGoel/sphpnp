import { describe, expect, it } from "vitest";
import { mergeUniverse, sectorFor, withStoredStocks } from "../../supabase/functions/_shared/universe";

const curated = [
  { symbol: "HDFCBANK", yahoo: "HDFCBANK.NS", name: "HDFC Bank", sector: "Banking" },
  { symbol: "M&M", yahoo: "M&M.NS", name: "Mahindra & Mahindra", sector: "Auto" },
];

describe("sectorFor", () => {
  it("splits NSE's Financial Services into banks, insurers and NBFCs by name", () => {
    expect(sectorFor("Financial Services", "Karur Vysya Bank Ltd.")).toBe("Banking");
    expect(sectorFor("Financial Services", "Star Health and Allied Insurance Company Ltd.")).toBe("Insurance");
    expect(sectorFor("Financial Services", "Max Financial Services Ltd.")).toBe("NBFC");
  });

  it("maps the other NSE industries onto the screener's sectors, unknown ones to Diversified", () => {
    expect(sectorFor("Information Technology", "Mphasis Ltd.")).toBe("IT");
    expect(sectorFor("Power", "JSW Energy Ltd.")).toBe("Energy");
    expect(sectorFor("Realty", "Oberoi Realty Ltd.")).toBe("Infra");
    expect(sectorFor("Utilities", "Va Tech Wabag Ltd.")).toBe("Infra");
    expect(sectorFor("Something New", "X Ltd.")).toBe("Diversified");
    expect(sectorFor(null, "X Ltd.")).toBe("Diversified");
  });
});

describe("mergeUniverse", () => {
  const constituents = [
    { symbol: "HDFCBANK", company: "HDFC Bank Ltd.", industry: "Financial Services" },
    { symbol: "MPHASIS", company: "Mphasis Ltd.", industry: "Information Technology" },
    { symbol: "BAJAJ-AUTO", company: "Bajaj Auto Limited", industry: "Automobile and Auto Components" },
    { symbol: "bad symbol!", company: "Junk", industry: "Power" },
  ];

  it("keeps curated rows as they are and adds the rest of the index once", () => {
    const u = mergeUniverse(curated, constituents);
    expect(u.find((s) => s.symbol === "HDFCBANK")).toEqual(curated[0]);
    expect(u.filter((s) => s.symbol === "HDFCBANK")).toHaveLength(1);
    expect(u.find((s) => s.symbol === "MPHASIS")).toEqual({ symbol: "MPHASIS", yahoo: "MPHASIS.NS", name: "Mphasis", sector: "IT" });
    expect(u.find((s) => s.symbol === "BAJAJ-AUTO")?.name).toBe("Bajaj Auto");
  });

  it("files a warship builder under Defence although NSE calls it Capital Goods", () => {
    const u = mergeUniverse(curated, [
      { symbol: "GRSE", company: "Garden Reach Shipbuilders & Engineers Ltd.", industry: "Capital Goods" },
      { symbol: "TITAGARH", company: "Titagarh Rail Systems Ltd.", industry: "Capital Goods" },
    ]);
    expect(u.find((s) => s.symbol === "GRSE")?.sector).toBe("Defence");
    expect(u.find((s) => s.symbol === "TITAGARH")?.sector).toBe("Infra");
  });

  it("drops symbols NSE could never have issued", () => {
    expect(mergeUniverse(curated, constituents).some((s) => s.symbol.includes(" "))).toBe(false);
  });

  it("falls back to the curated list when the constituents are missing", () => {
    expect(mergeUniverse(curated, [])).toEqual(curated);
  });
});

describe("withStoredStocks", () => {
  const base = [{ symbol: "TCS", yahoo: "TCS.NS", name: "TCS", sector: "IT" }];

  it("re-quotes stored rows the index lists miss, keeping a BSE suffix as the Yahoo symbol", () => {
    const u = withStoredStocks(base, [
      { symbol: "TCS", name: "Tata Consultancy", sector: "IT" },
      { symbol: "NSE.BO", name: "National Stock Exchange of Ind", sector: "General" },
      { symbol: "CCAVENUE", name: null, sector: null },
      { symbol: "bad sym", name: "x", sector: "x" },
    ]);
    expect(u).toEqual([
      base[0],
      { symbol: "NSE.BO", yahoo: "NSE.BO", name: "National Stock Exchange of Ind", sector: "General" },
      { symbol: "CCAVENUE", yahoo: "CCAVENUE.NS", name: "CCAVENUE", sector: "General" },
    ]);
  });
});

