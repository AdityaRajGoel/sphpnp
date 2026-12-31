import { describe, expect, it } from "vitest";
import { inRupees, liveRates, marketRow, parseTreasuryCsv, priceReturns, rupeeRate, treasuryCurve, yieldChanges } from "../../supabase/functions/_shared/market-board";
import { chartPoints, type DailyPoint } from "../../supabase/functions/_shared/world-markets";
import { chunks, sparkCharts } from "../../supabase/functions/_shared/yahoo-batch";
import { parseWorldBankCountries } from "../../supabase/functions/_shared/macro";

const DAY = 86_400;
const NOW = Date.parse("2026-12-24T18:00:00Z");
const day = (back: number) => new Date(NOW - back * DAY * 1000).toISOString().slice(0, 10);
/** Daily closes ending today, oldest first. */
const series = (closes: number[]): DailyPoint[] => closes.map((close, i) => ({ date: day(closes.length - 1 - i), close, volume: null }));
const chart = (closes: number[], meta: object = {}) => ({
  chart: { result: [{ meta: { currency: "USD", exchangeTimezoneName: "UTC", ...meta }, timestamp: closes.map((_, i) => NOW / 1000 - (closes.length - 1 - i) * DAY), indicators: { quote: [{ close: closes }] } }] },
});

describe("bar dates", () => {
  const sydney = (seconds: number[], closes: number[]) => chartPoints({ chart: { result: [{ meta: { currency: "AUD", exchangeTimezoneName: "Australia/Sydney" }, timestamp: seconds, indicators: { quote: [{ close: closes }] } }] } });
  it("dates a bar where it traded, and counts a session sent twice once", () => {
    // Sydney's 23 Dec and 24 Dec opens fall at 23:00 UTC the evening before; the last trade repeats the 24th.
    const { points } = sydney([Date.UTC(2026, 11, 22, 23) / 1000, Date.UTC(2026, 11, 23, 23) / 1000, Date.UTC(2026, 11, 24, 3, 18) / 1000], [8968, 9026.9, 9026.9]);
    expect(points.map((p) => p.date)).toEqual(["2026-12-23", "2026-12-24"]);
  });
  it("takes the last price for a session whose close Yahoo has not filled in yet, and only for that session", () => {
    const nifty = (at: number) => chartPoints({ chart: { result: [{ meta: { currency: "INR", exchangeTimezoneName: "Asia/Kolkata", regularMarketPrice: 25274.85, regularMarketTime: at }, timestamp: [1798429500, 1798515900], indicators: { quote: [{ close: [25390.65, null] }] } }] } }).points;
    expect(nifty(1798539077).map((p) => [p.date, p.close])).toEqual([["2026-12-28", 25390.65], ["2026-12-29", 25274.85]]);
    expect(nifty(1798439077).map((p) => p.date)).toEqual(["2026-12-28"]);
  });
  it("falls back to UTC for a zone it does not know", () => {
    expect(chartPoints({ chart: { result: [{ meta: { exchangeTimezoneName: "Mars/Olympus" }, timestamp: [NOW / 1000], indicators: { quote: [{ close: [1] }] } }] } }).points[0].date).toBe("2026-12-24");
  });
});

describe("returns", () => {
  it("measures the day, the week and the year", () => {
    const closes = Array.from({ length: 366 }, () => 100);
    closes[365] = 110; closes[364] = 105; closes[360] = 88;
    const r = priceReturns(series(closes));
    expect(r.day).toBeCloseTo(4.762, 2);
    expect(r.week).toBeCloseTo(25, 5);
    expect(r.year).toBeCloseTo(10, 5);
  });
  it("has no yearly figure for a series that starts within the year", () => {
    expect(priceReturns(series(Array.from({ length: 200 }, () => 100))).year).toBeNull();
  });
  it("gives a yield's change in points", () => {
    expect(yieldChanges(series([5, 5.1])).day).toBeCloseTo(0.1, 10);
  });
  it("adds the currency's move for a rupee holder", () => {
    // The share is flat at £10 while the pound goes from ₹100 to ₹110.
    const rupees = inRupees(series([10, 10]), series([0.8, 0.8]), series([80, 88]));
    expect(rupees.map((p) => p.close)).toEqual([1000, 1100]);
    expect(rupeeRate("GBP", series([0.8, 0.8]), series([80, 88]))?.inr).toBeCloseTo(110, 10);
    expect(rupeeRate("USD", null, series([80, 88]))?.inr).toBeCloseTo(88, 10);
  });
});

describe("a market row", () => {
  it("takes the day's change from the previous close when there is one bar only", () => {
    const row = marketRow({ symbol: "DFMGI.AE", name: "DFM", kind: "index" }, chart([6841.36], { currency: "AED", chartPreviousClose: 6863.1 }), null, NOW)!;
    expect(row.day).toBeCloseTo(-0.3168, 3);
    expect(row).toMatchObject({ history: false, week: null, year: null, high52: null, spark: [] });
  });
  it("drops a symbol that stopped updating, and an empty answer", () => {
    expect(marketRow({ symbol: "X", name: "X" }, chart([1, 2]), null, NOW + 30 * DAY * 1000)).toBeNull();
    expect(marketRow({ symbol: "X", name: "X" }, undefined, null, NOW)).toBeNull();
  });
  it("shows a 52-week range only when most of a year is there", () => {
    expect(marketRow({ symbol: "X", name: "X" }, chart([3, 1, 2]), null, NOW)!.high52).toBeNull();
    expect(marketRow({ symbol: "X", name: "X" }, chart([5, ...Array.from({ length: 249 }, () => 2)]), null, NOW)).toMatchObject({ high52: 5, low52: 2 });
  });
  it("gives rupee returns to prices and indices, not to a gauge or a yield", () => {
    const fx = { unitsPerDollar: null, usdInr: series([80, 88]) };
    expect(marketRow({ symbol: "A", name: "A" }, chart([10, 10]), fx, NOW)!.inr?.day).toBeCloseTo(10, 5);
    expect(marketRow({ symbol: "V", name: "V", kind: "gauge" }, chart([10, 10]), fx, NOW)!.inr).toBeNull();
    expect(marketRow({ symbol: "Y", name: "Y", kind: "yield" }, chart([5, 5.1]), fx, NOW)!.inr).toBeNull();
  });
});

describe("live rates", () => {
  it("keeps the dollar and what answered, and leaves out the rest", () => {
    const rates = liveRates(new Map([["INR=X", { chart: { result: [{ meta: { regularMarketPrice: 92.93, chartPreviousClose: 92.83, regularMarketTime: 1798342205 } }] } }], ["EUR=X", { chart: { result: [{ meta: { regularMarketPrice: 0 } }] } }]]));
    expect(rates).toEqual({ USD: { per_usd: 1, previous: 1, at: null }, INR: { per_usd: 92.93, previous: 92.83, at: "2026-12-27T03:30:05.000Z" } });
  });
});

describe("the batch answer", () => {
  it("splits symbols and reads each one as a chart", () => {
    expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    const charts = sparkCharts({ spark: { result: [{ symbol: "A", response: [{ meta: { currency: "USD" }, timestamp: [NOW / 1000], indicators: { quote: [{ close: [7] }] } }] }, { symbol: "B", response: [] }, null] } });
    expect([...charts.keys()]).toEqual(["A"]);
    expect(chartPoints(charts.get("A")).points[0].close).toBe(7);
    expect(sparkCharts({ spark: { result: null } }).size).toBe(0);
    expect(sparkCharts("<html>").size).toBe(0);
  });
});

describe("the Treasury curve", () => {
  const csv = (rows: string[]) => ['Date,"1 Mo","1.5 Month","2 Yr","10 Yr"', ...rows].join("\n");
  it("sets the latest curve beside a month and a year earlier, shortest first", () => {
    const curve = treasuryCurve([csv(["12/24/2025,3.72,3.73,3.47,4.15"]), csv(["12/24/2026,4.35,4.44,4.85,5.04", "11/24/2026,4.20,,4.70,4.92"])])!;
    expect(curve).toMatchObject({ as_of: "2026-12-24", month_ago: "2026-11-24", year_ago: "2025-12-24" });
    expect(curve.points).toEqual([
      { label: "1 mo", months: 1, latest: 4.35, month_ago: 4.2, year_ago: 3.72 },
      { label: "1.5 mo", months: 1.5, latest: 4.44, month_ago: null, year_ago: 3.73 },
      { label: "2 yr", months: 24, latest: 4.85, month_ago: 4.7, year_ago: 3.47 },
      { label: "10 yr", months: 120, latest: 5.04, month_ago: 4.92, year_ago: 4.15 },
    ]);
  });
  it("is null for an error page or nothing", () => {
    expect(parseTreasuryCsv("<html>busy</html>")).toEqual([]);
    expect(treasuryCurve(["", ""])).toBeNull();
  });
});

describe("World Bank figures for several countries", () => {
  it("keeps each row with its country and drops rows without one", () => {
    const row = (code: string, date: string, value: number | null) => ({ countryiso3code: code, date, value });
    const json = [{ page: 1 }, [row("GBR", "2025", 1.4), row("ARE", "2025", 6.2), row("", "2025", 9), row("GBR", "2024", null)]];
    expect(parseWorldBankCountries(json)).toEqual([{ country: "GBR", year: 2025, value: 1.4 }, { country: "ARE", year: 2025, value: 6.2 }]);
    expect(parseWorldBankCountries([{ message: [{ id: "120" }] }])).toEqual([]);
  });
});

describe("a year sent in two units", () => {
  // Optasia, Johannesburg, 30 Dec 2026: rand until May, cents after.
  const start = Date.UTC(2025, 11, 29) / 1000;
  const days = Array.from({ length: 365 }, (_, i) => start + i * 86_400 + 36_000);
  const raw = (closeOf: (i: number) => number, currency = "ZAc") => ({
    chart: { result: [{ meta: { currency, exchangeTimezoneName: "Africa/Johannesburg" }, timestamp: days, indicators: { quote: [{ close: days.map((_, i) => closeOf(i)) }] } }] },
  });
  const now = days[364] * 1000 + 3_600_000;

  it("gives the year's low and return in the newest close's unit", () => {
    const row = marketRow({ symbol: "OPA.JO", name: "Optasia" }, raw((i) => (i < 130 ? 20 : 1500)), null, now)!;
    expect([row.last, row.low52, row.high52]).toEqual([1500, 1500, 2000]);
    expect(row.year).toBeCloseTo(-25, 5);
  });

  it("leaves a yield alone, which can really be near zero", () => {
    const row = marketRow({ symbol: "Y", name: "Yield", kind: "yield" }, raw((i) => (i < 130 ? 0.02 : 1.5), "USD"), null, now)!;
    expect([row.low52, row.high52]).toEqual([0.02, 1.5]);
  });
});
