import { describe, it, expect } from "vitest";
import { HOLIDAYS, HOLIDAY_YEAR, expiryCalendar, holidaysInYear, isTradingDay, previousTradingDay, sessionsLeftInYear, tradingDaysBetween, type Holiday } from "@/lib/market-holidays";
import { classifyRegime, rateOfChange, ratioSeries, simpleAverage } from "@/lib/macro-regime";

describe("trading days", () => {
  it("skips weekends and exchange holidays, per exchange", () => {
    expect(isTradingDay("2026-09-12")).toBe(false); // Saturday
    expect(isTradingDay("2026-09-14", "NSE")).toBe(false); // Ganesh Chaturthi
    expect(isTradingDay("2026-09-14", "MCX")).toBe(true);
    expect(previousTradingDay("2026-09-14")).toBe("2026-09-11");
    expect(tradingDaysBetween("2026-09-11", "2026-09-18")).toBe(4);
  });

  it("counts sessions left in today's year, not HOLIDAY_YEAR (December regression)", () => {
    // Sun 13 Dec 2026: weekdays to 31 Dec 2026 minus Christmas (Fri 25 Dec) = 13,
    // not the ~264 that counting to 31 Dec 2027 (HOLIDAY_YEAR) would give.
    expect(sessionsLeftInYear("2026-12-13")).toBe(13);
    expect(sessionsLeftInYear("2026-12-31")).toBe(0);
    // From Jan 2027 it rolls over to the 2027 year-end.
    expect(sessionsLeftInYear("2027-01-01")).toBe(250);
  });

  it("scopes the holidays stat to today's IST year, not HOLIDAY_YEAR's multi-year list", () => {
    // 13 Dec 2026: only the 2026 holidays are in scope, so "1 of 15"
    // (Christmas left), not "11 of 25" that mixes in all of 2027.
    const stat = (today: string) => {
      const yearHolidays = holidaysInYear(today);
      const pastCount = yearHolidays.filter((h) => h.date < today).length;
      return `${yearHolidays.length - pastCount} of ${yearHolidays.length}`;
    };
    expect(stat("2026-12-13")).toBe("1 of 15");
    expect(stat("2026-12-31")).toBe("0 of 15");
    // From Jan 2027 the in-scope list rolls over to 2027's holidays.
    expect(holidaysInYear("2027-01-01").map((h) => h.date)).toEqual([
      "2027-01-26", "2027-03-10", "2027-03-22", "2027-03-26", "2027-04-14",
      "2027-04-15", "2027-04-19", "2027-05-17", "2027-06-16", "2027-10-29",
    ]);
  });
});

describe("2027 holidays", () => {
  it("lists the 2027 weekday holidays and names 2027 the holiday year", () => {
    expect(HOLIDAY_YEAR).toBe(2027);
    const y2027 = HOLIDAYS.filter((h) => h.date.startsWith("2027-"));
    expect(y2027.map((h) => h.date)).toEqual([
      "2027-01-26", "2027-03-10", "2027-03-22", "2027-03-26", "2027-04-14",
      "2027-04-15", "2027-04-19", "2027-05-17", "2027-06-16", "2027-10-29",
    ]);
    expect(isTradingDay("2027-01-26", "NSE")).toBe(false); // Republic Day, Tuesday
    expect(previousTradingDay("2027-01-26")).toBe("2027-01-25");
    expect(isTradingDay("2027-03-22", "NSE")).toBe(false); // Holi, Monday
    expect(isTradingDay("2027-03-26", "MCX")).toBe(false); // Good Friday
    expect(isTradingDay("2027-10-29", "NSE")).toBe(false); // Diwali Laxmi Pujan, Friday
  });

  it("shifts a 2027 BSE expiry past two straight holidays to the previous trading day", () => {
    // Ram Navami Thu 15 Apr 2027 and Ambedkar Jayanti Wed 14 Apr are both BSE holidays.
    const shifted = expiryCalendar("2027-04-01", 30).find((e) => e.exchange === "BSE" && e.scheduled === "2027-04-15")!;
    expect(shifted.date).toBe("2027-04-13");
    expect(shifted.shifted).toBe(true);
  });
});

describe("expiryCalendar", () => {
  const sept = expiryCalendar("2026-09-01", 30);

  it("puts NSE on Tuesdays and BSE on Thursdays, the last of the month as monthly", () => {
    const nse = sept.filter((e) => e.exchange === "NSE");
    expect(nse.map((e) => e.date)).toEqual(["2026-09-01", "2026-09-08", "2026-09-15", "2026-09-22", "2026-09-29"]);
    expect(nse.find((e) => e.date === "2026-09-29")!.kind).toBe("monthly");
    expect(sept.filter((e) => e.exchange === "BSE" && e.kind === "monthly").map((e) => e.date)).toEqual(["2026-09-24"]);
  });

  it("moves an expiry on a holiday to the previous trading day", () => {
    const holidays: Holiday[] = [{ date: "2026-09-15", name: "Test", exchanges: ["NSE"] }];
    const shifted = expiryCalendar("2026-09-10", 10, holidays).find((e) => e.scheduled === "2026-09-15")!;
    expect(shifted.date).toBe("2026-09-14");
    expect(shifted.shifted).toBe(true);
  });

  it("names the contracts each expiry settles", () => {
    expect(sept.find((e) => e.exchange === "NSE" && e.kind === "weekly")!.contracts).toBe("Nifty 50");
  });
});

describe("macro regime helpers", () => {
  it("computes rate of change and averages, refusing short history", () => {
    expect(rateOfChange([100, 110], 1)).toBeCloseTo(10, 10);
    expect(rateOfChange([100], 1)).toBeNull();
    expect(simpleAverage([1, 2, 3, 4], 2)).toBe(3.5);
    expect(ratioSeries([{ date: "a", close: 10 }, { date: "b", close: 12 }], [{ date: "b", close: 4 }])).toEqual([3]);
  });

  const up = Array.from({ length: 60 }, (_, i) => 100 + i);
  const flat = Array.from({ length: 60 }, () => 100);

  it("reads calm, trending, rupee-strong inputs as risk-on", () => {
    const r = classifyRegime({ indiaVix: [12], nifty: up, niftyVsFmcg: up, usdInr: Array.from({ length: 30 }, (_, i) => 85 - i * 0.05), brent: flat, sp500: up, breadthAbove200: 70 });
    expect(r.verdict).toBe("Risk-on");
    expect(r.signals.find((s) => s.id === "oil")!.lean).toBe("neutral");
  });

  it("will not call a regime from fewer than four known inputs", () => {
    expect(classifyRegime({ indiaVix: [25], nifty: [], niftyVsFmcg: [], usdInr: [], brent: [], sp500: [] }).verdict).toBe("Unknown");
  });
});
