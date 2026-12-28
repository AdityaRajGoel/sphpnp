import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { etfsFrom, renderEtfPage } from "../../scripts/lib/etf-routes.mjs";
import { arrangeEtfs, etfDescription, etfName, etfTitle, gapFromNav, gapSummary, liquidity, navDay, paysOut, sameIndex, unitPrices, type EtfOverview } from "@/lib/etf-page";

const etf = (over: Partial<EtfOverview>): EtfOverview => ({
  symbol: "NIFTYBEES", name: "Nippon India ETF Nifty 50 BeES", amc: "Nippon India Mutual Fund", isin: "INF204KB14I2", kind: "equity", tracks: "Nifty 50", underlying: "Nifty 50", listed_on: "2002-01-08", face_value: 1,
  price: 289.2, change_pct: 0.3, nav: 288.5283, nav_date: "2026-12-24", premium_pct: 0.23, volume: 100, value: 3e9, week52_high: 300, week52_low: 250, as_of: null,
  scheme_code: "140084", fund_nav: 288.5283, fund_nav_date: "2026-12-24", ret_1m: 1, ret_3m: 2, ret_6m: 3, ret_1y: -1.96, ret_3y: 6.25, ret_5y: 9.17, ...over,
});
const bar = (trade_date: string, close: number, turnover_lacs = 100, deliv_pct: number | null = 50) => ({ trade_date, close, volume: 10, turnover_lacs, deliv_pct });

describe("names and search text", () => {
  it("falls back to the symbol when AMFI has no record of the fund", () => {
    expect(etfName(etf({}))).toBe("Nippon India ETF Nifty 50 BeES");
    expect(etfName(etf({ name: null, symbol: "LIQUIDSBI" }))).toBe("LIQUIDSBI");
  });
  it("keeps titles and descriptions within what a search result shows", () => {
    expect(etfTitle(etf({}))).toBe("Nippon India ETF Nifty 50 BeES (NIFTYBEES): Price and NAV");
    for (const e of [etf({}), etf({ symbol: "MIDSMALL", name: "Mirae Asset Nifty MidSmallcap400 Momentum Quality 100 ETF", tracks: "Nifty MidSmallcap 400 Momentum Quality 100" })]) {
      expect(etfTitle(e).length).toBeLessThanOrEqual(60);
      expect(etfTitle(e)).toContain(e.symbol);
      expect(etfDescription(e).length).toBeLessThanOrEqual(160);
      expect(etfDescription(e)).toMatch(/\.$/);
    }
  });
});

describe("navDay", () => {
  it("dates a NAV by AMFI when NSE only stamps yesterday on it", () => {
    expect(navDay(etf({ nav_date: "2026-12-27", fund_nav_date: "2026-12-24" }))).toBe("2026-12-24");
    expect(navDay(etf({ nav: 290.1, nav_date: "2026-12-28", fund_nav_date: "2026-12-24" }))).toBe("2026-12-28");
    expect(navDay(etf({ fund_nav: null, fund_nav_date: null }))).toBe("2026-12-24");
  });
  it("never names a day the market was shut once AMFI has moved on to a newer NAV", () => {
    // Monday night: the board still has Thursday's NAV as Sunday's, and AMFI has Monday's. Friday was Christmas.
    expect(navDay(etf({ nav_date: "2026-12-27", fund_nav: 289.7851, fund_nav_date: "2026-12-28" }))).toBe("2026-12-24");
  });
});

describe("paysOut", () => {
  it("knows a fund that pays its income out by a NAV that never moves", () => {
    expect(paysOut(etf({ kind: "debt", fund_nav: 1000, ret_1y: 0 }))).toBe(true);
    expect(paysOut(etf({ kind: "debt", fund_nav: 1120.1, ret_1y: 5.4 }))).toBe(false);
    expect(paysOut(etf({ ret_1y: 0.02 }))).toBe(false);
  });
});

describe("prices", () => {
  it("does not draw a unit split as a crash", () => {
    expect(unitPrices([bar("2026-08-27", 228.4), bar("2026-08-28", 23.21)]).map((p) => p.close)).toEqual([22.84, 23.21]);
  });
  it("sets each close beside the NAV of the same day only", () => {
    const gaps = gapFromNav([bar("2026-12-22", 101), bar("2026-12-23", 99), bar("2026-12-24", 100)], [{ date: "2026-12-22", nav: 100 }, { date: "2026-12-24", nav: 100 }]);
    expect(gaps).toEqual([{ date: "2026-12-22", pct: 1 }, { date: "2026-12-24", pct: 0 }]);
  });
  it("leaves out a day whose two figures are in different units", () => {
    expect(gapFromNav([bar("2026-08-28", 23.21)], [{ date: "2026-08-28", nav: 229 }])).toEqual([]);
  });
});

describe("gapSummary", () => {
  it("gives the middle gap, both extremes and how often it was close", () => {
    const days = [0.1, -0.2, 0.3, 2, -1.5].map((pct, i) => ({ date: `2026-12-0${i + 1}`, pct }));
    expect(gapSummary(days)).toEqual({ days: 5, usual: 0.3, high: { date: "2026-12-04", pct: 2 }, low: { date: "2026-12-05", pct: -1.5 }, close: 3 });
    expect(gapSummary([])).toBeNull();
  });
});

describe("liquidity", () => {
  it("takes the middle day of the last three months, in rupees", () => {
    const l = liquidity([bar("2026-01-01", 10, 9000), bar("2026-12-22", 10, 100, 40), bar("2026-12-23", 10, 300, 60), bar("2026-12-24", 10, 200, null)]);
    expect(l).toEqual({ days: 3, value: 200e5, delivery: 50 });
  });
});

describe("arrangeEtfs", () => {
  const rows = [etf({}), etf({ symbol: "GOLDBEES", name: "Nippon India ETF Gold BeES", tracks: "Gold", underlying: "Gold", value: 4e9, premium_pct: -0.8, ret_1y: 24 }), etf({ symbol: "STALE", name: null, premium_pct: 60, value: null, ret_1y: null })];
  it("finds a fund by its name, its index or its symbol", () => {
    expect(arrangeEtfs(rows, "nippon gold", "value").map((e) => e.symbol)).toEqual(["GOLDBEES"]);
    expect(arrangeEtfs(rows, "nifty 50", "symbol").map((e) => e.symbol)).toEqual(["NIFTYBEES", "STALE"]);
  });
  it("does not put a stale NAV at the top of the premiums", () => {
    expect(arrangeEtfs(rows, "", "premium").map((e) => e.symbol)).toEqual(["NIFTYBEES", "GOLDBEES", "STALE"]);
    expect(arrangeEtfs(rows, "", "ret_1y")[0].symbol).toBe("GOLDBEES");
  });
});

describe("the static page behind it", () => {
  const shell = readFileSync("index.html", "utf8");
  it("has the same title as the live page, and the figures for a reader without scripts", () => {
    const html = renderEtfPage(shell, etf({}));
    expect(html).toContain(`<title>${etfTitle(etf({}))}</title>`);
    expect(html).toContain("It follows Nifty 50. Price ₹289.20, NAV ₹288.5283 on 24 Dec 2026, +0.23% against NAV. Its NAV changed −1.96% in a year");
    expect(html).toContain('href="https://www.sphpnp.com/etfs/NIFTYBEES"');
  });
  it("skips rows without a price", () => {
    expect(etfsFrom([{ symbol: "A", price: "1.5" }, { symbol: "B", price: null }, { symbol: "../x", price: 1 }]).map((e: { symbol: string }) => e.symbol)).toEqual(["A"]);
  });
});

describe("sameIndex", () => {
  it("puts the most traded first and keeps the fund itself in the list", () => {
    const rows = [etf({}), etf({ symbol: "A", value: 5e9 }), etf({ symbol: "B", value: null }), etf({ symbol: "GOLD1", tracks: "Gold", value: 9e9 })];
    expect(sameIndex(rows, etf({})).map((r) => r.symbol)).toEqual(["A", "NIFTYBEES", "B"]);
  });
});
