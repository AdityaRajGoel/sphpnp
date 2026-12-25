import { describe, it, expect, vi, afterEach } from "vitest";
// Build scripts, not app code - but they gate the sitemap and the 159
// prerendered stock pages, so they are on the deploy critical path and belong
// under the same vitest run as everything else.
import { fetchStockRoutes, assertStockPageCaptured } from "../../scripts/lib/stock-routes.mjs";
import { routeToFilePath } from "../../scripts/lib/route-paths.mjs";

const respondWith = (rows: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, status: 200, json: async () => rows })),
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchStockRoutes", () => {
  it("percent-encodes a symbol containing an ampersand", async () => {
    respondWith([{ symbol: "M&M" }, { symbol: "M&MFIN" }, { symbol: "RELIANCE" }]);
    await expect(fetchStockRoutes()).resolves.toEqual([
      "/stock/M%26M",
      "/stock/M%26MFIN",
      "/stock/RELIANCE",
    ]);
  });

  it("uppercases and trims symbols", async () => {
    respondWith([{ symbol: " reliance " }]);
    await expect(fetchStockRoutes()).resolves.toEqual(["/stock/RELIANCE"]);
  });

  it("keeps a traded stock with no market value yet, and drops one with no price either", async () => {
    respondWith([
      { symbol: "BHARATCOAL", market_cap: 0, price: 28.5 },
      { symbol: "BAGMANE", market_cap: 0, price: 0 },
      { symbol: "TCS", market_cap: 1000, price: 3000 },
    ]);
    await expect(fetchStockRoutes()).resolves.toEqual(["/stock/BHARATCOAL", "/stock/TCS"]);
  });

  // Fails closed. Returning [] would ship a sitemap and a dist/ with every
  // stock page missing, and nothing in the build output would say so.
  it("throws on an empty universe rather than returning no routes", async () => {
    respondWith([]);
    await expect(fetchStockRoutes()).rejects.toThrow(/refusing to build an incomplete site/i);
  });

  it("throws when the universe fetch fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 503, json: async () => [] })),
    );
    await expect(fetchStockRoutes()).rejects.toThrow(/HTTP 503/);
  });
});

describe("routeToFilePath", () => {
  it("writes the decoded filename a static host will look for", () => {
    // The bug: the encoded route was used verbatim as the filename, so
    // dist/stock/M%26M.html existed while /stock/M%26M resolved to M&M.html.
    expect(routeToFilePath("/stock/M%26M")).toBe("stock/M&M.html");
  });

  it("round-trips every route the sitemap advertises", async () => {
    respondWith([{ symbol: "M&M" }, { symbol: "RELIANCE" }]);
    const routes = await fetchStockRoutes();
    expect(routes.map(routeToFilePath)).toEqual([
      "stock/M&M.html",
      "stock/RELIANCE.html",
    ]);
  });

  it("maps the site root to index.html", () => {
    expect(routeToFilePath("/")).toBe("index.html");
  });

  it("keeps nested routes nested", () => {
    expect(routeToFilePath("/learn/recommendations")).toBe("learn/recommendations.html");
  });

  it("refuses a segment that decodes into a path separator", () => {
    expect(() => routeToFilePath("/stock/A%2F..%2Fetc")).toThrow(/unsafe path segment/);
  });

  it("refuses invalid percent-encoding rather than guessing", () => {
    expect(() => routeToFilePath("/stock/%E0%A4")).toThrow(/invalid percent-encoding/);
  });
});

describe("assertStockPageCaptured", () => {
  const peers = '<section aria-labelledby="peers-heading"><table><tr><td>₹1,200 Cr</td></tr></table></section>';

  it("rejects a ready page whose only figures are in the peer table", () => {
    const html = `<div data-stock-state="ready"><table><tr><td>-</td></tr></table>${peers}</div>`;
    expect(() => assertStockPageCaptured("/stock/X", html)).toThrow(/holds no figures/);
  });

  it("accepts a ready page with a figure in its own financials", () => {
    const html = `<div data-stock-state="ready"><table><tr><td>₹1,28,260.00 Cr</td></tr></table>${peers}</div>`;
    expect(() => assertStockPageCaptured("/stock/X", html)).not.toThrow();
  });
});

describe("assertStockPageCaptured, lighter pages", () => {
  it("accepts a lighter page that shows its 52-week range, and rejects one that does not", async () => {
    const { assertStockPageCaptured } = await import("../../scripts/lib/stock-routes.mjs");
    expect(() => assertStockPageCaptured("/stock/ABC", '<div data-stock-state="lite"><span>52-week low ₹120.00</span></div>')).not.toThrow();
    expect(() => assertStockPageCaptured("/stock/ABC", '<div data-stock-state="lite"></div>')).toThrow(/52-week/);
    expect(() => assertStockPageCaptured("/stock/ABC", '<div data-stock-state="lite"></div><div data-stock-state="ready"></div>')).toThrow(/more than one state/);
  });
});
