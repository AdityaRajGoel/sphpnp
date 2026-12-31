import { describe, expect, it } from "vitest";
import { lendingUrl, parseShareLending } from "../../supabase/functions/_shared/nse-share-lending";
import { marginRatesUrl, parseMarginRates } from "../../supabase/functions/_shared/nse-margin-rates";

const line = (symbol: string, series: string, back: string, [high, low, shares, value, deals]: number[], day = "29-DEC-2026") =>
  `${symbol} LIMITED           ,${symbol}    ,${series},${back},N,0000007.50,0000008.00,${high},${low},0000008.00,    ,          ${shares},          ${value},0000010.00,0000003.00,${day},      ${deals}`;

describe("parseShareLending", () => {
  it("reads a day and adds up the series that go back on the same date", () => {
    const text = [line("AAA", "J1", "05-JAN-2027", [8, 6, 100, 700, 2]), line("AAA", "X1", "05-JAN-2027", [9, 7, 50, 400.5, 1]), line("AAA", "X2", "02-FEB-2027", [5, 5, 10, 50, 1])].join("\r\n");
    expect(parseShareLending(text, "2026-12-29")).toEqual([
      { symbol: "AAA", as_of: "2026-12-29", returns_on: "2027-01-05", shares: 150, value: 1100.5, high: 9, low: 6, deals: 3 },
      { symbol: "AAA", as_of: "2026-12-29", returns_on: "2027-02-02", shares: 10, value: 50, high: 5, low: 5, deals: 1 },
    ]);
  });
  it("leaves out a line whose average fee is outside its own range, and refuses a file of such lines", () => {
    const good = Array.from({ length: 20 }, (_, i) => line(`S${i}`, "X1", "05-JAN-2027", [8, 6, 100, 700, 2]));
    const odd = line("ODD", "X1", "05-JAN-2027", [8, 6, 100, 70_000, 2]);
    expect(parseShareLending([...good, odd].join("\n"), "2026-12-29").map((r) => r.symbol)).not.toContain("ODD");
    expect(() => parseShareLending([good[0], odd].join("\n"), "2026-12-29")).toThrow(/1 of 2 lines/);
  });
  it("refuses another day's file and an empty one", () => {
    expect(() => parseShareLending(line("AAA", "X1", "05-JAN-2027", [8, 6, 100, 700, 2]), "2026-12-30")).toThrow(/2026-12-29/);
    expect(() => parseShareLending("", "2026-12-30")).toThrow(/0 of 0/);
  });
  it("asks for the file by its day", () => {
    expect(lendingUrl("2026-12-29")).toMatch(/SLBM_BC_29122026\.DAT$/);
    expect(marginRatesUrl("2026-12-29")).toMatch(/C_VAR1_29122026_6\.DAT$/);
  });
});

describe("parseMarginRates", () => {
  const file = (rows: string[], count = rows.length) => [`10,29122026,0.00,06,${String(count).padStart(7, "0")}`, ...rows].join("\n");
  it("keeps one row a stock, from its main series, and no bonds", () => {
    const text = file(["20,0ABCL30,N0,INE1,0.00,0.00,10.00,0.00,0.00,10.00", "20,AAA,BE,INE2,20.00,0.00,20.00,5.00,0.00,25.00", "20,AAA,EQ,INE2,9.33,0.00,9.33,3.50,2.00,14.83"]);
    expect(parseMarginRates(text, "2026-12-29")).toEqual([{ symbol: "AAA", as_of: "2026-12-29", series: "EQ", var_pct: 9.33, extreme_pct: 3.5, extra_pct: 2, total_pct: 14.83 }]);
  });
  it("refuses a file cut short, another day's, and a page that is not the file", () => {
    const row = "20,AAA,EQ,INE2,9.33,0.00,9.33,3.50,0.00,12.83";
    expect(() => parseMarginRates(file([row], 2), "2026-12-29")).toThrow(/1 lines of 2/);
    expect(() => parseMarginRates(file([row]), "2026-12-30")).toThrow(/2026-12-29/);
    expect(() => parseMarginRates("<!DOCTYPE html>", "2026-12-29")).toThrow(/dated/);
  });
});
