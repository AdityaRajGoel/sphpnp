import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PARTY_INDEX_ROUTE } from "../../scripts/lib/deal-party-routes.mjs";
import { MARKET_MOVER_ROUTES } from "../../scripts/lib/market-list-routes.mjs";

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
      // The hub pages of the lists the prerender script reads from the database.
      PARTY_INDEX_ROUTE, "/indices",
      ...matches(read("infra/vps/nginx/sphpnp-com.conf"), /location = (\/[a-z0-9/-]+) /g),
    ]);
    expect(routes.length).toBeGreaterThan(60);
    expect(routes.filter((route) => !served.has(route))).toEqual([]);
  });
});
