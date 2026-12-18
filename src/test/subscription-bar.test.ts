import { describe, expect, it } from "vitest";
import { subscriptionBarPct, SUBSCRIPTION_BAR_MAX } from "@/lib/subscription-bar";

describe("subscriptionBarPct", () => {
  it("is empty with no figure and full at the cap", () => {
    expect(subscriptionBarPct(null)).toBe(0);
    expect(subscriptionBarPct(0)).toBe(0);
    expect(subscriptionBarPct(SUBSCRIPTION_BAR_MAX)).toBe(100);
    expect(subscriptionBarPct(SUBSCRIPTION_BAR_MAX * 3)).toBe(100);
  });

  it("uses a log scale, so 2x and 200x both read", () => {
    const two = subscriptionBarPct(2);
    const twenty = subscriptionBarPct(20);
    expect(two).toBeGreaterThan(15);
    expect(twenty).toBeGreaterThan(two + 25);
    expect(subscriptionBarPct(1)).toBeLessThan(two);
  });
});
