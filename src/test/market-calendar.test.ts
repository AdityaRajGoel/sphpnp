import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { HOLIDAYS, HOLIDAYS_THROUGH, expiryCalendar, holidayYear, isTradingDay, previousTradingDay, tradingDaysBetween, type Holiday } from "@/lib/market-holidays";
import { classifyRegime, rateOfChange, ratioSeries, simpleAverage } from "@/lib/macro-regime";

describe("trading days", () => {
  it("skips weekends and exchange holidays, per exchange", () => {
    expect(isTradingDay("2026-09-12")).toBe(false); // Saturday
    expect(isTradingDay("2026-09-14", "NSE")).toBe(false); // Ganesh Chaturthi
    expect(isTradingDay("2026-09-14", "MCX")).toBe(true);
    expect(previousTradingDay("2026-09-14")).toBe("2026-09-11");
    expect(tradingDaysBetween("2026-09-11", "2026-09-18")).toBe(4);
  });
});

describe("the 2027 list", () => {
  it("shuts NSE on its ten notified days, and MCX only where both sessions are shut", () => {
    const y2027 = HOLIDAYS.filter((h) => h.date.startsWith("2027"));
    expect(y2027.filter((h) => h.exchanges.includes("NSE")).map((h) => h.date)).toEqual([
      "2027-01-26", "2027-03-10", "2027-03-22", "2027-03-26", "2027-04-14",
      "2027-04-15", "2027-04-19", "2027-05-17", "2027-06-16", "2027-10-29",
    ]);
    expect(y2027.filter((h) => h.exchanges.includes("MCX")).map((h) => h.date)).toEqual(["2027-01-26", "2027-03-26", "2027-10-29"]);
    expect(isTradingDay("2027-01-01")).toBe(true); // New Year's Day trades
  });

  it("is in date order, on weekdays only", () => {
    expect(HOLIDAYS.map((h) => h.date)).toEqual(HOLIDAYS.map((h) => h.date).sort());
    for (const h of HOLIDAYS) expect([0, 6], h.date).not.toContain(new Date(`${h.date}T00:00:00Z`).getUTCDay());
  });

  it("moves the January monthly expiry, which falls on Republic Day, to the 25th", () => {
    const monthly = expiryCalendar("2027-01-01", 30).find((e) => e.exchange === "NSE" && e.kind === "monthly")!;
    expect(monthly).toMatchObject({ scheduled: "2027-01-26", date: "2027-01-25", shifted: true });
  });

  it("shows next year's list once this year's last holiday is past", () => {
    expect(holidayYear("2026-12-25")).toBe(2026);
    expect(holidayYear("2026-12-26")).toBe(2027);
    expect(holidayYear("2027-11-01")).toBe(2027);
  });

  it("is watched by the freshness report up to the same last day", () => {
    expect(readFileSync("infra/vps/jobs/freshness.sh", "utf-8")).toContain(`select date '${HOLIDAYS_THROUGH}'|-8`);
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
