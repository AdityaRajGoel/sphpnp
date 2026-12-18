import { describe, expect, it } from "vitest";
import { usableOneYear, usablePremium } from "@/lib/etf-display";
import { fixed2, symbolsDidNotAnswer } from "@/lib/format-market";
import { formatStatementCell } from "@/lib/stock-statement-rows";

describe("etf display guards", () => {
  it("treats an exact 0 one-year return as unknown", () => expect(usableOneYear(0)).toBeNull());
  it("drops an impossible one-year loss", () => expect(usableOneYear(-92.69)).toBeNull());
  it("keeps a real return", () => { expect(usableOneYear(-27.1)).toBe(-27.1); expect(usableOneYear(12.5)).toBe(12.5); });
  it("hides a premium with no NAV", () => expect(usablePremium(1.2, null)).toBeNull());
  it("hides a stale-NAV premium", () => expect(usablePremium(54.08, 80)).toBeNull());
  it("keeps a normal premium", () => expect(usablePremium(-0.4, 80)).toBe(-0.4));
});

describe("market formatting", () => {
  it("fixed2 always shows two decimals", () => { expect(fixed2(31)).toBe("31.00"); expect(fixed2(23.6)).toBe("23.60"); expect(fixed2(24420.18)).toBe("24,420.18"); expect(fixed2(null)).toBe("—"); });
  it("pluralises the unanswered symbols", () => { expect(symbolsDidNotAnswer(1)).toBe("1 symbol did not answer."); expect(symbolsDidNotAnswer(2)).toBe("2 symbols did not answer."); });
  it("statement percentage rows use one decimal", () => { expect(formatStatementCell("YoY Sales growth %", 10)).toBe("10.0%"); expect(formatStatementCell("OPM %", 10.4)).toBe("10.4%"); expect(formatStatementCell("Sales", 1000)).toBe("1,000"); });
});
