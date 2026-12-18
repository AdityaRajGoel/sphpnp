import { describe, expect, it } from "vitest";
import { endWithEstimate, spacedMonthTicks, uniqueMonthTicks, type PricePoint } from "@/lib/unlisted-chart";

const monthKey = (iso: string) => iso.slice(0, 7);

describe("uniqueMonthTicks", () => {
  it("gives one tick per month, never two in the same month", () => {
    const dates: string[] = [];
    for (let d = new Date("2025-08-01T00:00:00Z"); d <= new Date("2026-12-18T00:00:00Z"); d = new Date(d.getTime() + 86_400_000)) dates.push(d.toISOString().slice(0, 10));
    const ticks = uniqueMonthTicks(dates, 6);
    expect(new Set(ticks.map(monthKey)).size).toBe(ticks.length);
    expect(ticks.length).toBeLessThanOrEqual(6);
    expect(ticks.length).toBeGreaterThan(2);
  });

  it("handles an empty series and a single month", () => {
    expect(uniqueMonthTicks([], 5)).toEqual([]);
    expect(uniqueMonthTicks(["2026-01-02", "2026-01-09"], 5)).toEqual(["2026-01-02"]);
  });
});

describe("endWithEstimate", () => {
  const series: PricePoint[] = [["2026-12-17", 240], ["2026-12-18", 244]];
  it("replaces the last point when the dates match", () => {
    expect(endWithEstimate(series, { date: "2026-12-18", price: 249.26 })).toEqual([["2026-12-17", 240], ["2026-12-18", 249.26]]);
  });
  it("appends a later estimate", () => {
    expect(endWithEstimate(series, { date: "2026-12-19", price: 250 }).at(-1)).toEqual(["2026-12-19", 250]);
  });
  it("leaves the series alone for an older or missing estimate", () => {
    expect(endWithEstimate(series, { date: "2026-12-01", price: 1 })).toEqual(series);
    expect(endWithEstimate(series, null)).toEqual(series);
  });
});

describe("spacedMonthTicks", () => {
  const daily = (from: string, to: string) => {
    const out: string[] = [];
    for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d = new Date(d.getTime() + 86_400_000)) out.push(d.toISOString().slice(0, 10));
    return out;
  };
  const gapsOk = (dates: string[], ticks: string[]) => {
    const idx = ticks.map((t) => dates.indexOf(t));
    return idx.every((v, i) => i === 0 || v - idx[i - 1] >= (dates.length - 1) / 6 - 1e-9);
  };

  it("keeps ticks at least a sixth of the width apart", () => {
    const dates = daily("2025-12-05", "2026-12-18");
    const ticks = spacedMonthTicks(dates, 6);
    expect(ticks.length).toBeGreaterThan(2);
    expect(gapsOk(dates, ticks)).toBe(true);
  });

  it("drops a partial first month that would collide with the next label", () => {
    const dates = daily("2026-07-28", "2026-12-18");
    const ticks = spacedMonthTicks(dates, 4);
    expect(ticks).not.toContain("2026-07-28");
    expect(ticks.length).toBeLessThanOrEqual(4);
    expect(gapsOk(dates, ticks.filter((t) => t !== dates[0]))).toBe(true);
  });

  it("respects the maximum and handles empty input", () => {
    expect(spacedMonthTicks(daily("2024-01-01", "2026-12-18"), 3).length).toBeLessThanOrEqual(3);
    expect(spacedMonthTicks([], 4)).toEqual([]);
  });
});
