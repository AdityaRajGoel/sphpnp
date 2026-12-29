import { describe, expect, it } from "vitest";
import { returnOnCapital, returnOnEquity } from "@/lib/unlisted-margins";

describe("returns of a company that owes more than it owns", () => {
  it("has no return on a negative net worth, and none on capital until the loans outweigh it", () => {
    const loss = { net_worth: -12, borrowings: 40, roe: 458.9, roce: -31 };
    expect(returnOnEquity(loss)).toBeNull();
    expect(returnOnCapital(loss)).toBe(-31);
    expect(returnOnCapital({ ...loss, borrowings: 10 })).toBeNull();
  });
  it("leaves an ordinary year alone", () => {
    const year = { net_worth: 100, borrowings: null, roe: 12, roce: 15 };
    expect(returnOnEquity(year)).toBe(12);
    expect(returnOnCapital(year)).toBe(15);
    expect(returnOnEquity({ ...year, net_worth: null })).toBe(12);
  });
});
