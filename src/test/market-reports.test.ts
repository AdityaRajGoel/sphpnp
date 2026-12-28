import { describe, expect, it } from "vitest";
import { COUNTRIES, countryHref, economies, mandiLines, positionLine, realRates, reserveWeeks, weekBefore } from "@/lib/market-reports";
import { ASSET_TABS, INSTRUMENTS, MARKETS } from "@/lib/market-pages";
import { assetTabs } from "@/components/world/WorldNav";
import type { Positions } from "@/lib/world-instruments";

describe("futures positions on one line", () => {
  const week = (date: string, long: number, short: number, open = 1000): Positions => [date, open, long, short, 0, 0];
  it("sets the newest week against the one before and the whole record", () => {
    expect(positionLine([week("2026-12-07", 500, 200), week("2026-12-14", 100, 400), week("2026-12-21", 300, 350)])).toEqual({ week: "2026-12-21", net: -50, change: 250, ofOpen: -5, low: -300, high: 300 });
  });
  it("has no change to show for a first week, and nothing at all without weeks or open contracts", () => {
    expect(positionLine([week("2026-12-21", 300, 100)])).toMatchObject({ net: 200, change: null });
    expect(positionLine([])).toBeNull();
    expect(positionLine([week("2026-12-21", 1, 1, 0)])).toBeNull();
  });
});

describe("economies", () => {
  const point = (country_code: string, indicator_code: string, year: number, value: number) => ({ country_code, indicator_code, year, value });
  it("takes each country's newest figure and lists the largest economy first", () => {
    const rows = economies([point("IND", "NY.GDP.MKTP.CD", 2024, 3.9e12), point("IND", "NY.GDP.MKTP.CD", 2025, 4.2e12), point("USA", "NY.GDP.MKTP.CD", 2025, 30e12), point("USA", "FP.CPI.TOTL.ZG", 2024, 2.9)]);
    expect(rows.map((r) => r.label)).toEqual(["US", "India"]);
    expect(rows[1].figures[0]).toEqual({ value: 4.2e12, year: 2025 });
    expect(rows[0].figures.filter(Boolean)).toHaveLength(2);
  });
  it("lists India once and links countries as a source spells them", () => {
    expect(COUNTRIES.filter((c) => c.label === "India")).toHaveLength(1);
    expect(countryHref("United States")).toBe("/global-markets/us");
    expect(countryHref("Saudi Arabia")).toBe("/global-markets/saudi-arabia");
    expect(countryHref("India")).toBe("/economy");
    expect(countryHref("Peru")).toBeNull();
  });
});

describe("real exchange rates", () => {
  const month = (code: string, period: string, value: number) => ({ series: `OECDREER:${code}`, period: `${period}-01`, value });
  it("compares each currency with its own past", () => {
    const [india] = realRates([month("IND", "2021-10", 80), month("IND", "2025-10", 100), month("IND", "2026-10", 90)]);
    expect(india).toMatchObject({ label: "India", value: 90, period: "2026-10-01", average: 0 });
    expect(india.year).toBeCloseTo(-10);
    expect(india.fiveYears).toBeCloseTo(12.5);
  });
  it("leaves out a country that stopped reporting", () => {
    expect(realRates([month("TUR", "2020-03", 72), month("IND", "2026-10", 90)]).map((r) => r.code)).toEqual(["IND"]);
    expect(realRates([])).toEqual([]);
  });
});

describe("India's reserves", () => {
  const weeks = reserveWeeks([["2025-12-19", 690], ["2026-12-11", 700], ["2026-12-18", 705]].flatMap(([period, total]) => [{ series: "RBIFX:TOTAL", period: String(period), value: Number(total) }, { series: "RBIFX:GOLD", period: String(period), value: 100 }]));
  it("puts a week's parts together, oldest week first", () => expect(weeks[0]).toEqual({ period: "2025-12-19", TOTAL: 690, GOLD: 100 }));
  it("finds the week before and the year before, and nothing where there is a gap", () => {
    expect(weekBefore(weeks, 7)?.period).toBe("2026-12-11");
    expect(weekBefore(weeks, 364)?.period).toBe("2025-12-19");
    expect(weekBefore(weeks, 180)).toBeNull();
    expect(weekBefore([], 7)).toBeNull();
  });
});

describe("mandi prices", () => {
  const row = (crop: string, price_date: string, price: number, msp: number | null) => ({ crop, crop_group: "Cereals", price_date, price, arrivals: 10, msp });
  it("sets the newest price beside the day before and the support price", () => {
    const [wheat, onion] = mandiLines([row("Wheat", "2026-12-27", 2550, 2500), row("Onion", "2026-12-27", 1500, null), row("Wheat", "2026-12-26", 2500, 2500)]);
    expect(wheat).toMatchObject({ crop: "Wheat", price: 2550, price_date: "2026-12-27" });
    expect(wheat.change).toBeCloseTo(2);
    expect(wheat.againstMsp).toBeCloseTo(2);
    expect(onion).toMatchObject({ change: null, againstMsp: null });
  });
});

describe("pages beside an asset class", () => {
  it("belong to an asset class, and no instrument's address is one of them", () => {
    for (const [slug, tabs] of Object.entries(ASSET_TABS)) {
      expect(MARKETS.find((m) => m.slug === slug)?.type, slug).toBe("asset");
      const taken = new Set(INSTRUMENTS.filter((i) => i.market.slug === slug).map((i) => i.slug));
      expect(tabs.filter((t) => taken.has(t.slug))).toEqual([]);
    }
  });
  it("follow the overview in the menu", () => {
    expect(assetTabs(MARKETS.find((m) => m.slug === "bonds")!).map((t) => t.href)).toEqual(["/global-markets/bonds", "/global-markets/bonds/world-yields", "/global-markets/bonds/us-debt"]);
  });
});
