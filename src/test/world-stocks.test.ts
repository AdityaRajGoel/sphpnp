import { describe, expect, it } from "vitest";
import { STOCK_SOURCES, WORLD_SECTORS, commonName, companyKey, isInSession, isTooFew, listQuotes, listRequest, parseListings, standIns, stockRows, type Known, type Listing } from "../../supabase/functions/_shared/world-stocks";
import { MARKETS } from "@/lib/market-pages";

const NOW = Date.parse("2026-12-28T00:00:00Z");
const FRIDAY = Date.parse("2026-12-24T21:00:00Z") / 1000;
const perUsd = new Map([["INR", 90], ["GBP", 0.75], ["TWD", 32], ["EUR", 0.9], ["THB", 32]]);
const quote = (over: object) => ({
  symbol: "AAPL", longName: "Apple Inc.", currency: "USD", financialCurrency: "USD", regularMarketPrice: 200, marketCap: 3e12, regularMarketTime: FRIDAY,
  regularMarketChangePercent: 1.234, averageDailyVolume3Month: 5e7, regularMarketVolume: 1e8, fiftyTwoWeekHigh: 250, fiftyTwoWeekLow: 100, trailingPE: 30, priceToBook: 40,
  dividendYield: 0.31, ...over,
});
const parse = (quotes: unknown[], market = "us", caps?: Map<string, number>): Listing[] => parseListings(quotes, market, "technology", { perUsd, caps, now: NOW });
const rows = (listings: Listing[], known: [string, Known][] = [], reserved: string[] = []) => stockRows(listings, new Map(known), new Map(), new Set(reserved));

describe("ranked lists", () => {
  it("asks for one market's own exchanges and one sector, largest first", () => {
    expect(listRequest("uk", "Energy")).toMatchObject({ size: 100, sortField: "intradaymarketcap", sortType: "DESC" });
    expect(JSON.stringify(listRequest("uk", "Energy"))).toContain('"exchange","LSE"');
  });
  it("covers only markets the site has a page for, in the currency that page uses", () => {
    for (const [slug, source] of Object.entries(STOCK_SOURCES)) expect(MARKETS.find((m) => m.slug === slug)?.currency, slug).toBe(source.currency);
  });
  it("tells a refusal from an empty sector", () => {
    expect(listQuotes({ finance: { result: null, error: "Unauthorized" } })).toBeNull();
    expect(listQuotes({ finance: { result: [{ quotes: [] }] } })).toEqual([]);
  });
});

describe("one listing", () => {
  it("reads price, size in dollars and rupees, and distance from the year's range", () => {
    expect(parse([quote({})])[0]).toMatchObject({ price: 200, day: 1.23, cap_usd: 3e12, cap_inr: 2.7e14, price_inr: 18_000, off_high: -20, off_low: 100, volume_ratio: 2, turnover_usd: 1e10, as_of: "2026-12-24" });
  });
  it("turns pence into pounds for the price and the range alike", () => {
    const [shell] = parse([quote({ symbol: "SHEL.L", longName: "Shell plc", currency: "GBp", regularMarketPrice: 3000, fiftyTwoWeekHigh: 4000, fiftyTwoWeekLow: 2000, marketCap: 1.5e11 })], "uk");
    expect(shell).toMatchObject({ currency: "GBP", price: 30, high52: 40, low52: 20, cap_usd: 2e11, off_high: -25 });
  });
  it("leaves out price to book when the accounts are in another currency", () => {
    expect(parse([quote({ symbol: "TSM", financialCurrency: "TWD", priceToBook: 66.9 })])[0].pb).toBeNull();
    expect(parse([quote({})])[0].pb).toBe(40);
  });
  it("drops figures no company could have", () => {
    expect(parse([quote({ trailingPE: 90_000, dividendYield: 700, regularMarketChangePercent: 5000 })])[0]).toMatchObject({ pe: null, dividend_yield: null, day: null });
  });
  it("skips dead quotes, London's lines for foreign shares and barely traded copies", () => {
    expect(parse([quote({ regularMarketTime: FRIDAY - 60 * 86_400 }), quote({ symbol: "0R2V.L" }), quote({ symbol: "1ANT.DE", currency: "EUR", averageDailyVolume3Month: 200 })])).toEqual([]);
  });
  it("falls back to the market value from the accounts, and needs one", () => {
    expect(parse([quote({ marketCap: undefined })])).toEqual([]);
    expect(parse([quote({ marketCap: undefined })], "us", new Map([["AAPL", 5e12]]))[0].cap_usd).toBe(5e12);
  });
  it("gives a results date only while it is still to come, and says when it is a guess", () => {
    const soon = NOW / 1000 + 10 * 86_400;
    expect(parse([quote({ earningsTimestampStart: soon, isEarningsDateEstimate: true })])[0]).toMatchObject({ next_results: "2027-01-07", results_estimated: true });
    expect(parse([quote({ earningsTimestampStart: FRIDAY - 90 * 86_400 })])[0]).toMatchObject({ next_results: null, results_estimated: null });
  });
});

describe("dates and sessions", () => {
  it("dates a quote and a results day where the company is based", () => {
    const [tokyo] = parse([quote({ gmtOffSetMilliseconds: 9 * 3_600_000, regularMarketTime: Date.parse("2026-12-24T16:00:00Z") / 1000, earningsTimestampStart: Date.parse("2027-01-28T22:00:00Z") / 1000, isEarningsDateEstimate: false })]);
    expect(tokyo).toMatchObject({ as_of: "2026-12-25", next_results: "2027-01-29", results_estimated: false });
  });
  it("calls a date expected unless the company is said to have given it", () => {
    expect(parse([quote({ earningsTimestampStart: NOW / 1000 + 86_400 })])[0].results_estimated).toBe(true);
  });
  it("knows a market that is trading from one that has closed", () => {
    const states = (...all: string[]) => all.map((marketState) => ({ marketState }));
    expect(isInSession(states("REGULAR", "REGULAR", "CLOSED"))).toBe(true);
    expect(isInSession(states("CLOSED", "PREPRE", "REGULAR"))).toBe(false);
    expect(isInSession([])).toBe(false);
  });
});

describe("an answer that cannot be right", () => {
  it("is one that lost half the companies we hold", () => {
    expect(isTooFew(0, 120)).toBe(true);
    expect(isTooFew(59, 120)).toBe(true);
    expect(isTooFew(60, 120)).toBe(false);
    // A market new to us, or a sector of two or three companies, says nothing.
    expect(isTooFew(0, 0)).toBe(false);
    expect(isTooFew(1, 4)).toBe(false);
  });
  it("leaves the rows we hold to stand in, so a copy abroad does not become the company's home", () => {
    const apple = quote({});
    const copy = quote({ symbol: "AAPL80.BK", currency: "THB", marketCap: 9.6e13 });
    const held = rows([...parse([apple]), ...parse([copy], "thailand")]);
    expect(held.map((r) => [r.symbol, r.home])).toEqual([["AAPL", true]]);
    expect(rows(parse([copy], "thailand"))[0]).toMatchObject({ symbol: "AAPL80.BK", home: true });
    expect(rows([...standIns(held), ...parse([copy], "thailand")]).filter((r) => r.market !== "us")).toEqual([]);
  });
});

describe("names", () => {
  it.each([
    ["Apple Inc.", "Apple"], ["Toyota Motor Corporation", "Toyota Motor"], ["SAP SE", "SAP"], ["AB Volvo (publ)", "AB Volvo"], ["PT Bank Central Asia Tbk", "Bank Central Asia"],
    ["Airports of Thailand Public Company Limited", "Airports of Thailand"], ["Eli Lilly and Company", "Eli Lilly and Company"], ["The Coca-Cola Company", "The Coca-Cola Company"],
    ["Merck & Co., Inc.", "Merck & Co."], ["UniCredit S.p.A.", "UniCredit"], ["Visa Inc.", "Visa"], ["Bank Leumi le-Israel B.M.", "Bank Leumi le-Israel"],
  ])("%s is %s", (legal, common) => expect(commonName(legal)).toBe(common));
  it("matches a company across its listings", () => {
    expect(companyKey("Anthropic, PBC")).toBe(companyKey("Anthropic PBC"));
    expect(companyKey("Delta Electronics, Inc.")).not.toBe(companyKey("Delta Electronics (Thailand) Public Company Limited"));
  });
});

describe("one row a company", () => {
  const apple = quote({});
  it("keeps the busiest share class and drops copies abroad", () => {
    const made = rows([...parse([apple, quote({ symbol: "AAPL-PA", averageDailyVolume3Month: 1e5 })]), ...parse([quote({ symbol: "AAPL80.BK", currency: "THB", financialCurrency: "THB", averageDailyVolume3Month: 1e6 })], "thailand")]);
    expect(made.map((r) => [r.symbol, r.home, r.rank])).toEqual([["AAPL", true, 1]]);
  });
  it("lists a company in both markets it really trades in, at home where it reports", () => {
    const tsmc = { longName: "Taiwan Semiconductor Manufacturing Company Limited", financialCurrency: "TWD", marketCap: 5e13 };
    const made = rows([...parse([quote({ ...tsmc, symbol: "TSM", marketCap: 1.7e12, averageDailyVolume3Month: 1.4e7 })]), ...parse([quote({ ...tsmc, symbol: "2330.TW", currency: "TWD", regularMarketPrice: 2000, averageDailyVolume3Month: 3e7 })], "taiwan")]);
    expect(Object.fromEntries(made.map((r) => [r.symbol, r.home]))).toEqual({ TSM: false, "2330.TW": true });
  });
  it("uses the name and address the site already has, and never one that is taken", () => {
    const made = rows(parse([apple, quote({ symbol: "MOV", longName: "Movers Inc." })]), [["AAPL", { name: "Apple", slug: "apple", market: "us" }]], ["movers"]);
    expect(made.map((r) => r.slug)).toEqual(["apple", "movers-mov"]);
  });
  it("keeps the address a company already has, whatever its size does", () => {
    const [big, small] = [quote({ symbol: "ABC", longName: "ABC Inc." }), quote({ symbol: "ABCD", longName: "A.B.C Inc.", marketCap: 1e12 })];
    const first = rows(parse([big, small]));
    const held = new Map(first.map((r) => [r.symbol, r.slug]));
    const swapped = stockRows(parse([{ ...big, marketCap: 5e11 }, small]), new Map(), new Map(), new Set(), held);
    expect(new Map(swapped.map((r) => [r.symbol, r.slug]))).toEqual(held);
    expect(new Set(held.values()).size).toBe(2);
  });
  it("has eleven sectors with their own addresses", () => expect(new Set(WORLD_SECTORS.map((s) => s.slug)).size).toBe(11));
});
