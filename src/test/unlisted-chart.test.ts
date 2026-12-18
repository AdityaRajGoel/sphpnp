import { describe, expect, it } from "vitest";
import { priceRange, rangeSummary } from "@/lib/unlisted-chart";
import { formatCrore, formatSharePrice } from "@/lib/unlisted-format";
import { dealLink } from "@/components/unlisted/unlisted-contact";

const series: [string, number][] = [
  ["2021-08-12", 98], ["2024-01-05", 180], ["2025-12-17", 200], ["2026-03-01", 312], ["2026-06-01", 202], ["2026-12-18", 244],
];

describe("priceRange", () => {
  it("keeps the points within the range, counted back from the latest date", () => {
    expect(priceRange(series, "1y").map(([d]) => d)).toEqual(["2026-03-01", "2026-06-01", "2026-12-18"]);
    expect(priceRange(series, "3y").map(([d]) => d)).toEqual(["2024-01-05", "2025-12-17", "2026-03-01", "2026-06-01", "2026-12-18"]);
    expect(priceRange(series, "all")).toHaveLength(6);
  });

  it("drops points that are not a date and a positive price", () => {
    expect(priceRange([["bad", 5], ["2026-01-01", 0], ["2026-02-01", 10]] as [string, number][], "all")).toEqual([["2026-02-01", 10]]);
  });

  it("returns nothing for an empty series", () => {
    expect(priceRange([], "1y")).toEqual([]);
  });
});

describe("rangeSummary", () => {
  it("gives first, last, change and the range's high and low with their dates", () => {
    expect(rangeSummary(priceRange(series, "1y"))).toEqual({
      first: { date: "2026-03-01", price: 312 }, last: { date: "2026-12-18", price: 244 },
      changePct: ((244 - 312) / 312) * 100,
      high: { date: "2026-03-01", price: 312 }, low: { date: "2026-06-01", price: 202 },
    });
  });

  it("is null with fewer than two points", () => {
    expect(rangeSummary([["2026-01-01", 10]])).toBeNull();
  });
});

describe("formatSharePrice", () => {
  it("shows paise to two places and whole rupees without them", () => {
    expect(formatSharePrice(50.4)).toBe("₹50.40");
    expect(formatSharePrice(900)).toBe("₹900");
    expect(formatSharePrice(315000)).toBe("₹3,15,000");
    expect(formatSharePrice(1601.255)).toBe("₹1,601.26");
  });
});

describe("priceRange on a short history", () => {
  it("gives the same points for 1Y and 3Y when the history is under a year", () => {
    const short: [string, number][] = [["2026-06-01", 10], ["2026-12-18", 12]];
    expect(priceRange(short, "3y")).toEqual(priceRange(short, "1y"));
  });

  it("counts a year back from 29 February without failing", () => {
    expect(priceRange([["2023-03-01", 5], ["2024-02-29", 6]], "1y").map(([d]) => d)).toEqual(["2023-03-01", "2024-02-29"]);
  });
});

describe("dealLink", () => {
  it("writes a buy or sell message to the desk", () => {
    const buy = decodeURIComponent(dealLink("Tata Capital", "buy"));
    const sell = decodeURIComponent(dealLink("Tata Capital", "sell"));
    expect(buy).toMatch(/^https:\/\/wa\.me\/\d+\?text=Hello, I would like to buy Tata Capital unlisted shares\. Please share the live price and availability\.$/);
    expect(sell).toContain("sell my Tata Capital unlisted shares");
  });
});

describe("negative amounts put the sign before the rupee", () => {
  it("formats losses as -₹5,243 cr and a loss per share as -₹46.30", () => {
    expect(formatCrore(-5243.4)).toBe("-₹5,243 cr");
    expect(formatCrore(-1.5)).toBe("-₹1.5 cr");
    expect(formatCrore(22624)).toBe("₹22,624 cr");
    expect(formatCrore(null)).toBe("–");
    expect(formatSharePrice(-46.3)).toBe("-₹46.30");
    expect(formatSharePrice(-0.001)).toBe("₹0");
  });
});
