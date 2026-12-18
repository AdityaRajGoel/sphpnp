import { describe, expect, it } from "vitest";
import { showChange } from "@/components/StockTicker";

describe("a change that rounds to zero has no sign", () => {
  it("ticker: -0.00% and +0.00% read as 0.00%, real moves keep their sign", () => {
    expect(showChange("-0.00%")).toBe("0.00%");
    expect(showChange("+0.00%")).toBe("0.00%");
    expect(showChange("-0.12%")).toBe("-0.12%");
  });
});
