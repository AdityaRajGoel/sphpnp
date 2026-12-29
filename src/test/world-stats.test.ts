import { describe, expect, it } from "vitest";
import { calendarYears, deepestFall, fillMonths, growthOfLakh, hasMissingMonth, linkBetween, longStats, monthCloses, monthsInRupees, type SeriesInput } from "../../supabase/functions/_shared/world-stats";
import { EVERY_DAY_SESSIONS } from "../../supabase/functions/_shared/market-board";
import type { DailyPoint } from "../../supabase/functions/_shared/world-markets";

const DAY = 86_400_000;
const END = Date.UTC(2026, 11, 24);
const point = (date: string, close: number): DailyPoint => ({ date, close, volume: null });
const daily = (closes: number[]) => closes.map((close, i) => point(new Date(END - (closes.length - 1 - i) * DAY).toISOString().slice(0, 10), close));
/** Month bars ending December 2026, dated the first as Yahoo dates them. */
const monthly = (closes: number[]) => closes.map((close, i) => {
  const n = 2026 * 12 + 11 - (closes.length - 1 - i);
  return point(`${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}-01`, close);
});
const months = (closes: number[]) => new Map(monthly(closes).map((p) => [p.date.slice(0, 7), p.close]));
const input = (over: Partial<SeriesInput>): SeriesInput => ({ kind: "price", currency: "USD", daily: daily([100, 100]), monthly: [], rupees: null, home: null, nifty: null, ...over });

describe("month closes", () => {
  it("dates a month by its name and takes the current one from the latest day", () => {
    const closes = monthCloses([point("2026-11-01", 90), point("2026-12-01", 95)], [point("2026-12-24", 99)]);
    expect([...closes]).toEqual([["2026-11", 90], ["2026-12", 99]]);
  });
  it("takes a month's close from its last day when the monthly bar is nowhere near it", () => {
    const closes = monthCloses([point("2026-10-01", 380), point("2026-11-01", 37.2), point("2026-12-01", 389)], [point("2026-11-28", 377), point("2026-12-24", 390)]);
    expect([...closes.values()]).toEqual([380, 377, 390]);
  });
  it("puts a price sent in hundredths into the unit of the rest, and every price from before a change of units", () => {
    expect([...monthCloses([point("2026-09-01", 100), point("2026-10-01", 1.02), point("2026-11-01", 104)], [point("2026-12-24", 105)]).values()]).toEqual([100, 102, 104, 105]);
    expect([...monthCloses([point("2026-09-01", 1), point("2026-10-01", 1.1), point("2026-11-01", 104)], [point("2026-12-24", 105)]).values()].map((c) => Number(c.toFixed(2)))).toEqual([100, 110, 104, 105]);
  });
});

describe("long returns", () => {
  it("compounds three, five and ten years to a yearly rate", () => {
    // A close that grows 1% a month for ten years: 12.68% a year whatever the period.
    const closes = Array.from({ length: 121 }, (_, i) => 100 * 1.01 ** i);
    const stats = longStats(input({ monthly: monthly(closes), daily: [point("2026-12-30", 0), point("2026-12-31", closes[120]), point("2026-12-31", closes[120])] }))!;
    expect(stats.returns.y3).toBeCloseTo(12.68, 1);
    expect(stats.returns.y5).toBeCloseTo(12.68, 1);
    expect(stats.returns.y10).toBeCloseTo(12.68, 1);
  });
  it("gives no ten-year figure to a share listed six years ago", () => {
    const stats = longStats(input({ monthly: monthly(Array.from({ length: 72 }, () => 100)) }))!;
    expect(stats.returns.y5).toBeCloseTo(0, 6);
    expect(stats.returns.y10).toBeNull();
  });
  it("gives a yield's change in points over every period", () => {
    const stats = longStats(input({ kind: "yield", currency: null, monthly: monthly([1.5, ...Array.from({ length: 119 }, () => 3), 4.5]), daily: daily([4.4, 4.5]) }))!;
    expect(stats.returns.y10).toBe(3);
    expect(stats.returns.y3).toBe(1.5);
    expect(stats.risk.worst_decade).toBeNull();
    expect(stats.growth).toBeNull();
  });
  it("counts a coin's week as seven days", () => {
    const closes = Array.from({ length: 40 }, (_, i) => (i === 9 ? 50 : 100));
    expect(longStats(input({ daily: daily(closes), sessions: EVERY_DAY_SESSIONS }))!.returns.m1).toBe(100);
  });
  it("is null without two closes to compare", () => {
    expect(longStats(input({ daily: daily([100]) }))).toBeNull();
    expect(longStats(input({ daily: [] }))).toBeNull();
  });
});

describe("rupees", () => {
  it("adds the currency's move, year by year", () => {
    // Flat at £10 while the pound goes from ₹100 to ₹110.
    const rupees = monthsInRupees(months([10, 10]), months([0.8, 0.8]), months([80, 88]));
    expect([...rupees.values()].map(Math.round)).toEqual([125 * 8, 125 * 8.8]);
  });
  it("shows ₹1 lakh over the longest unbroken run", () => {
    const growth = growthOfLakh(months(Array.from({ length: 41 }, (_, i) => 100 + i)))!;
    expect(growth.from).toBe("2023-08");
    expect(growth.inr[0]).toBe(100_000);
    expect(growth.inr.at(-1)).toBe(140_000);
    const broken = new Map([["2010-01", 5], ...months(Array.from({ length: 41 }, () => 100))]);
    expect(growthOfLakh(broken)!.from).toBe("2023-08");
    expect(growthOfLakh(months([1, 2, 3]))).toBeNull();
  });
  it("follows a rate against the rupee by its own closes", () => {
    const monthly = Array.from({ length: 40 }, (_, i) => ({ date: new Date(Date.UTC(2023, i, 1)).toISOString().slice(0, 10), close: 80 + i, volume: null }));
    const daily = [{ date: "2026-04-28", close: 118, volume: null }, { date: "2026-04-29", close: 119, volume: null }];
    const input = { kind: "rate" as const, currency: "INR", daily, monthly, rupees: null, home: null, nifty: null };
    expect(longStats({ ...input, quotedInRupees: true })?.growth).toMatchObject({ from: "2023-01", inr: expect.arrayContaining([100_000]) });
    expect(longStats(input)?.growth).toBeNull();
  });
  it("has no rupee view for a gauge", () => {
    const stats = longStats(input({ kind: "gauge", rupees: { daily: daily([1, 2]), unitsPerDollar: null, usdInr: months([80, 81]) } }))!;
    expect(stats.inr).toBeNull();
    expect(stats.growth).toBeNull();
  });
});

describe("calendar years", () => {
  it("runs December to December, with the current year to the latest close", () => {
    const closes = new Map([["2023-12", 100], ["2024-12", 120], ["2025-12", 90], ["2026-06", 99]]);
    expect([...calendarYears(closes, "price")].map(([y, v]) => [y, Math.round(v)])).toEqual([[2024, 20], [2025, -25], [2026, 10]]);
  });
  it("leaves out a year whose starting close is missing", () => {
    expect(calendarYears(new Map([["2024-06", 100], ["2024-12", 120]]), "price").size).toBe(0);
  });
});

describe("risk", () => {
  it("finds the deepest fall from a high, with its dates", () => {
    expect(deepestFall([["a", 100], ["b", 120], ["c", 60], ["d", 130], ["e", 120]])).toEqual({ pct: -50, peak: "b", low: "c" });
    expect(deepestFall([["a", 1], ["b", 2]])).toBeNull();
  });
  it("measures beta and correlation from months both series have", () => {
    const market = Array.from({ length: 61 }, (_, i) => 100 * (i % 2 ? 1.02 : 1) * 1.001 ** i);
    // Twice every one of the market's monthly moves.
    const doubled = market.reduce<number[]>((acc, m, i) => [...acc, i === 0 ? 100 : acc[i - 1] * (1 + 2 * (m / market[i - 1] - 1))], []);
    const link = linkBetween(months(doubled), months(market), "^X")!;
    expect(link.beta).toBeCloseTo(2, 2);
    expect(link.correlation).toBeCloseTo(1, 2);
    expect(link.months).toBe(60);
    expect(linkBetween(months([1, 2, 3]), months([1, 2, 3]), "^X")).toBeNull();
    expect(linkBetween(months(Array.from({ length: 61 }, () => 5)), months(market), "^X")).toBeNull();
  });
  it("names the best and worst day and withholds risk from a short history", () => {
    const closes = Array.from({ length: 200 }, (_, i) => (i === 150 ? 90 : 100));
    const { risk } = longStats(input({ daily: daily(closes) }))!;
    expect(risk.worst_day![1]).toBe(-10);
    expect(risk.best_day![1]).toBe(11.11);
    expect(risk.worst_year).toBe(-10);
    expect(risk.volatility).toBeGreaterThan(0);
    expect(longStats(input({ daily: daily(closes.slice(0, 60)) }))!.risk.volatility).toBeNull();
  });
});

describe("months Yahoo leaves out of a futures contract's history", () => {
  const monthly = [point("2024-10-01", 10), point("2024-11-01", 11), point("2025-01-01", 13)];
  const daily = [point("2024-09-27", 8), point("2024-09-30", 9), point("2024-11-29", 99), point("2024-12-30", 11.5), point("2024-12-31", 12), point("2025-01-31", 98)];
  it("notices a hole between two months, not a history that simply starts late", () => {
    expect(hasMissingMonth(monthly)).toBe(true);
    expect(hasMissingMonth(monthly.slice(0, 2))).toBe(false);
    expect(hasMissingMonth([])).toBe(false);
  });
  it("takes each missing month from its last daily close and keeps every month it had", () => {
    expect(fillMonths(monthly, daily).map((p) => [p.date, p.close])).toEqual([["2024-09-01", 9], ["2024-10-01", 10], ["2024-11-01", 11], ["2024-12-01", 12], ["2025-01-01", 13]]);
  });
  it("gives back the years that needed those closes", () => {
    const years = (m: typeof monthly) => [...calendarYears(monthCloses(m, []), "price").keys()];
    const gappy = [point("2023-12-01", 10), point("2024-11-01", 11), point("2025-12-01", 20)];
    expect(years(gappy)).not.toContain(2025);
    expect(years(fillMonths(gappy, daily))).toEqual(expect.arrayContaining([2024, 2025]));
  });
});
