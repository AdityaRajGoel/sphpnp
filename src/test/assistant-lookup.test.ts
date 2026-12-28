import { describe, expect, it } from "vitest";
import { bondSummaryFact, categoryFact, etfFact, foreignFact, fundFact, goldBondFact, indexFact, ipoFact, lookUp, marketFact, moversFact, stockFact } from "../../supabase/functions/_shared/assistant-lookup";

const plan = (over: Record<string, unknown>) => ({
  scheme_code: "1", scheme_name: "HDFC Flexi Cap Fund - Growth Option - Direct Plan", slug: "hdfc-flexi-cap-fund", amc: "HDFC Mutual Fund", plan: "direct" as const, nav: 2145.6789, nav_date: "2026-12-24",
  ret_1y: 8.5, ret_3y: 21.35, ret_5y: null, fund_category: "Flexi Cap", fund_group: "Equity", ...over,
});
const STOCK = { symbol: "HDFCBANK", trade_date: "2026-12-28", close: 1012.5, change_pct: -0.4, high_52: 1100, low_52: 880, pe: 20.1, market_cap_cr: 1540000, deliv_per: 61.2 };

describe("figures written down for the model", () => {
  it("states what is stored with its date and leaves out what is not", () => {
    expect(stockFact("HDFC Bank Limited", { ...STOCK, pe: null })).toBe(
      "HDFC Bank Limited (NSE: HDFCBANK, as of 2026-12-28): close ₹1,012.5, change on the day -0.4%, 52-week low ₹880, 52-week high ₹1,100, market cap ₹15,40,000 crore, delivery 61.2% of volume");
    expect(stockFact("Orchid Tiny", undefined)).toBe("Orchid Tiny: listed on NSE, no figures stored");
  });
  it("gives both plans of a fund, and leaves out a return it has no history for", () => {
    const text = fundFact([plan({}), plan({ scheme_code: "2", plan: "regular", nav: 1990.1, ret_1y: 7.7 })]);
    expect(text.split("\n")).toHaveLength(2);
    expect(text).toContain("HDFC Flexi Cap Fund, direct plan (Flexi Cap, NAV of 2026-12-24): NAV ₹2,145.6789, return over 1 year +8.5%, return over 3 years a year +21.35%");
    expect(text).not.toContain("5 years");
  });
  it("counts a fund once in its category, and not a wound-up one", () => {
    const rows = [plan({}), plan({ scheme_code: "9", ret_1y: 1 }), plan({ slug: "b", ret_1y: 10, ret_3y: 15 }), plan({ slug: "c", ret_1y: 12, ret_3y: null }), plan({ slug: "old", ret_1y: 90, nav_date: "2024-01-01" })];
    expect(categoryFact("Flexi Cap", rows)).toBe("Flexi Cap funds, median return of 3 direct plans: 1 year +10%, 3 years a year +18.18%");
  });
  it("says a yield in per cent and its change in points, a rate in rupees", () => {
    expect(marketFact({ kind: "yield", name: "10-year note", last: 5.028, day: 0, month: 0.124, year: 0.892, as_of: "2026-12-24" })).toContain("yield 5.03%, change on the day 0 percentage points, in a month 0.12 percentage points");
    expect(marketFact({ kind: "rate", name: "Euro", last: 99.8994, day: 0.85, as_of: "2026-12-28", currency: "INR" })).toContain("last 99.9 rupees for one");
    expect(marketFact({ kind: "price", name: "WTI crude", last: 80.92, unit: "barrel", currency: "USD", as_of: "2026-12-28", inr: { year: 45 } })).toContain("last 80.92 USD per barrel, in a year in rupees +45%");
    expect(marketFact(null)).toBeNull();
  });
  it("writes foreign companies, indices, ETFs, gold bonds, bonds and the day's movers", () => {
    expect(foreignFact({ name: "Apple", symbol: "AAPL", market: "us", as_of: "2026-12-24", price: 345.67, currency: "USD", price_inr: 32318, cap_usd: 5.02e12, pe: 41 })).toContain("price 345.67 USD, in rupees ₹32,318, market value $5.02 trillion, P/E 41");
    expect(indexFact({ index_name: "Nifty IT", trade_date: "2026-12-28", close: 41000, pe: 28.4 })).toBe("Nifty IT (as of 2026-12-28): close 41,000, P/E 28.4");
    expect(etfFact({ symbol: "GOLDBEES", name: "Nippon India ETF Gold BeES", underlying: "Gold", price: 120.4, nav: 119.9, premium_pct: 0.42, as_of: "2026-12-28T10:00:00Z" })).toContain("Nippon India ETF Gold BeES (GOLDBEES), an ETF that follows Gold (as of 2026-12-28): price ₹120.4, NAV ₹119.9, price above or below NAV +0.42%");
    expect(goldBondFact({ symbol: "SGBAUG28V", matures_month: "2028-08-01", price: 14800, issue_price: 5334, traded_on: "2026-12-28" })).toContain("repaid 2028-08 (last traded 2026-12-28): price of one gram ₹14,800");
    expect(bondSummaryFact([{ kind: "state", listed: 4394, traded: 14, traded_on: "2026-12-28", value: null }])).toBe("State bonds listed on NSE: listed 4,394, traded on 2026-12-28 14");
    expect(moversFact([{ kind: "gainers", as_of: "2026-12-28T10:30:00Z", payload: [{ symbol: "AAA", name: null, change_pct: 12.5, price: 40 }] }, { kind: "breadth", as_of: "2026-12-28T10:30:00Z", payload: { advances: 1404, declines: 2255, unchanged: 123 } }]))
      .toBe("Largest rises on NSE on 2026-12-28: AAA +12.5% at ₹40\nNSE breadth on 2026-12-28: 1,404 stocks rose, 2,255 fell, 123 unchanged");
  });
  it("gives an IPO's published dates and no grey-market figure", () => {
    const text = ipoFact({ name: "Acme Solar", board: "mainboard", status: "open", price_band_min: 100, price_band_max: 110, lot_size: 130, open_date: "2026-12-26", close_date: "2026-12-30", gmp: 55 });
    expect(text).toBe("Acme Solar IPO (mainboard, open): price band ₹100 to ₹110, lot 130 shares, opens 2026-12-26, closes 2026-12-30");
  });
});

// ---- the whole lookup against a stand-in for the database ---------------------

type Call = { table: string; filters: Record<string, unknown> };
const INDEX = [
  { kind: "stock", code: "HDFCBANK", name: "HDFC Bank", name_key: "hdfc bank", code_key: "hdfcbank", path: "/stock/HDFCBANK", size: 1540000 },
  { kind: "stock", code: "TCS", name: "Tata Consultancy Services", name_key: "tata consultancy services", code_key: "tcs", path: "/stock/TCS", size: 1000000 },
  { kind: "fund", code: "hdfc-flexi-cap-fund", name: "HDFC Flexi Cap Fund", name_key: "hdfc flexi cap fund", code_key: "hdfc flexi cap fund", path: "/mutual-funds/hdfc-flexi-cap-fund", size: null },
  { kind: "market", code: "GC=F", name: "Gold", name_key: "gold", code_key: "gc f", path: "/global-markets/commodities/gold", size: null },
];
const TABLES: Record<string, Record<string, unknown>[]> = {
  stock_lite_metrics: [STOCK, { ...STOCK, symbol: "TCS", close: 3500 }], mf_schemes: [plan({})],
  world_instruments: [{ symbol: "GC=F", row: { kind: "price", name: "Gold", last: 4400, currency: "USD", unit: "ounce", as_of: "2026-12-28" } }],
  mcx_active_latest: [{ symbol: "GOLD", trade_date: "2026-12-28", expiry: "2027-02-05", unit: "10 GRMS", close: 141000, change_pct: 0.5 }],
  site_index: INDEX, nse_bond_summary: [{ kind: "government", listed: 132, traded: 43, traded_on: "2026-12-28", value: 272200000 }],
};
function database(broken = false) {
  const calls: Call[] = [];
  const from = (table: string) => {
    const call: Call = { table, filters: {} };
    calls.push(call);
    const query: Record<string, unknown> = {};
    for (const name of ["select", "order", "limit", "gte", "not", "in", "or"]) query[name] = () => query;
    query.eq = (column: string, value: unknown) => { call.filters[column] = value; return query; };
    query.then = (resolve: (v: unknown) => unknown) => Promise.resolve(broken
      ? { data: null, error: { message: `relation "${table}" does not exist` } }
      : { data: (TABLES[table] ?? []).filter((r) => Object.entries(call.filters).every(([k, v]) => !(k in r) || r[k] === v)) }).then(resolve);
    return query;
  };
  const rpc = (_name: string, { p_terms }: { p_terms: string[] }) => Promise.resolve(broken ? { data: null } : {
    data: p_terms.flatMap((term) => INDEX.map((e) => ({ ...e, detail: null, term, fit: e.code_key === term ? 0 : e.name_key === term ? 1 : e.name_key.startsWith(`${term} `) ? 2 : 9 })).filter((e) => e.fit < 9)),
  });
  return { sb: { from, rpc }, calls };
}
const ask = (question: string, route = "/", history: { role: "user" | "ai"; text: string }[] = [], broken = false) => lookUp(database(broken).sb, question, history, route);

describe("looking a question up", () => {
  it("answers about a stock from any page, with a link to its page", async () => {
    const { facts, links } = await ask("How is HDFC Bank doing?");
    expect(facts).toContain("HDFC Bank (NSE: HDFCBANK, as of 2026-12-28): close ₹1,012.5");
    expect(links).toEqual([{ title: "HDFC Bank", path: "/stock/HDFCBANK" }]);
  });
  it("sets a fund beside its category", async () => {
    const { facts, links } = await ask("HDFC Flexi Cap Fund returns?");
    expect(facts).toContain("HDFC Flexi Cap Fund, direct plan");
    expect(facts).toContain("Flexi Cap funds, median return of 1 direct plans");
    expect(links[0].path).toBe("/mutual-funds/hdfc-flexi-cap-fund");
  });
  it("gives gold abroad and on MCX", async () => {
    const { facts } = await ask("gold price today");
    expect(facts).toContain("Gold (as of 2026-12-28): last 4,400 USD per ounce");
    expect(facts).toContain("MCX GOLD future of 2027-02-05 (as of 2026-12-28): close ₹1,41,000 for 10 GRMS");
  });
  it("reads a follow-up that names nothing as being about the last question", async () => {
    const history = [{ role: "user" as const, text: "How is TCS doing?" }, { role: "ai" as const, text: "..." }];
    expect((await ask("and what is its P/E?", "/", history)).links[0]).toEqual({ title: "Tata Consultancy Services", path: "/stock/TCS" });
    expect((await ask("How is HDFC Bank?", "/", history)).facts).not.toContain("NSE: TCS");
  });
  it("knows which fund's page the reader is on, and does not link to the page they are reading", async () => {
    const { facts, links } = await ask("Explain these returns", "/mutual-funds/hdfc-flexi-cap-fund");
    expect(facts).toContain("HDFC Flexi Cap Fund, direct plan");
    expect(links.map((l) => l.path)).not.toContain("/mutual-funds/hdfc-flexi-cap-fund");
  });
  it("leaves the stock of the current page to the page's own context", async () => {
    expect((await ask("Is HDFC Bank near its high?", "/stock/HDFCBANK")).facts).toBe("");
  });
  it("covers a subject with no name in it, and links to its page", async () => {
    const { facts, links } = await ask("How many government bonds trade?");
    expect(facts).toContain("Government bonds listed on NSE: listed 132");
    expect(links.map((l) => l.path)).toContain("/bonds/government");
  });
  it("still answers, with links to pages, when a table is missing", async () => {
    expect(await ask("HDFC Bank and government bonds", "/ipo/acme", [], true)).toEqual({ facts: "", links: expect.arrayContaining([{ title: "Government bonds", path: "/bonds/government" }]) });
  });
});
