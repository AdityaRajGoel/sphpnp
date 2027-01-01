import { describe, expect, it } from "vitest";
import { assetYears, rankYears, sharedYears, sortAssets, YEAR_ASSETS } from "@/lib/asset-returns";
import type { Stored } from "@/lib/moves-together-data";

/** Month ends from December `first` to December `last`, growing by `rate` a year, with January 2027 begun. */
function grown(rate: number, first = 2020, last = 2026): Stored {
  const series = new Map<string, number>();
  for (let y = first; y <= last; y += 1) for (let m = y === first ? 12 : 1; m <= 12; m += 1) series.set(`${y}-${String(m).padStart(2, "0")}`, 100 * (1 + rate) ** (y - first - 1 + m / 12));
  return { series: new Map([...series, ["2027-01", series.get("2026-12")! * 1.5]]), asOf: "2027-01-04" };
}
const stored = new Map(YEAR_ASSETS.slice(0, 6).map((a, i) => [a.symbol, grown((i + 1) / 10)]));

describe("returns by year", () => {
  const assets = assetYears(stored, "2027-01-04");

  it("measures a year from December to December, and the running year to its latest price", () => {
    expect(assets).toHaveLength(6);
    expect(assets[0].years.get(2025)).toBeCloseTo(10);
    expect(assets[0].years.get(2027)).toBeCloseTo(50);
    expect(assets[0].years.has(2020)).toBe(false);
  });

  it("works growth a year out to the last finished month", () => {
    expect(assets[1].yearly[5]).toBeCloseTo(20);
    expect(assets[1].yearly[3]).toBeCloseTo(20);
  });

  it("names the first and last of each year, for years enough assets share", () => {
    const years = sharedYears(assets);
    expect(years).toEqual([2027, 2026, 2025, 2024, 2023, 2022, 2021]);
    expect(rankYears(assets, [2025])[0]).toMatchObject({ best: { name: "Silver" }, worst: { name: "Large companies" } });
    expect(sharedYears(assets.slice(0, 5))).toEqual([]);
  });

  it("sorts by any column and puts an asset without the figure last", () => {
    const short = assetYears(new Map([...stored, [YEAR_ASSETS[0].symbol, grown(9, 2024)]]), "2027-01-04");
    expect(sortAssets(short, 2022).map((a) => a.name).at(-1)).toBe("Large companies");
    expect(sortAssets(short, 2026)[0].name).toBe("Large companies");
    expect(sortAssets(short, "5y").at(-1)?.name).toBe("Large companies");
  });
});
