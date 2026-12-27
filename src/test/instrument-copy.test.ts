import { describe, expect, it } from "vitest";
import { currencyPairOf, headingOf, instrumentDescription, instrumentFaq, instrumentTitle, kindOf, spokenName, tickerOf } from "@/lib/instrument-copy";
import { INSTRUMENTS, instrumentOf } from "@/lib/market-pages";
import type { StoredInstrument, StoredStats } from "@/lib/world-instruments";
import { WORLD_NOTES } from "@/lib/world-notes";

const of = (symbol: string) => instrumentOf(symbol)!;
const NONE = { m1: null, m3: null, m6: null, y1: null, y3: null, y5: null, y10: null };
const stats = (over: Partial<StoredStats>): StoredStats => ({
  as_of: "2026-12-24", last: 100, currency: "USD", returns: { ...NONE, y5: 10 }, inr: { ...NONE, y5: 13.2 }, years: [], growth: null,
  risk: { volatility: null, worst_year: null, best_day: null, worst_day: null, worst_decade: null, home: null, nifty: null }, row: null, last_inr: 9505, ...over,
} as StoredStats);
const stored = (symbol: string, over: Partial<StoredInstrument> = {}): StoredInstrument => ({ symbol, stats: stats({}), company: null, facts: null, extra: null, profile: null, ...over });
const paying = (date: string): StoredInstrument["company"] => ({ currency: "USD", annual: [], quarterly: [], net_12m: null, valuation: null, dividends: [[date, 0.26]], dividend_currency: "USD", splits: [] });
const answers = (symbol: string, record = stored(symbol)) => instrumentFaq(of(symbol), record, 12);
const text = (symbol: string, record?: StoredInstrument) => answers(symbol, record).map((f) => `${f.q} ${f.a}`).join("\n");

describe("notes about each instrument", () => {
  it("cover the catalog exactly", () => {
    const symbols = INSTRUMENTS.map((i) => i.item.symbol);
    expect(symbols.filter((s) => !WORLD_NOTES[s])).toEqual([]);
    expect(Object.keys(WORLD_NOTES).filter((s) => !symbols.includes(s))).toEqual([]);
  });
  it("end in a full stop and make no recommendation", () => {
    for (const note of Object.values(WORLD_NOTES)) {
      expect(note).toMatch(/\.$/);
      expect(note).not.toMatch(/\b(best|leading|undervalued|attractive|should (buy|sell|invest)|strong)\b/i);
    }
  });
});

describe("titles and descriptions", () => {
  it("fit a search result and differ from page to page", () => {
    const titles = INSTRUMENTS.map(instrumentTitle);
    const descriptions = INSTRUMENTS.map((i) => instrumentDescription(i, WORLD_NOTES[i.item.symbol]));
    expect(titles.filter((t) => t.length > 60)).toEqual([]);
    expect(descriptions.filter((d) => d.length > 170)).toEqual([]);
    expect(new Set(titles).size).toBe(titles.length);
    expect(new Set(descriptions).size).toBe(descriptions.length);
  });
  it("name a thing the way a reader would search for it", () => {
    expect([headingOf(of("XLE")), headingOf(of("^TNX")), headingOf(of("EURINR=X")), headingOf(of("AAPL"))]).toEqual(["US energy shares (XLE)", "US 10-year note yield", "Euro to rupee", "Apple"]);
    expect([tickerOf(of("AAPL")), tickerOf(of("^GSPC"))]).toEqual(["AAPL", null]);
    expect([spokenName(of("^GSPC")), spokenName(of("NG=F")), spokenName(of("BZ=F"))]).toEqual(["the S&P 500", "natural gas", "Brent crude"]);
  });
  it("know what each instrument is", () => {
    expect(["AAPL", "^GSPC", "^VIX", "ES=F", "XLE", "BTC-USD", "USDT-USD", "GC=F", "EURINR=X", "^TNX"].map((s) => kindOf(of(s)))).toEqual(["company", "index", "gauge", "future", "fund", "coin", "stablecoin", "commodity", "currency", "bond"]);
  });
});

describe("currency pairs", () => {
  it("read both of the source's spellings", () => {
    expect([currencyPairOf("EURINR=X"), currencyPairOf("JPY=X"), currencyPairOf("DX-Y.NYB"), currencyPairOf("GC=F")]).toEqual([{ from: "EUR", to: "INR" }, { from: "USD", to: "JPY" }, null, null]);
  });
});

describe("common questions", () => {
  it("give a company's close in both currencies", () => {
    expect(text("AAPL")).toContain("Apple closed at $100.00 on 24 Dec 2026, about ₹9,505.00 at that day's exchange rate.");
    expect(text("AAPL")).toContain("+10.0% a year in its own currency and +13.2% a year in rupees, before dividends. The Nifty 50 returned +12.0% a year, before dividends.");
  });
  it("speak of futures and sector shares in the plural, and of no dividends on a coin or metal", () => {
    expect(text("ES=F")).toContain("What level are the S&P 500 futures at today? The S&P 500 futures were at");
    expect(text("XLE")).toContain("in their own currency");
    expect(text("BTC-USD")).toContain("+13.2% a year in rupees. The Nifty 50");
    expect(text("GC=F")).toContain("What is the gold price today? Gold was at");
  });
  it("say when a company has stopped paying dividends", () => {
    expect(text("AAPL", stored("AAPL", { company: paying("2026-11-07") }))).toContain("Yes. The latest was $0.26 a share, on 7 Nov 2026.");
    expect(text("AAPL", stored("AAPL", { company: paying("2019-02-01") }))).toContain("Not lately. The last we have on record was $0.26 a share, on 1 Feb 2019.");
  });
  it("still answer the general ones before any figures are stored", () => {
    expect(instrumentFaq(of("BTC-USD"), null, null).map((f) => f.q)).toEqual(["How is crypto taxed in India?", "Can I buy crypto through Rajat Finance?"]);
    expect(instrumentFaq(of("AAPL"), undefined, null).map((f) => f.q)).toEqual(["Can I buy Apple shares from India?"]);
  });
});
