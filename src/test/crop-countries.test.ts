import { describe, expect, it } from "vitest";
import { CROPS, cropYears, parseCrop, parseCropsByCountry, psdNames, psdUrl } from "../../supabase/functions/_shared/crop-countries";

const sugar = CROPS.find((c) => c.slug === "sugar")!;
const names = psdNames([{ countryCode: "IN", countryName: "India" }, { countryCode: "BR", countryName: "Brazil" }, { countryCode: "KS", countryName: "Korea, South" }]);
const rows = (year: string, countryCode: string, values: Record<number, number>, unitId = 8) =>
  Object.entries(values).map(([attributeId, value]) => ({ commodityCode: sugar.code, countryCode, marketYear: year, calendarYear: "2026", month: "11", attributeId: Number(attributeId), unitId, value }));
const year = (y: string, india: number, brazil: number) => [
  ...rows(y, "IN", { 20: 5000, 28: india, 57: 3000, 88: 3100, 126: 30000, 176: 4000, 4: 10 }),
  ...rows(y, "BR", { 20: 1000, 28: brazil, 57: 0, 88: 34000, 126: 9000, 176: 900 }),
];

describe("the US Department of Agriculture's crop database", () => {
  const crop = parseCrop(sugar, [year("2025", 28000, 44000), [], year("2026", 29500, 43000)], names)!;

  it("adds the countries into a world total, season by season, in millions", () => {
    expect(crop.unit).toBe("million tonnes");
    expect(crop.seasons).toEqual(["2025/26", "2026/27"]);
    expect(crop.world.production).toEqual([72, 72.5]);
    expect(crop.world.use).toEqual([39, 39]);
    expect(crop.world.begin).toEqual([6, 6]);
  });
  it("gives India's figures and its rank in the newest season", () => {
    expect(crop.india?.production).toEqual([28, 29.5]);
    expect(crop.ranks).toEqual({ production: 2, use: 1, imports: 1, exports: 2 });
  });
  it("lists the largest growers, with India, in the newest season", () => {
    expect(crop.countries.map((c) => c.name)).toEqual(["Brazil", "India"]);
    expect(crop.countries[1]).toMatchObject({ production: 29.5, use: 30, imports: 3, exports: 3.1, stocks: 4 });
    expect(crop.released).toBe("2026-11");
  });
  it("counts coffee in bags", () => {
    const coffee = CROPS.find((c) => c.slug === "coffee")!;
    const made = parseCrop(coffee, [rows("2026", "IN", { 28: 6170, 125: 1300 }, 2).map((r) => ({ ...r, commodityCode: coffee.code }))], names)!;
    expect(made.unit).toBe("million 60 kg bags");
    expect(made.india?.production).toEqual([6.17]);
  });
  it("has no rank where India has none of it", () => {
    const made = parseCrop(sugar, [rows("2026", "BR", { 28: 5, 126: 1 })], names)!;
    expect(made.india).toBeNull();
    expect(made.ranks.production).toBeNull();
  });
  it("fails loudly on a changed format", () => {
    expect(() => parseCrop(sugar, [{ message: "no" }], names)).toThrow(/list/);
    expect(() => parseCrop(sugar, [rows("2026", "IN", { 28: 1, 126: 1 }, 99)], names)).toThrow(/unit/);
    expect(() => parseCrop(sugar, [rows("2026", "IN", { 4: 1 })], names)).toThrow(/production/);
    expect(() => parseCrop(sugar, [rows("2026", "IN", { 28: 1, 126: 1 }).map((r) => ({ ...r, value: "1" }))], names)).toThrow(/value/);
    expect(() => parseCrop(sugar, [[]], names)).toThrow(/no figures/);
    expect(() => psdNames({})).toThrow(/countries/);
  });
  it("collects the crops under one release", () => {
    const made = parseCropsByCountry([crop, { ...crop, slug: "x", released: "2026-12" }]);
    expect(made.released).toBe("2026-12");
    expect(made.crops).toHaveLength(2);
    expect(() => parseCropsByCountry([])).toThrow();
  });
  it("asks for a season more than the five shown, the newest from May on, and keeps the key out of the address", () => {
    expect(cropYears(new Date("2026-12-30T00:00:00Z"))).toEqual([2021, 2022, 2023, 2024, 2025, 2026]);
    expect(cropYears(new Date("2027-05-01T00:00:00Z"))).toEqual([2022, 2023, 2024, 2025, 2026, 2027]);
    const six = ["2021", "2022", "2023", "2024", "2025", "2026"].map((y) => year(y, 100, 200));
    expect(parseCrop(sugar, six, names).seasons).toHaveLength(5);
    expect(parseCrop(sugar, [...six.slice(1), []], names).seasons).toEqual(["2022/23", "2023/24", "2024/25", "2025/26", "2026/27"]);
    expect(psdUrl(sugar.code, 2026)).toBe("https://api.fas.usda.gov/api/psd/commodity/0612000/country/all/year/2026");
  });
});
