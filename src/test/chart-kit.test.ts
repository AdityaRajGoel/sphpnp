import { describe, expect, it } from "vitest";
import { yAxisWidth } from "@/components/markets/chart-kit";

const inr = (v: number) => v.toLocaleString("en-IN");

describe("yAxisWidth", () => {
  it("keeps the usual 44px for short labels", () => {
    expect(yAxisWidth([1.2, 6.5, 12], (v) => `${v}%`)).toBe(44);
  });
  it("widens for a negative five-digit label, so its minus sign is not clipped", () => {
    // Rounded out to -20,000: "-20,000" is seven characters.
    expect(yAxisWidth([-16_234, 12_000], inr)).toBe(7 * 7 + 4);
  });
  it("leaves room for a tick a whole step past the data", () => {
    // 6.3 beside -3.4 is drawn up to 12: "+12.0%" is a digit longer than any value in the data.
    const signed = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(1)}%`;
    expect(yAxisWidth([-3.4, 6.3], signed)).toBe(6 * 7 + 4);
  });
  it("ignores missing values and falls back when there are none", () => {
    expect(yAxisWidth([null, undefined, Number.NaN], inr)).toBe(44);
    expect(yAxisWidth([null, 5, undefined], inr)).toBe(44);
  });
});
