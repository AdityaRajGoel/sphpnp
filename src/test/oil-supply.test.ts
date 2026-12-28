import { describe, expect, it } from "vitest";
import { parseOilSupply } from "../../supabase/functions/_shared/oil-supply";

const months = (from: string, count: number, value: (i: number) => number): [string, number][] =>
  Array.from({ length: count }, (_, i) => {
    const n = Number(from.slice(0, 4)) * 12 + Number(from.slice(4)) - 1 + i;
    return [`${Math.floor(n / 12)}${String((n % 12) + 1).padStart(2, "0")}`, value(i)] as [string, number];
  }).reverse();
const series = (id: string, last: string | null, data: [string, number][]) =>
  JSON.stringify({ series_id: `STEO.${id}.M`, name: "x", units: "million barrels per day", lastHistoricalPeriod: last, last_updated: "2026-12-08T17:41:44-05:00", data });

// Two years of figures and a forecast: January 2025 to December 2027.
const file = [
  series("PAPR_US", "202611", months("202501", 36, (i) => 20 + i * 0.1)),
  series("PAPR_SA", "202608", months("202501", 36, () => 10)),
  series("PAPR_VE", null, months("202501", 36, () => 1)),
  series("PAPR_OECD", "202608", months("202501", 36, () => 30)),
  series("PAPR_WORLD", "202608", months("202501", 36, () => 100)),
  series("PATC_WORLD", "202512", months("202401", 48, (i) => (i < 12 ? 100 : 102))),
  series("PATC_IN", "202512", months("202401", 48, (i) => (i < 12 ? 5 : 5.5))),
  series("PATC_US", "202611", months("202401", 48, () => 20)),
  series("PADI_IR", "202611", months("202501", 36, () => 1.2)),
  series("PADI_LY", "202611", months("202501", 36, () => 0)),
  series("PADI_OPEC", "202611", months("202501", 36, () => 1.2)),
  series("COPS_OPEC", "202608", months("202501", 36, (i) => (i < 12 ? 4 : 0.5))),
  series("PASC_US", "202611", months("202501", 36, () => 420)),
  JSON.stringify({ series_id: "STEO.PAPR_US.A", data: [["2026", 1]] }),
  "{broken",
].join("\n");

describe("the US energy agency's oil file", () => {
  const oil = parseOilSupply(file)!;
  it("compares every producer in the last month all of them are known for, never a forecast", () => {
    expect(oil.month).toBe("2026-08");
    expect(oil.producers).toEqual([{ code: "US", name: "United States", now: 21.9, yearAgo: 20.7 }, { code: "SA", name: "Saudi Arabia", now: 10, yearAgo: 10 }]);
    expect(oil.world).toEqual({ now: 100, yearAgo: 100 });
    expect(oil.trend.at(-1)).toMatchObject({ month: "2026-08", world: 100 });
  });
  it("leaves out a country whose figures are all forecast, and groups of countries", () => {
    expect(oil.producers.map((p) => p.code)).not.toContain("VE");
    expect(oil.producers.map((p) => p.code)).not.toContain("OECD");
  });
  it("averages what countries used over the last whole year known", () => {
    expect(oil.consumers).toEqual({ year: 2025, world: { now: 102, before: 100 }, rows: [{ code: "US", name: "United States", now: 20, before: 20 }, { code: "IN", name: "India", now: 5.5, before: 5 }] });
  });
  it("lists only the outages that are happening", () => {
    expect(oil.outages).toEqual({ month: "2026-11", rows: [{ code: "IR", name: "Iran", now: 1.2, yearAgo: 1.2 }] });
    expect(oil.spare).toEqual({ month: "2026-08", now: 0.5, yearAgo: 4 });
    expect(oil.stocks).toEqual([{ key: "us", month: "2026-11", now: 420, yearAgo: 420 }]);
    expect(oil.updated).toBe("2026-12-08");
  });
  it("is null for anything that is not the file", () => {
    expect(parseOilSupply("<html>")).toBeNull();
    expect(parseOilSupply(series("PAPR_US", "202611", []))).toBeNull();
  });
});
