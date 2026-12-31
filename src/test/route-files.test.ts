import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ASSET_TABS, MARKETS, MARKET_TABS } from "@/lib/market-pages";
import { SCREENS } from "@/lib/screens";
import { LISTS, hasStocks, listHref, sectorHref } from "@/lib/world-stocks";
import { PARTY_INDEX_ROUTE } from "../../scripts/lib/deal-party-routes.mjs";
import { MARKET_MOVER_ROUTES, screenRoutes, worldMarketRoutes } from "../../scripts/lib/market-list-routes.mjs";
import { themeRoutes } from "../../scripts/lib/theme-routes.mjs";
import { assetTabRoutes, countryTabRoutes, worldInvestorRoutes, worldListRoutes, worldRoutes, worldSectorRoutes } from "../../scripts/lib/world-routes.mjs";
import { INVESTORS } from "../../supabase/functions/_shared/investors";
import { WORLD_SECTORS } from "../../supabase/functions/_shared/world-stocks";

/*
 * nginx answers 404 for any path with no prerendered file and no location of its
 * own, even though the app then renders the page. /portfolio, linked from the main
 * menu, was served that way until 24 Dec 2026.
 */
const read = (path: string) => readFileSync(path, "utf-8");
const matches = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((m) => m[1]);

describe("routes and the files behind them", () => {
  it("prerenders, or gives an nginx location to, every fixed route in the app", () => {
    const routes = matches(read("src/App.tsx"), /path="(\/[a-z0-9/-]*)"/g);
    const served = new Set([
      ...matches(read("scripts/prerender.js"), /^\s*'(\/[a-z0-9/-]*)',?$/gm),
      ...MARKET_MOVER_ROUTES,
      ...worldRoutes(),
      ...themeRoutes(),
      // The hub pages of the lists the prerender script reads from the database.
      PARTY_INDEX_ROUTE, "/indices",
      ...matches(read("infra/vps/nginx/sphpnp-com.conf"), /location = (\/[a-z0-9/-]+) /g),
    ]);
    expect(routes.length).toBeGreaterThan(60);
    expect(routes.filter((route) => !served.has(route))).toEqual([]);
  });

  it("keeps the security headers wherever a location sets a header of its own, which drops the shared ones", () => {
    const blocks = read("infra/vps/nginx/sphpnp-com.conf").match(/^ {4}location [^{]+\{[\s\S]*?(?:\}$|^ {4}\})/gm) ?? [];
    const own = blocks.filter((block) => block.includes("add_header"));
    expect(own.length).toBeGreaterThan(6);
    expect(own.filter((block) => !block.includes("snippets/sphpnp-headers.conf")).map((block) => block.split("{")[0].trim())).toEqual([]);
  });

  it("gives every screen its own file", () => {
    expect(screenRoutes()).toEqual(SCREENS.map((screen) => `/screens/${screen.id}`));
  });

  it("gives every foreign market its own file", () => {
    expect(worldMarketRoutes()).toEqual(MARKETS.map((market) => `/global-markets/${market.slug}`));
  });

  it("gives the world pages, sectors, lists and every country's tabs their own files", () => {
    expect(worldSectorRoutes()).toEqual(WORLD_SECTORS.map((s) => sectorHref(s.slug)));
    expect(worldListRoutes()).toEqual(LISTS.map((l) => listHref(l.slug)));
    const tabs = countryTabRoutes();
    for (const market of MARKETS) {
      const own = tabs.filter((route) => route.startsWith(`/global-markets/${market.slug}/`)).map((route) => route.split("/")[3]);
      expect(own).toEqual(MARKET_TABS.filter((tab) => (tab === "economy" ? !!market.worldBank : hasStocks(market.slug))));
    }
    expect(new Set(worldRoutes()).size).toBe(worldRoutes().length);
  });

  it("gives every page beside an asset class, and every investor, a route and a file", () => {
    const app = read("src/App.tsx");
    const routes = assetTabRoutes();
    expect(routes).toEqual(Object.entries(ASSET_TABS).flatMap(([market, tabs]) => tabs.map((t) => `/global-markets/${market}/${t.slug}`)));
    for (const route of routes) expect(app).toContain(`path="${route}"`);
    expect(worldInvestorRoutes()).toEqual(INVESTORS.map((i) => `/global-markets/investors/${i.slug}`));
  });

  // A new kind of page ("/screens/:id") has to be added to the prerender script and the
  // sitemap by hand; this fails until someone says where its files come from.
  it("knows where the files for every kind of page come from", () => {
    const kinds = matches(read("src/App.tsx"), /path="(\/[a-z0-9/:-]*\/):[a-z]+"/g);
    const built: Record<string, string> = {
      "/bulk-block-deals/investor/": "fetchDealPartyRoutes", "/global-markets/": "worldMarketRoutes", "/global-markets/:market/": "fetchInstrumentRoutes", "/global-markets/sectors/": "worldSectorRoutes", "/global-markets/investors/": "worldInvestorRoutes", "/global-markets/lists/": "worldListRoutes", "/indices/": "fetchMarketListRoutes", "/sectors/": "fetchMarketListRoutes",
      "/directors/": "fetchDirectors", "/etfs/": "fetchEtfs", "/ipo/": "fetchIpoRoutes", "/learn/": "learnArticleRoutes", "/markets/": "MARKET_MOVER_ROUTES", "/mutual-funds/": "fetchFunds", "/nps/": "fetchNpsFunds", "/reits/": "fetchTrusts", "/screens/": "screenRoutes", "/themes/": "themeRoutes", "/daily/": "fetchDailyRoutes",
      "/stock/": "fetchStockRoutes", "/unlisted-space/": "fetchUnlistedRoutes",
    };
    expect([...new Set(kinds)].sort()).toEqual(Object.keys(built).sort());
    const prerender = read("scripts/prerender.js");
    for (const source of Object.values(built)) expect(prerender).toContain(source);
  });
});
