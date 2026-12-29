import { describe, expect, it } from "vitest";
import { largestInLine, linesFor } from "@/lib/commodity-companies";

describe("linesFor", () => {
  it("names BSE's lines only where the match is plain", () => {
    expect(linesFor("BZ=F")).toEqual(["Oil Exploration & Production", "Refineries & Marketing"]);
    expect(linesFor("SB=F")).toEqual(["Sugar"]);
    for (const none of ["ZW=F", "SI=F", "KC=F", "AAPL"]) expect(linesFor(none)).toEqual([]);
  });
});

describe("largestInLine", () => {
  const c = (symbol: string, cap: number | null, pe: number | null = 10) => ({ symbol, name: symbol, line: "Sugar", cap, pe });
  it("puts the largest first and leaves out companies without a market value", () => {
    expect(largestInLine([c("A", 1), c("B", 5), c("C", null), c("D", 0)]).map((r) => r.symbol)).toEqual(["B", "A"]);
  });
  it("shows at most eight", () => {
    expect(largestInLine(Array.from({ length: 12 }, (_, i) => c(`S${i}`, i + 1)))).toHaveLength(8);
  });
  it("shows no P/E for a loss", () => {
    expect(largestInLine([c("A", 1, -4)])[0].pe).toBeNull();
  });
});
