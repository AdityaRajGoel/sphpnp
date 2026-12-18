import { describe, it, expect } from "vitest";
import { marketCapFormatter } from "@/lib/format-market";

describe("marketCapFormatter", () => {
  it("uses one unit, lakh crore, when every row is large", () => {
    const f = marketCapFormatter([1_686_000, 94_691, 250_000]);
    expect(f(1_686_000)).toBe("₹16.86 L Cr");
    expect(f(94_691)).toBe("₹0.95 L Cr");
  });
  it("uses plain crore for every row when any row is small", () => {
    const f = marketCapFormatter([1_686_000, 1_200]);
    expect(f(1_686_000)).toBe("₹16,86,000 Cr");
    expect(f(1_200)).toBe("₹1,200 Cr");
  });
  it("shows a dash for a missing value", () => {
    expect(marketCapFormatter([5000])(null)).toBe("—");
  });
});

import { fpiFlowSentence } from "@/lib/format-market";
describe("fpiFlowSentence", () => {
  it("writes the unit once for a lakh-crore total", () => {
    const s = fpiFlowSentence(172_000);
    expect(s).toBe("Over these sessions foreign investors were net buyers of ₹1.72L Cr of equity.");
    expect(s).not.toMatch(/Cr crore|crore crore/i);
  });
  it("writes the unit once for a plain crore total, and names sellers", () => {
    expect(fpiFlowSentence(-4_500)).toBe("Over these sessions foreign investors were net sellers of ₹4,500 Cr of equity.");
  });
});

import { dayChip } from "@/lib/format-market";
describe("dayChip", () => {
  it("shows no sign and a neutral tone for a change that rounds to zero", () => {
    expect(dayChip(-0.04)).toEqual({ text: "0.0", tone: "flat" });
    expect(dayChip(0.03)).toEqual({ text: "0.0", tone: "flat" });
    expect(dayChip(0)).toEqual({ text: "0.0", tone: "flat" });
  });
  it("signs real moves", () => {
    expect(dayChip(0.6)).toEqual({ text: "+0.6", tone: "up" });
    expect(dayChip(-1.24)).toEqual({ text: "-1.2", tone: "down" });
  });
});

describe("fixG decimals", () => {
  it("crore2 always shows two decimals", async () => {
    const { crore2 } = await import("@/lib/format-market");
    expect(crore2(0.5)).toBe("₹0.50 Cr");
    expect(crore2(1234.5)).toBe("₹1,234.50 Cr");
    expect(crore2(null)).toBe("—");
  });
  it("lakhCrore keeps one decimal even for round values", async () => {
    const { lakhCrore } = await import("@/lib/monthly-datasets");
    expect(lakhCrore(200_000)).toBe("₹2.0 lakh crore");
    expect(lakhCrore(480_000)).toBe("₹4.8 lakh crore");
  });
});
