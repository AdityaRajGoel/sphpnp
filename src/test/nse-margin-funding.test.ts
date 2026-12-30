import { describe, it, expect } from "vitest";
import { marginUrl, parseMarginFunding } from "../../supabase/functions/_shared/nse-margin-funding";

const csv = (rows: string[], closing = "30.50") => [
  "SEBI REPORT AS ON Reporting date 28-DEC-2026,,,", ",,,", "Sr.No.,Particulars,Rs. In Lakhs ,",
  "1,Scripwise Total Outstanding on the beginning of the day,28.00,", "2,Fresh Exposure taken during the day,5.00,",
  "3,Exposure liquidated during the day,2.50,", `4,Net scripwise outstanding at the end of the day,${closing},`, ",,,",
  "Symbol,Name,Qty Fin by all the members(No.of Shares),Amt Fin by all the members(Rs. In Lakhs)",
  ...rows, ",,,", " * Figures are rounded to the nearest decimal. ,,,",
].join("\r\n");
const rows = ["AAA,AAA LTD,100,10.25", "BBB,BBB, THE COMPANY,200,20.25"];

describe("parseMarginFunding", () => {
  it("reads the day, the four market totals and each stock's row", () => {
    expect(parseMarginFunding(csv(rows), "2026-12-28")).toEqual({
      totals: { as_of: "2026-12-28", opening: 28, fresh: 5, liquidated: 2.5, closing: 30.5, stocks: 2 },
      rows: [{ symbol: "AAA", as_of: "2026-12-28", shares: 100, amount: 10.25 }, { symbol: "BBB", as_of: "2026-12-28", shares: 200, amount: 20.25 }],
    });
  });

  it("refuses a file that is short of rows, of totals, or is for another day", () => {
    expect(() => parseMarginFunding(csv(rows.slice(0, 1)), "2026-12-28")).toThrow(/add up/);
    expect(() => parseMarginFunding("SEBI REPORT AS ON Reporting date 28-DEC-2026,,,", "2026-12-28")).toThrow(/market totals/);
    expect(() => parseMarginFunding(csv(rows), "2026-12-29")).toThrow(/2026-12-28/);
  });

  it("takes the revised figures from a file NSE has revised", () => {
    const revised = [
      ",,,,,,Data Revised for reporting date 08-NOV-2026 to include late member submissions,,,", "SEBI REPORT AS ON 08-NOV-2026,,,,,,,,,",
      ",,As on Reporting Date 08-NOV-2026,,,,,,As on Current Date 11-NOV-2026 for reporting date 08-NOV-2026,",
      ...[["1", "28.00", "28.50"], ["2", "5.00", "5.10"], ["3", "2.50", "2.60"], ["4", "10.25", "31.00"]].map(([n, was, is]) => `,${n},Line ${n},${was},,,,${n},Line ${n},${is}`),
      ",,,,,,,,,", "Symbol,Name,Qty Fin,Amt Fin,,,Symbol,Name,Qty Fin,Amt Fin",
      "AAA,AAA LTD,100,10.25,,,AAA,AAA LTD,105,10.75", ",,,,,,BBB,BBB, THE COMPANY,200,20.25", "GONE,GONE LTD,1,0.01,,,,,,", ",,,,,,,,,",
    ].join("\r\n");
    expect(parseMarginFunding(revised, "2026-11-08")).toEqual({
      totals: { as_of: "2026-11-08", opening: 28.5, fresh: 5.1, liquidated: 2.6, closing: 31, stocks: 2 },
      rows: [{ symbol: "AAA", as_of: "2026-11-08", shares: 105, amount: 10.75 }, { symbol: "BBB", as_of: "2026-11-08", shares: 200, amount: 20.25 }],
    });
  });

  it("builds the archive's address from the day", () => {
    expect(marginUrl("2026-12-28")).toBe("https://nsearchives.nseindia.in/content/equities/mrg_trading_281226.zip");
  });
});
