import { describe, expect, it } from "vitest";
import { formatEps } from "@/lib/unlisted-format";

describe("formatEps", () => {
  it("always shows two decimals", () => {
    expect(formatEps(3)).toBe("₹3.00");
    expect(formatEps(3.91)).toBe("₹3.91");
    expect(formatEps(1234.5)).toBe("₹1,234.50");
  });
  it("puts the sign before the rupee", () => {
    expect(formatEps(-46.3)).toBe("-₹46.30");
    expect(formatEps(0)).toBe("₹0.00");
  });
});
