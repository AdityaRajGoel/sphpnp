import { describe, expect, it } from "vitest";
import { MARKET_TABS, instrumentOf, marketBySlug } from "@/lib/market-pages";
import { EMPTY_SCREEN, FILTER_FIELDS, LISTS, MOVERS, PAGE_SIZE, PRESETS, hasStocks, instrumentFor, limitText, listOf, moverOf, readScreen, rowOf, screenQuery, stockHref, writeScreen, type WorldStock } from "@/lib/world-stocks";
import { kindOf } from "@/lib/instrument-copy";
import { RESERVED_SLUGS } from "../../supabase/functions/_shared/market-catalog";
import { renderWorldStockPage, worldStockTitle } from "../../scripts/lib/world-routes.mjs";

const stock = (over: Partial<WorldStock> = {}): WorldStock => ({
  symbol: "6920.T", market: "japan", slug: "lasertec", name: "Lasertec", sector: "technology", price: 37230, currency: "JPY", price_inr: 21383.09,
  day: -1.9, year: 26.8, high52: 57490, low52: 28890, as_of: "2026-12-25", cap_usd: 20.6e9, cap_inr: 1.92e12, pe: 48.3, ...over,
} as WorldStock);
const field = (key: string) => FILTER_FIELDS.find((f) => f.key === key)!;
const read = (search: string) => readScreen(new URLSearchParams(search));

describe("a screen in the address", () => {
  it("survives being written and read back", () => {
    const screen = { ...EMPTY_SCREEN, market: "japan", sector: "technology", search: "laser", limits: { pe: { max: 20 }, yield: { min: 3, max: 15 } }, sort: "pe" as const, ascending: true, page: 3 };
    expect(readScreen(writeScreen(screen))).toEqual(screen);
    expect(writeScreen(EMPTY_SCREEN).toString()).toBe("");
  });
  it("ignores what is not a market, a sector, a column or a number", () => {
    expect(read("market=atlantis&sector=magic&sort=password&pe_min=cheap&page=-4&yield_max=")).toEqual(EMPTY_SCREEN);
    expect(read("page=2.9").page).toBe(2);
    expect(read("high_max=0").limits).toEqual({ high: { max: 0 } });
  });
  it("asks for one page of rows, with billions turned into dollars", () => {
    expect(screenQuery(read("cap_min=5&pe_max=12&page=3"))).toMatchObject({ limits: [{ column: "cap_usd", min: 5e9 }, { column: "pe", max: 12 }], from: 2 * PAGE_SIZE, count: PAGE_SIZE });
  });
  it("puts a limit in words", () => {
    expect(limitText(field("pe"), { max: 15 })).toBe("P/E up to 15");
    expect(limitText(field("cap"), { min: 10 })).toBe("Market value $10 billion or more");
    expect(limitText(field("high"), { min: -20, max: 0 })).toBe("From 52-week high −20% to 0%");
  });
  it("has ready-made screens that say something and read back whole", () => {
    for (const preset of PRESETS) expect(writeScreen(read(preset.search)).toString().split("&").sort(), preset.label).toEqual(preset.search.split("&").sort());
  });
});

describe("movers and lists", () => {
  it("fall back to the first movers list, and to nothing for an unknown list", () => {
    expect([moverOf("down").slug, moverOf("nonsense").slug, moverOf(null).slug]).toEqual(["down", MOVERS[0].slug, MOVERS[0].slug]);
    expect([listOf("low-debt")?.slug, listOf("nonsense")]).toEqual(["low-debt", null]);
  });
  it("state their rule in a sentence and recommend nothing", () => {
    for (const list of [...MOVERS, ...LISTS]) {
      expect(list.rule).toMatch(/\.$/);
      expect(`${list.title} ${list.rule}`).not.toMatch(/\b(best|top pick|undervalued|cheap|buy|sell|strong|should invest)\b/i);
    }
  });
});

describe("a listed company's page", () => {
  it("is built from its row when the catalog does not name it", () => {
    const own = instrumentFor(stock())!;
    expect(own).toMatchObject({ slug: "lasertec", item: { symbol: "6920.T", name: "Lasertec" } });
    expect(own.market).toBe(marketBySlug("japan"));
    expect(kindOf(own)).toBe("company");
    expect(instrumentFor(stock({ symbol: "7203.T", name: "Toyota" }))).toBe(instrumentOf("7203.T"));
    expect(instrumentFor(stock({ market: "atlantis" }))).toBeNull();
    expect(stockHref(stock())).toBe("/global-markets/japan/lasertec");
  });
  it("gives London prices in pence, as its chart does", () => {
    expect(rowOf(stock({ symbol: "RR.L", currency: "GBP", price: 12.4, high52: 13, low52: null }))).toMatchObject({ last: 1240, high52: 1300, low52: null, currency: "GBp" });
    expect(rowOf(stock())).toMatchObject({ last: 37230, currency: "JPY" });
    // A dollar share listed in London is quoted in whole dollars.
    expect(rowOf(stock({ symbol: "X.L", currency: "USD", price: 5 }))).toMatchObject({ last: 5, currency: "USD" });
  });
  it("cannot take the address of a country's own page", () => {
    for (const tab of MARKET_TABS) expect(RESERVED_SLUGS).toContain(tab);
    expect([hasStocks("japan"), hasStocks("crypto")]).toEqual([true, false]);
  });
});

describe("a company page written without a browser", () => {
  const shell = "<html><head><title>x</title></head><body><noscript>y</noscript></body></html>";
  it("names the company, its price in rupees and its own address", () => {
    const html = renderWorldStockPage(shell, stock({ name: "A&B <Co>" }));
    expect(html).toContain('<link rel="canonical" href="https://www.sphpnp.com/global-markets/japan/lasertec" />');
    expect(html).toContain("JPY 37,230.00, about ₹21,383.09, on 25 Dec 2026");
    expect(html).toContain("<h1>A&amp;B &lt;Co&gt; share price in rupees</h1>");
    expect(html).not.toMatch(/noindex|undefined|NaN|null/);
  });
  it("gives a smaller company's size in crore", () => {
    expect(renderWorldStockPage(shell, stock({ cap_inr: 4.2e10 }))).toContain("Market value about ₹4,200 crore.");
  });
  it("leaves out what is not known", () => {
    expect(renderWorldStockPage(shell, stock({ price_inr: null, cap_inr: null, pe: null } as never))).not.toMatch(/₹|P\/E|NaN|null/);
  });
  it("keeps titles short enough to be shown whole", () => {
    expect(worldStockTitle("Lasertec", "6920.T")).toBe("Lasertec share price in rupees (6920.T) | Rajat Finance");
    expect(worldStockTitle("International Consolidated Airlines Group of Europe and Asia", "IAG.L").length).toBeLessThanOrEqual(60);
  });
});
