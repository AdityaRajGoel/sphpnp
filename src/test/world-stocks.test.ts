import { describe, expect, it } from "vitest";
import { STOCK_SOURCES, WORLD_SECTORS, commonName, companyKey, isInSession, isTooFew, listQuotes, listRequest, parseListings, standIns, stockRows, type Known, type Listing } from "../../supabase/functions/_shared/world-stocks";
import type { Facts } from "../../supabase/functions/_shared/world-company";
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
  it("leaves out a year whose low is in another unit than today's price", () => {
    const slipped = { symbol: "AMPA.TA", currency: "ILA", financialCurrency: "ILS", regularMarketPrice: 1825, fiftyTwoWeekHigh: 2024, fiftyTwoWeekLow: 12.83, fiftyTwoWeekChangePercent: 12002, fiftyDayAverage: 1570, twoHundredDayAverage: 1134 };
    const using = { perUsd: new Map([...perUsd, ["ILS", 3.2]]), now: NOW };
    expect(parseListings([quote(slipped)], "israel", "technology", using)[0]).toMatchObject({ price: 18.25, high52: 20.24, low52: null, off_low: null, year: null, vs_ma50: null, vs_ma200: null });
    expect(parseListings([quote({ ...slipped, fiftyTwoWeekLow: 1100, fiftyTwoWeekChangePercent: 20 })], "israel", "technology", using)[0]).toMatchObject({ low52: 11, year: 20, vs_ma200: 60.93 });
  });
  it("gives a share listed six weeks ago no figure for a year or for 200 sessions", () => {
    const averages = { fiftyTwoWeekChangePercent: 61.6, fiftyDayAverage: 100, twoHundredDayAverage: 100 };
    const listed = (days: number) => parse([quote({ ...averages, firstTradeDateMilliseconds: NOW - days * 86_400_000 })])[0];
    expect(listed(41)).toMatchObject({ year: null, vs_ma50: null, vs_ma200: null });
    expect(listed(100).vs_ma50).not.toBeNull();
    expect(listed(100).vs_ma200).toBeNull();
    expect(listed(4000)).toMatchObject({ year: 61.6 });
    expect(parse([quote(averages)])[0].year).toBe(61.6);
  });

  it("keeps a share that really rose seventeen times, and drops a high from before its shares were merged", () => {
    expect(parse([quote({ regularMarketPrice: 30.9, fiftyTwoWeekHigh: 31.4, fiftyTwoWeekLow: 1.604, fiftyTwoWeekChangePercent: 1651.7 })])[0]).toMatchObject({ low52: 1.604, year: 1651.7 });
    expect(parse([quote({ regularMarketPrice: 10.76, fiftyTwoWeekHigh: 34_496_828, fiftyTwoWeekLow: 0, fiftyTwoWeekChangePercent: -73.9, twoHundredDayAverage: 1_079_627 })])[0]).toMatchObject({ high52: null, off_high: null, year: null, vs_ma200: null });
  });
  it("drops earnings per share of more than ten times the price", () => {
    expect(parse([quote({ epsTrailingTwelveMonths: 1_585_455 })])[0].eps).toBeNull();
    expect(parse([quote({ epsTrailingTwelveMonths: -12.5 })])[0].eps).toBe(-12.5);
  });
  it("takes the market value the accounts bear out when the quoted one is many times off", () => {
    const stored = new Map([["AAPL", 3e11]]);
    expect(parse([quote({})], "us", stored)[0].cap_usd).toBe(3e11);
    expect(parse([quote({ marketCap: 6e11 })], "us", stored)[0].cap_usd).toBe(6e11);
  });
  it("leaves out funds that follow an index or hold metal, and Brazil's passing share codes", () => {
    const none = [quote({ longName: "DCVFMVN30 ETF Fund" }), quote({ longName: "Sprott Physical Gold Trust" }), quote({ symbol: "RAIZ55.SA", longName: "Raízen S.A." })];
    expect(parse(none)).toEqual([]);
    expect(parse([quote({ symbol: "KLBN11.SA", longName: "Klabin S.A." }), quote({ symbol: "AURA33.SA", longName: "Aura Minerals Inc." }), quote({ longName: "Northern Trust Corporation" })])).toHaveLength(3);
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
    ["Merck & Co., Inc.", "Merck & Co."], ["Mitsui & Co., Ltd.", "Mitsui & Co."], ["UniCredit S.p.A.", "UniCredit"], ["Visa Inc.", "Visa"], ["Bank Leumi le-Israel B.M.", "Bank Leumi le-Israel"],
    ["Beiersdorf Aktiengesellschaft", "Beiersdorf"], ["Anheuser-Busch InBev SA/NV", "Anheuser-Busch InBev"], ["AAK AB (publ.)", "AAK"], ["Nemak, S. A. B. de C. V.", "Nemak"], ["Fibra Mty, S.A.P.I. de C.V.", "Fibra Mty"],
    ["Fidelity European Trust Ord", "Fidelity European Trust"], ["emeis Société anonyme", "emeis"], ["Embla Medical hf.", "Embla Medical"], ["Sichuan Chuantou Energy Co.Ltd", "Sichuan Chuantou Energy"], ["Fastned B.V.", "Fastned"],
    ["Société Anonyme des Bains de Mer", "Société Anonyme des Bains de Mer"], ["Plains All American Pipeline, L.P.", "Plains All American Pipeline"], ["Altarea SCA", "Altarea"],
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
  it("works out a P/E the quote lacks from the accounts, at today's price", () => {
    const facts = new Map([["AAPL", { pe: 20, cap_usd: 2e12 } as Facts]]);
    const made = (trailingPE?: number) => stockRows(parse([quote({ trailingPE })]), new Map(), facts, new Set())[0].pe;
    expect(made()).toBe(30);
    expect(made(28)).toBe(28);
  });
  it("uses the name and address the site already has, and never one that is taken", () => {
    const made = rows(parse([apple, quote({ symbol: "MOV", longName: "Movers Inc." })]), [["AAPL", { name: "Apple", slug: "apple", market: "us" }]], ["movers"]);
    expect(made.map((r) => r.slug)).toEqual(["apple", "movers-mov"]);
  });
  it("keeps the page of a company that slips just below the cut, not of one that falls far below", () => {
    // Pages came and went from one night to the next around the last place, and links to them broke.
    const { keep } = STOCK_SOURCES.denmark, cap = 9e11;
    const listing = (n: number): Listing => ({ ...parse([quote({})])[0], symbol: `C${n}.CO`, legal_name: `Company ${n} A/S`, market: "denmark", currency: "DKK", reports_in: "DKK", cap_usd: cap - n * 1e6 });
    const all = Array.from({ length: keep * 2 }, (_, n) => listing(n));
    const held = new Map([[`C${keep + 5}.CO`, "just-below"], [`C${keep * 2 - 1}.CO`, "far-below"]]);
    const names = stockRows(all, new Map(), new Map(), new Set(), held).map((r) => r.symbol);
    expect(names).toHaveLength(keep + 1);
    expect(names).toContain(`C${keep + 5}.CO`);
    expect(names).not.toContain(`C${keep * 2 - 1}.CO`);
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
