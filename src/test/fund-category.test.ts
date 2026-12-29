import { describe, expect, it } from "vitest";
import { categoryFund, otherFunds } from "@/lib/fund-page";

describe("category wording", () => {
  it.each([
    ["Large Cap", "Large Cap fund", "Other Large Cap funds"],
    ["Index funds", "Index fund", "Other Index funds"],
    ["Debt index funds", "Debt index fund", "Other Debt index funds"],
    ["Equity ETFs", "Equity ETF", "Other Equity ETFs"],
    ["Other ETFs", "Other ETF", "Other ETFs like this"],
  ])("%s", (category, one, others) => {
    expect(categoryFund(category)).toBe(one);
    expect(otherFunds(category)).toBe(others);
  });
});
