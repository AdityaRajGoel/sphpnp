import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseCdBhavcopy, parseFoVolatility, shortYearDate } from "../../supabase/functions/_shared/nse-derivatives";

/* NSE currency-derivatives bhavcopy and FOVOLT of 2026-12-11, trimmed (src/test/fixtures/nse-market). */
const text = (name: string) => readFileSync(`src/test/fixtures/nse-market/${name}`, "utf-8");

describe("parseCdBhavcopy", () => {
  const { futures, options } = parseCdBhavcopy(text("cd_bhavcopy_sample.csv"));

  it("keeps only futures somebody traded or holds, with the figures NSE printed", () => {
    const dec = futures.find((f) => f.symbol === "USDINR" && f.expiry === "2026-12-29");
    expect(dec).toMatchObject({ trade_date: "2026-12-11", close: 92.6125, prev_close: 92.965, oi: 941758, oi_change: -18327, volume: 443679, trades: 3501 });
    expect(dec?.turnover_lakh).toBeCloseTo(411148.32);
    expect(futures.every((f) => f.oi > 0 || f.volume > 0)).toBe(true);
    expect(futures.some((f) => f.symbol === "JPYINR")).toBe(false);
  });

  it("sums options per pair and works out the put-call ratio", () => {
    expect(options).toHaveLength(1);
    const usd = options[0];
    expect(usd.symbol).toBe("USDINR");
    expect(usd.call_oi).toBeGreaterThan(0);
    expect(usd.pcr).toBeCloseTo(usd.put_oi / usd.call_oi, 3);
  });

  it("ignores interest-rate rows and answers nothing for an unrecognised file", () => {
    expect([...futures, ...options].some((r) => r.symbol === "ONMIBOR")).toBe(false);
    expect(parseCdBhavcopy("<html>not found</html>")).toEqual({ futures: [], options: [] });
  });
});

describe("parseFoVolatility", () => {
  const rows = parseFoVolatility(text("fovolt_sample.csv"));

  it("reads daily and annualised volatility by position and dates the row", () => {
    const nifty = rows.find((r) => r.symbol === "NIFTY");
    expect(nifty).toEqual({ trade_date: "2026-12-11", symbol: "NIFTY", close: 25921.8, daily_vol: 0.00879714, annual_vol: 0.16806918 });
    expect(rows.find((r) => r.symbol === "TCS")?.annual_vol).toBeCloseTo(0.3496, 3);
  });

  it("skips lines that are not data", () => {
    expect(parseFoVolatility("Date, Symbol\n\nnot,a,row")).toEqual([]);
  });

  it("reads two- and four-digit years", () => {
    expect(shortYearDate("11-Dec-26")).toBe("2026-12-11");
    expect(shortYearDate("1-Jan-2027")).toBe("2027-01-01");
    expect(shortYearDate("soon")).toBeNull();
  });
});

import { mainContractSeries, latestDay, changePct, percentRank, volPct, type CdFutureRow } from "../lib/derivs-data";

describe("derivs-data helpers", () => {
  const f = (trade_date: string, expiry: string, oi: number, close: number): CdFutureRow => ({ trade_date, symbol: "USDINR", expiry, close, prev_close: null, settle: null, underlying: null, oi, oi_change: 0, volume: 0, turnover_lakh: 0, trades: 0 });
  const rows = [f("2026-12-10", "2026-12-29", 900, 92.9), f("2026-12-10", "2027-01-27", 100, 93.1), f("2026-12-11", "2026-12-29", 800, 92.6), f("2026-12-11", "2027-01-27", 400, 93.0)];

  it("follows the contract with the most open interest each day", () => {
    expect(mainContractSeries(rows, "USDINR")).toEqual([
      { x: "2026-12-10", close: 92.9, oi: 900, totalOi: 1000 },
      { x: "2026-12-11", close: 92.6, oi: 800, totalOi: 1200 },
    ]);
  });
  it("finds the newest day and handles gaps", () => {
    expect(latestDay(rows).rows).toHaveLength(2);
    expect(latestDay([]).date).toBeNull();
    expect(changePct(110, 100)).toBeCloseTo(10);
    expect(changePct(1, 0)).toBeNull();
    expect(percentRank(2, [1, 2, 3, 4])).toBe(50);
    expect(volPct(0.16806918)).toBe("16.8%");
  });
});
