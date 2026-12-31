import { describe, expect, it } from "vitest";
import { CROPS, cropGroups, type CropRows } from "@/lib/crop-companies";

const none: CropRows = { profiles: [], lite: [], screener: [], names: [] };

describe("cropGroups", () => {
  it("leaves out a crop with fewer than two companies", () => {
    const one = { ...none, profiles: [{ symbol: "S1", sub_industry: "Sugar" }], names: [{ symbol: "S1", name: "One" }] };
    expect(cropGroups(one).map((g) => g.id)).not.toContain("sugarcane");
  });
  it("orders by size, keeps unknown figures unknown and dates each one", () => {
    const rows: CropRows = {
      profiles: ["S1", "S2", "S3"].map((symbol) => ({ symbol, sub_industry: "Sugar" })),
      names: ["S1", "S2", "S3"].map((symbol) => ({ symbol, name: `${symbol} Limited` })),
      lite: [{ symbol: "S2", close: "10.5", trade_date: "2026-12-29", market_cap_cr: "500", fundamentals_as_of: "2026-12-27T22:00:00Z" }],
      screener: [{ symbol: "S3", name: "S3 Ltd", market_cap: 900, updated_at: "2026-12-29T20:33:00Z" }],
    };
    const sugar = cropGroups(rows).find((g) => g.id === "sugarcane")!;
    expect(sugar.companies.map((c) => c.symbol)).toEqual(["S3", "S2", "S1"]);
    expect(sugar.companies[0]).toMatchObject({ cap: 900, capDay: "2026-12-29", price: null, priceDay: null });
    expect(sugar.companies[1]).toMatchObject({ cap: 500, capDay: "2026-12-24", price: 10.5, priceDay: "2026-12-29" });
    expect(sugar.companies[2]).toMatchObject({ cap: null, price: null });
  });
  it("takes reviewed companies from their own yearly report, only if the exchange lists them", () => {
    const rice = CROPS.find((c) => c.id === "rice")!;
    const symbols = rice.reviewed!.map((r) => r.symbol);
    const rows = { ...none, names: symbols.slice(0, 2).map((symbol) => ({ symbol, name: symbol })) };
    const found = cropGroups(rows).find((g) => g.id === "rice")!;
    expect(found.companies.map((c) => c.symbol).sort()).toEqual(symbols.slice(0, 2).sort());
    expect(found.companies[0].report).toMatch(/^https:\/\/nsearchives/);
  });
  it("is empty with nothing read", () => expect(cropGroups(none)).toEqual([]));
});
