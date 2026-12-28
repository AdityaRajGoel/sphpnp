import { describe, expect, it } from "vitest";
import { CURRENCIES } from "../../supabase/functions/_shared/currency-list";
import { catalogItem, instrumentAt, instrumentOf, instrumentPath, INSTRUMENTS, marketBySlug, marketForCountry, marketItems, MARKETS, MARKET_REGIONS, WORLD_BANK_COUNTRIES } from "../../supabase/functions/_shared/market-catalog";
import { itemSlug } from "../../supabase/functions/_shared/item-slug";
import { WORLD_INDICES } from "../../supabase/functions/_shared/world-markets";
import { marketDescription, marketFaq } from "@/lib/market-page-copy";
import { INDIA_SLUG, marketSlugForZone } from "@/lib/market-region";
import { marketHref, regionMarkets } from "@/lib/market-pages";

describe("the market catalog", () => {
  it("has one page per slug, each in a known region", () => {
    expect(new Set(MARKETS.map((m) => m.slug)).size).toBe(MARKETS.length);
    const regions = MARKET_REGIONS.map((r) => r.id);
    for (const m of MARKETS) expect(regions).toContain(m.region);
  });

  it("lists no symbol twice on a page, and no empty group", () => {
    for (const m of MARKETS) {
      const symbols = marketItems(m).map((i) => i.symbol);
      expect(new Set(symbols).size, m.slug).toBe(symbols.length);
      expect(m.groups.every((g) => g.items.length > 0), m.slug).toBe(true);
    }
  });

  it("gives every country page an exchange, a currency the converter knows, and companies", () => {
    const codes = new Set(CURRENCIES.map((c) => c.code));
    for (const m of MARKETS.filter((x) => x.type === "country")) {
      expect(m.hours, m.slug).toBeDefined();
      expect(codes.has(m.currency!), `${m.slug} ${m.currency}`).toBe(true);
      expect(m.groups.some((g) => g.id === "companies"), m.slug).toBe(true);
    }
  });

  it("prices funds in money and shows indices in points", () => {
    expect(catalogItem("^GSPC")?.kind).toBe("index");
    expect(catalogItem("UAE")?.kind).toBeUndefined();
    expect(catalogItem("^VIX")?.kind).toBe("gauge");
    expect(catalogItem("AAPL")?.kind).toBeUndefined();
  });

  it("serves listed symbols and markets only", () => {
    expect(catalogItem("GME")).toBeNull();
    expect(catalogItem({ symbol: "AAPL" })).toBeNull();
    expect(marketBySlug("__proto__")).toBeNull();
    expect(marketBySlug(undefined)).toBeNull();
  });

  it("links world-board rows to pages that exist", () => {
    const linked = WORLD_INDICES.filter((i) => marketForCountry(i.country));
    expect(linked.length).toBeGreaterThan(20);
    expect(marketForCountry("IN")).toBeNull();
    expect(marketForCountry(undefined)).toBeNull();
  });

  it("asks the World Bank for each country once", () => {
    expect(new Set(WORLD_BANK_COUNTRIES).size).toBe(WORLD_BANK_COUNTRIES.length);
    for (const code of WORLD_BANK_COUNTRIES) expect(code).toMatch(/^[A-Z]{3}$/);
  });

  it("writes a description that fits a search result and answers for every page", () => {
    for (const m of MARKETS) {
      const text = marketDescription(m);
      expect(text.length, `${m.slug}: ${text}`).toBeGreaterThanOrEqual(100);
      expect(text.length, `${m.slug}: ${text}`).toBeLessThanOrEqual(175);
      expect(m.seoTitle.length, m.seoTitle).toBeLessThanOrEqual(60);
      expect(marketFaq(m, 2026).length, m.slug).toBeGreaterThanOrEqual(3);
      for (const { a } of marketFaq(m, 2026)) expect(a).not.toMatch(/undefined|null/);
    }
  });
});

describe("the switcher", () => {
  it("puts India first in its region and sends it to Market Pulse", () => {
    expect(regionMarkets("asia")[0]).toEqual({ slug: INDIA_SLUG, label: "India", href: "/market-pulse" });
    expect(marketHref("world")).toBe("/global-markets");
    expect(marketHref("uk")).toBe("/global-markets/uk");
  });
});

describe("the reader's region", () => {
  it.each([
    ["Asia/Kolkata", "india"], ["Asia/Calcutta", "india"], ["Asia/Dubai", "uae"], ["Asia/Riyadh", "saudi-arabia"], ["Europe/London", "uk"],
    ["America/New_York", "us"], ["America/Indiana/Knox", "us"], ["Pacific/Honolulu", "us"], ["America/Toronto", "canada"], ["America/Sao_Paulo", "brazil"],
    ["America/Mexico_City", "mexico"], ["Asia/Tokyo", "japan"], ["Asia/Seoul", "south-korea"], ["Europe/Zurich", "switzerland"], ["Europe/Dublin", "europe"],
    ["Australia/Perth", "australia"], ["Pacific/Auckland", "new-zealand"], ["Africa/Johannesburg", "south-africa"], ["Asia/Jerusalem", "israel"],
  ])("reads %s as %s", (zone, slug) => expect(marketSlugForZone(zone)).toBe(slug));

  it("suggests nothing where there is no page for the place", () => {
    for (const zone of ["UTC", "Africa/Nairobi", "Asia/Kathmandu", "America/Bogota", "", undefined]) expect(marketSlugForZone(zone)).toBeNull();
  });

  it("only ever names a market that exists", () => {
    const pages = new Set([INDIA_SLUG, ...MARKETS.map((m) => m.slug)]);
    for (const zone of Intl.supportedValuesOf("timeZone")) {
      const slug = marketSlugForZone(zone);
      if (slug) expect(pages.has(slug), `${zone} ${slug}`).toBe(true);
    }
  });
});

describe("instrument pages", () => {
  it("gives every instrument one address of its own", () => {
    const paths = INSTRUMENTS.map((i) => instrumentPath(i.item.symbol));
    expect(new Set(paths).size).toBe(INSTRUMENTS.length);
    for (const path of paths) expect(path).toMatch(/^\/global-markets\/[a-z-]+\/[a-z0-9]+(-[a-z0-9]+)*$/);
    // "compare" is a page of its own beside the markets.
    expect(marketBySlug("compare")).toBeNull();
  });
  it("keeps a company under its own country, not under Europe", () => {
    expect(instrumentPath("SAP.DE")).toBe("/global-markets/germany/sap");
    expect(instrumentPath("ABI.BR")).toBe("/global-markets/europe/ab-inbev-belgium");
    expect(instrumentAt("germany", "sap")?.item.symbol).toBe("SAP.DE");
    expect(instrumentAt("europe", "sap-germany")).toBeNull();
    expect(instrumentAt("germany", undefined)).toBeNull();
    expect(instrumentOf("GME")).toBeNull();
    expect(instrumentPath("GME")).toBeNull();
  });
  it("writes names as plain addresses", () => {
    expect(["S&P 500", "Hermès", "L'Oréal", "Ørsted", "Şişecam", "Yapı Kredi", "McDonald's", "H&M"].map(itemSlug)).toEqual(["sp-500", "hermes", "loreal", "orsted", "sisecam", "yapi-kredi", "mcdonalds", "hm"]);
  });
  it("gives every company a line of business", () => {
    for (const m of MARKETS) for (const i of m.groups.find((g) => g.id === "companies")?.items ?? []) expect(i.sector, i.symbol).toBeTruthy();
  });
});

describe("indices that come with the latest day only", () => {
  // The Thai one had a link on eleven pages and no page behind it (28 Dec 2026).
  it("are listed on their market's page, and nothing links to a page of their own", () => {
    const noted = MARKETS.flatMap((m) => m.groups).filter((g) => /latest day only/.test(g.note ?? ""));
    expect(noted.length).toBeGreaterThanOrEqual(3);
    const indices = noted.flatMap((g) => g.items).filter((i) => i.kind === "index");
    expect(indices.map((i) => i.symbol)).toContain("^SET.BK");
    expect(indices.filter((i) => instrumentPath(i.symbol)).map((i) => i.symbol)).toEqual([]);
  });
});
