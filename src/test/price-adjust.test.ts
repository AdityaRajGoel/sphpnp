import { describe, expect, it } from "vitest";
import { adjustedPrevClose, onTodaysShares, sharesPerOldShare } from "../../supabase/functions/_shared/price-adjust";
import { parseCorporateActions } from "../../supabase/functions/_shared/nse";

const on = (description: string, ex_date = "2026-12-24") => ({ ex_date, description });
const SPLIT = "Face Value Split (Sub-Division) - From Rs 10/- Per Share To Rs 2/- Per Share";

describe("sharesPerOldShare", () => {
  it.each([
    ["Bonus 2:1", 3],
    ["Bonus 1:1", 2],
    [SPLIT, 5],
    ["Face Value Split (Sub-Division) - From Rs 5 /- Per Share To Re 1/- Per Share", 5],
    ["Consolidation Of Equity Shares From Re 1 Per Share To Rs 10 Per Share", 0.1],
    ["Interim Dividend - Rs 5 Per Share", 1],
    ["Rights 2:7 @ Premium Rs 3496/-", 1],
  ])("%s", (description, shares) => expect(sharesPerOldShare([on(description)])).toBeCloseTo(shares, 6));

  it("combines a split and a bonus on one day, and counts a repeated row once", () => {
    expect(sharesPerOldShare([on(SPLIT), on(SPLIT), on("Bonus 3:1")])).toBe(20);
  });
});

describe("adjustedPrevClose", () => {
  it("puts the close before a bonus on the new share basis", () => {
    expect(adjustedPrevClose(1165.4, 388.6, [on("Bonus 2:1")])).toBe(388.47);
  });
  it("changes nothing on an ordinary day or when the close is already adjusted", () => {
    expect(adjustedPrevClose(1165.4, 1126.6, [])).toBe(1165.4);
    expect(adjustedPrevClose(388.47, 388.6, [on("Bonus 2:1")])).toBe(388.47);
  });
  it("is blank when the opening price fits neither close", () => {
    expect(adjustedPrevClose(54735, 2815, [on(SPLIT)])).toBeNull();
  });
});

describe("onTodaysShares", () => {
  const bar = (trade_date: string, open: number, close: number, prev_close: number) => ({ trade_date, open, high: open + 6, low: close - 6, close, prev_close, volume: 900 });
  const bars = [bar("2026-12-22", 1092, 1128.7, 1134), bar("2026-12-23", 1126.6, 1165.4, 1128.7), bar("2026-12-24", 388.6, 385.4, 1165.4)];

  it("scales the days before a bonus and the day's own previous close", () => {
    const [first, before, day] = onTodaysShares(bars, [on("Bonus 2:1")]);
    expect(first.close).toBeCloseTo(376.23, 2);
    expect(before.volume).toBe(2700);
    expect(day).toMatchObject({ open: 388.6, close: 385.4, prev_close: 388.47, volume: 900 });
  });
  it("leaves the bars alone when the price shows no such jump, or the action is outside them", () => {
    expect(onTodaysShares(bars, [on("Bonus 2:1", "2026-12-23")])).toEqual(bars);
    expect(onTodaysShares(bars, [on("Bonus 2:1", "2026-12-20"), on("Bonus 2:1", "2027-01-08")])).toEqual(bars);
    expect(onTodaysShares(bars, [])).toEqual(bars);
  });
});

describe("parseCorporateActions", () => {
  it("reads NSE's whole-market list, taking each row's own symbol", () => {
    const rows = [
      { symbol: "SBCL", series: "EQ", exDate: "24-Dec-2026", recDate: "24-Dec-2026", subject: "Bonus 2:1" },
      { symbol: "", exDate: "24-Dec-2026", subject: "Bonus 1:1" },
      { symbol: "TCS", exDate: "-", subject: "Dividend - Rs 10 Per Share" },
    ];
    expect(parseCorporateActions(rows)).toEqual([expect.objectContaining({ symbol: "SBCL", exDate: "2026-12-24", actionType: "bonus", description: "Bonus 2:1" })]);
  });
});
