import { describe, expect, it } from "vitest";
import { DEFAULT_UNLISTED_FILTERS, filterUnlisted, sectorOptions, unlistedFiltersFromParams, unlistedFiltersToParams } from "@/lib/unlisted-filters";
import type { UnlistedCompany } from "@/lib/unlisted";

const c = (name: string, price: number | null, sector: string | null = null, lotSize: number | null = null): UnlistedCompany => ({
  slug: name.toLowerCase().replace(/\s+/g, "-"), name, sector, lotSize, own: null,
  indicative: price === null ? null : { price, asOf: "2026-12-18" },
});
const list = [c("Zeta Bank", 40, "Banking", 1000), c("Alpha Tech", 900, "Technology", 50), c("Mid Foods", 250, "FMCG", 200), c("Quiet Co", null, "Banking"), c("NSE India", 2100, "Exchange", 100)];
/** A to Z unless a test says otherwise, so the expected orders read alphabetically. */
const f = (over: Partial<typeof DEFAULT_UNLISTED_FILTERS>) => ({ ...DEFAULT_UNLISTED_FILTERS, sort: "az" as const, ...over });

describe("filterUnlisted", () => {
  it("lists A to Z, or Z to A, on request", () => {
    expect(filterUnlisted(list, f({ sort: "az" })).map((x) => x.name)).toEqual(["Alpha Tech", "Mid Foods", "NSE India", "Quiet Co", "Zeta Bank"]);
    expect(filterUnlisted(list, f({ sort: "za" })).map((x) => x.name)).toEqual(["Zeta Bank", "Quiet Co", "NSE India", "Mid Foods", "Alpha Tech"]);
  });

  it("lists popular companies first by default, then priced ones, already-listed last", () => {
    const named = (slug: string, name: string, price: number | null, listedSymbol: string | null = null): UnlistedCompany => ({
      ...c(name, price), slug, listedSymbol,
    });
    const companies = [
      named("aaa-unknown", "AAA Unknown", 10),
      named("zepto", "Zepto", 300),
      named("bbb-unpriced", "BBB Unpriced", null),
      named("chennai-super-kings-cricket", "Chennai Super Kings Cricket", 180),
      named("nse-india", "NSE India", null, "NSE"),
    ];
    expect(filterUnlisted(companies, DEFAULT_UNLISTED_FILTERS).map((x) => x.slug))
      .toEqual(["chennai-super-kings-cricket", "zepto", "aaa-unknown", "bbb-unpriced", "nse-india"]);
  });

  it("sorts by most recent price date", () => {
    const dated = (name: string, asOf: string | null): UnlistedCompany => ({ ...c(name, asOf ? 100 : null), indicative: asOf ? { price: 100, asOf } : null });
    expect(filterUnlisted([dated("Old", "2026-11-01"), dated("None", null), dated("New", "2026-12-18")], f({ sort: "updated" })).map((x) => x.name)).toEqual(["New", "Old", "None"]);
  });

  it("searches name and sector by word start", () => {
    expect(filterUnlisted(list, f({ query: "ban" })).map((x) => x.name)).toEqual(["Quiet Co", "Zeta Bank"]);
    expect(filterUnlisted(list, f({ query: "nse" })).map((x) => x.name)).toEqual(["NSE India"]);
    expect(filterUnlisted(list, f({ query: "ech" }))).toEqual([]);
  });

  it("filters by sector, price band and minimum investment", () => {
    expect(filterUnlisted(list, f({ sector: "Banking" })).map((x) => x.name)).toEqual(["Quiet Co", "Zeta Bank"]);
    expect(filterUnlisted(list, f({ price: "under-100" })).map((x) => x.name)).toEqual(["Zeta Bank"]);
    expect(filterUnlisted(list, f({ price: "500-2000" })).map((x) => x.name)).toEqual(["Alpha Tech"]);
    expect(filterUnlisted(list, f({ price: "on-request" })).map((x) => x.name)).toEqual(["Quiet Co"]);
    // Alpha 900 x 50 = 45,000; Zeta 40 x 1000 = 40,000; Mid 250 x 200 = 50,000; NSE 2100 x 100 = 2,10,000
    expect(filterUnlisted(list, f({ minimum: "25k-1l" })).map((x) => x.name)).toEqual(["Alpha Tech", "Mid Foods", "Zeta Bank"]);
    expect(filterUnlisted(list, f({ minimum: "1l-5l" })).map((x) => x.name)).toEqual(["NSE India"]);
  });

  it("sorts by price or minimum investment, with unpriced companies last", () => {
    expect(filterUnlisted(list, f({ sort: "price-asc" })).map((x) => x.name)).toEqual(["Zeta Bank", "Mid Foods", "Alpha Tech", "NSE India", "Quiet Co"]);
    expect(filterUnlisted(list, f({ sort: "price-desc" })).map((x) => x.name)).toEqual(["NSE India", "Alpha Tech", "Mid Foods", "Zeta Bank", "Quiet Co"]);
    expect(filterUnlisted(list, f({ sort: "minimum-asc" }))[0].name).toBe("Zeta Bank");
    expect(filterUnlisted(list, f({ sort: "minimum-desc" }))[0].name).toBe("NSE India");
  });
});

describe("unlisted filter URL params", () => {
  it("round-trips, omits defaults, and ignores unknown or oversized values", () => {
    const filters = f({ query: "csk", sector: "Sports", price: "100-500", minimum: "under-25k", sort: "price-desc" });
    const params = unlistedFiltersToParams(filters);
    expect(params.toString()).toBe("q=csk&sector=Sports&price=100-500&minimum=under-25k&sort=price-desc");
    expect(unlistedFiltersFromParams(params)).toEqual(filters);
    expect(unlistedFiltersToParams(DEFAULT_UNLISTED_FILTERS).toString()).toBe("");
    expect(unlistedFiltersFromParams(new URLSearchParams("price=free&sort=random&q=" + "x".repeat(200)))).toEqual({ ...DEFAULT_UNLISTED_FILTERS, query: "x".repeat(60) });
  });
});

describe("sectorOptions", () => {
  it("lists each sector once, most companies first, then A to Z", () => {
    expect(sectorOptions(list)).toEqual(["Banking", "Exchange", "FMCG", "Technology"]);
  });
});
