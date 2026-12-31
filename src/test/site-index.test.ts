import { describe, expect, it } from "vitest";
import { INDEX_NAMES, indexPath } from "@/lib/market-lists";
import { INDEX_PAGES, lookupKey, nameKey, pickMatches, questionTerms, siteEntries, type SiteEntry, type SiteMatch, type SiteSources } from "../../supabase/functions/_shared/site-index";
import { readSiteSources } from "../../supabase/functions/_shared/site-index-read";

const SOURCES: SiteSources = {
  stocks: [
    { symbol: "HDFCBANK", name: "HDFC Bank Limited", market_cap_cr: 1300000 }, { symbol: "ICICIBANK", name: "ICICI Bank Limited", market_cap_cr: 1200000 }, { symbol: "TCS", name: "Tata Consultancy Services Limited", market_cap_cr: 900000 },
    { symbol: "RELIANCE", name: "Reliance Industries Limited", market_cap_cr: 1700000 }, { symbol: "RELINFRA", name: "Reliance Infrastructure Limited", market_cap_cr: 7000 }, { symbol: "SBIN", name: "State Bank of India", market_cap_cr: 900000 },
    { symbol: "M&M", name: "Mahindra & Mahindra Limited", market_cap_cr: 400000 }, { symbol: "IDEA", name: "Vodafone Idea Limited", market_cap_cr: 90000 }, { symbol: "SMALLCO", name: "Orchid Tiny Limited", market_cap_cr: 40 },
    { symbol: "BHARTIARTL", name: "Bharti Airtel Limited", market_cap_cr: 1100000 }, { symbol: "SAIL", name: "Steel Authority of India Limited", market_cap_cr: 60000 },
  ],
  funds: [
    { slug: "hdfc-flexi-cap-fund", scheme_name: "HDFC Flexi Cap Fund - Growth Option - Direct Plan", fund_category: "Flexi Cap", amc: "HDFC Mutual Fund", nav_date: "2026-12-24" },
    { slug: "parag-parikh-flexi-cap-fund", scheme_name: "Parag Parikh Flexi Cap Fund - Direct Plan - Growth", fund_category: "Flexi Cap", amc: "PPFAS Mutual Fund", nav_date: "2026-12-24" },
    { slug: "old-fund", scheme_name: "Old Fund", fund_category: "Large Cap", amc: null, nav_date: "2019-01-01" },
  ],
  foreign: [{ symbol: "AAPL", market: "us", slug: "apple", name: "Apple", cap_usd: 5e12 }, { symbol: "GOOGL", market: "us", slug: "alphabet", name: "Alphabet", cap_usd: 4e12 }],
  markets: [{ symbol: "GC=F", market: "commodities", name: "Gold", path: "/global-markets/commodities/gold" }, { symbol: "INR=X", market: "currencies", name: "US dollar", path: "/global-markets/currencies/us-dollar" }],
  bonds: [{ issuer: "National Housing Bank", bonds: 12 }, { issuer: "HDFC Bank Limited", bonds: 1 }],
  indices: ["Nifty 50", "Nifty Bank", "Nifty Healthcare Index", "Nifty Oil & Gas", "Nifty Tata Group"], trusts: [{ symbol: "EMBASSY", name: "Embassy Office Parks REIT", kind: "reit", turnover_lacs: 3128 }],
  pensions: [{ scheme_id: "SM008001", scheme_name: "HDFC PENSION SCHEME E - TIER I", pfm: "HDFC", pfm_short: "HDFC", scheme_group: "Tier I", asset_class: "E", plan: "regular", nav_date: "2026-12-24", nav: 52, history_from: "2016-12-09", ret_1d: null, ret_1m: null, ret_3m: null, ret_6m: null, ret_1y: null, ret_3y: null, ret_5y: null }],
  etfs: [{ symbol: "GOLDBEES", name: "Nippon India ETF Gold BeES", tracks: "Gold", value: 1e9 }], goldBonds: [{ symbol: "SGBAUG28V" }],
  ipos: [{ slug: "acme-solar", name: "Acme Solar IPO", board: "mainboard" }], unlisted: ["National Stock Exchange of India Ltd", "HDFC Bank Limited"],
  directors: [{ slug: "natarajan-chandrasekaran", name: "Natarajan Chandrasekaran", boards: 7, company: "Tata Steel Limited" }, { slug: "asha-rao", name: "Asha Rao", boards: 1, company: "TATA STEEL LIMITED" }],
};
const entries = siteEntries(SOURCES);
/** What match_site_names answers, worked out the same way. */
const answer = (question: string): SiteMatch[] => questionTerms(question).flatMap(({ term }) => entries
  .map((e: SiteEntry) => ({ ...e, term, fit: e.code_key === term ? 0 : e.name_key === term ? 1 : e.name_key.startsWith(`${term} `) ? 2 : 9 })).filter((e) => e.fit < 9));
const named = (question: string) => pickMatches(question, answer(question)).map((m) => m.code);

describe("bond issuers", () => {
  const bonds = entries.filter((e) => e.kind === "bond");
  it("are found by name, with or without the word bond", () => {
    expect(bonds.map((e) => [e.code, e.name_key, e.detail, e.path])).toEqual([
      ["national-housing-bank", "national housing bank bonds ncd", "12 company bonds on NSE", "/bonds/company?q=National%20Housing%20Bank"],
      ["hdfc-bank", "hdfc bank bonds ncd", "1 company bond on NSE", "/bonds/company?q=HDFC%20Bank%20Limited"],
    ]);
  });
  it("do not take the place of the company itself in a question", () => expect(named("What is the price of HDFC Bank?")).toEqual(["HDFCBANK"]));
});

describe("reading the tables", () => {
  const TABLES: Record<string, unknown[]> = {
    nse_securities: [{ symbol: "TCS", name: "Tata Consultancy Services Limited" }, { symbol: "NEWCO", name: "New Company Limited" }], stock_lite_metrics: [{ symbol: "TCS", market_cap_cr: 900000 }],
    world_stocks: [{ symbol: "AAPL", market: "us", slug: "apple", name: "Apple", cap_usd: 5e12 }],
    world_instruments: [{ symbol: "AAPL", market: "us", slug: "apple", name: "Apple", kind: "price" }, { symbol: "DEWA.AE", market: "uae", slug: "dewa", name: "DEWA", kind: "price" }, { symbol: "GC=F", market: "commodities", slug: "gold", name: "Gold", kind: "price" },
      { symbol: "^GSPC", market: "us", slug: "s-p-500", name: "S&P 500", kind: "index" }, { symbol: "^NSEI", market: "india", slug: "", name: "Nifty 50", kind: "index" }],
    unlisted_market_quotes: [{ company_name: "Chennai Super Kings Limited" }, { company_name: "Chennai Super Kings Limited" }],
  };
  const table = (name: string) => { const q: Record<string, unknown> = {}; for (const m of ["select", "order", "range", "gte", "limit"]) q[m] = () => q; q.then = (done: (v: unknown) => unknown) => Promise.resolve({ data: TABLES[name] ?? [], error: null }).then(done); return q; };
  it("puts a company in once, and tells a company abroad from an index or a commodity", async () => {
    const all = siteEntries(await readSiteSources({ from: table } as never));
    expect(all.map((e) => `${e.kind} ${e.code} ${e.path}`)).toEqual([
      "stock TCS /stock/TCS", "stock NEWCO /stock/NEWCO", "foreign AAPL /global-markets/us/apple", "foreign DEWA.AE /global-markets/uae/dewa",
      "market GC=F /global-markets/commodities/gold", "market ^GSPC /global-markets/us/s-p-500", "unlisted chennai-super-kings /unlisted-space/chennai-super-kings",
    ]);
    expect(all[0].size).toBe(900000);
  });
});

describe("the index of names", () => {
  it("writes two spellings of a name the same way", () => {
    expect([nameKey("HDFC Bank Limited"), nameKey("M&M"), nameKey("Moody’s Corp."), nameKey("Limited")]).toEqual(["hdfc bank", "m and m", "moodys", "limited"]);
    expect([lookupKey("L&T"), lookupKey("Google"), lookupKey("TCS")]).toEqual(["lt", "alphabet", "tcs"]);
  });
  it("gives everything the page it has", () => {
    const path = (code: string) => entries.find((e) => e.code === code)?.path;
    expect([path("M&M"), path("hdfc-flexi-cap-fund"), path("AAPL"), path("GC=F"), path("acme-solar"), path("SGBAUG28V")])
      .toEqual(["/stock/M%26M", "/mutual-funds/hdfc-flexi-cap-fund", "/global-markets/us/apple", "/global-markets/commodities/gold", "/ipo/acme-solar", "/bonds/gold"]);
  });
  it("names the country of a company abroad", () => {
    expect(entries.find((e) => e.code === "AAPL")?.detail).toBe("US");
  });
  it("sends an index to its own page where it has one", () => {
    const pages = INDEX_NAMES.map(indexPath);
    expect([...INDEX_PAGES].map((slug) => `/indices/${slug}`).sort()).toEqual([...pages].sort());
    expect(entries.filter((e) => e.kind === "index").map((e) => e.path)).toEqual(["/indices/nifty-50", "/indices/nifty-bank", "/indices/nifty-healthcare", "/indices/nifty-oil-gas", "/indices"]);
  });
  it("leaves out wound-up funds, and an unlisted entry for a company that has listed", () => {
    expect(entries.some((e) => e.code === "old-fund")).toBe(false);
    expect(entries.filter((e) => e.kind === "unlisted")).toHaveLength(1);
  });
});

describe("what a question names", () => {
  it("finds companies by name, symbol and nickname, from any page", () => {
    expect(named("How is HDFC Bank doing?")).toEqual(["HDFCBANK"]);
    expect(named("compare icici bank and hdfc bank")).toEqual(["ICICIBANK", "HDFCBANK"]);
    expect(named("TCS vs Reliance")).toEqual(["TCS", "RELIANCE"]);
    expect(named("what is the pe of sbi")).toEqual(["SBIN"]);
    expect(named("M&M share price")).toEqual(["M&M"]);
    expect(named("airtel results")).toEqual(["BHARTIARTL"]);
  });
  it("finds funds, foreign companies, commodities and IPOs", () => {
    expect(named("What is the 5 year return of Parag Parikh Flexi Cap?")).toEqual(["parag-parikh-flexi-cap-fund"]);
    expect(named("HDFC Flexi Cap Fund NAV")).toEqual(["hdfc-flexi-cap-fund"]);
    expect(named("Apple and Google market cap")).toEqual(["AAPL", "GOOGL"]);
    expect(named("gold price today")).toEqual(["GC=F"]);
    expect(named("When does Acme Solar IPO close?")).toEqual(["acme-solar"]);
  });
  it("prefers the category when a question is about funds of one kind", () => {
    expect(named("How have flexi cap funds done?")).toEqual(["Flexi Cap"]);
  });
  it("does not see a company in ordinary words", () => {
    expect(named("What is a good idea for a first investment?")).toEqual([]);
    expect(named("How does a bank make money?")).toEqual([]);
    expect(named("Explain the state of the steel sector")).toEqual([]);
    expect(named("orchid prices")).toEqual([]);
  });
  it("uses the full name even of a tiny company", () => {
    expect(named("Tell me about Orchid Tiny")).toEqual(["SMALLCO"]);
  });
  it("copes with an empty or very long question", () => {
    expect(questionTerms("")).toEqual([]);
    expect(questionTerms("word ".repeat(400)).length).toBeLessThanOrEqual(80);
  });
});
