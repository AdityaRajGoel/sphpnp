import { describe, expect, it } from "vitest";
import { latestAgainstYear, SECTOR_SIGNS, signsFor, type SignData } from "@/lib/sector-signs";

const TODAY = "2026-12-30";

describe("a year earlier", () => {
  it("compares with the same month, not the row twelve places back", () => {
    const found = latestAgainstYear([{ month: "2025-10-01", value: 5 }, { month: "2025-11-01", value: 10 }, { month: "2026-11-01", value: 12 }]);
    expect(found).toEqual({ period: "2026-11-01", value: 12, before: 10 });
  });

  it("has no comparison when that month is missing", () => {
    expect(latestAgainstYear([{ month: "2025-10-01", value: 5 }, { month: "2026-11-01", value: 12 }])?.before).toBeNull();
    expect(latestAgainstYear([])).toBeNull();
  });
});

const indicators = (metric: "cards" | "general_premium" | "vehicles_car", points: [string, number, number | null][]): SignData =>
  ({ indicators: [{ symbol: "*", metric, points }] });

describe("vital signs", () => {
  it("has 2 to 5 signs for each sector it covers", () => {
    for (const list of Object.values(SECTOR_SIGNS)) {
      expect(list.length).toBeGreaterThanOrEqual(2);
      expect(list.length).toBeLessThanOrEqual(5);
    }
  });

  it("works out a year earlier from the series when the report gives none", () => {
    const [sign] = signsFor("Banking", indicators("cards", [["2025-11-01", 100, null], ["2026-11-01", 110, null]]), TODAY);
    expect(sign.changeText).toBe("+10.0% on a year earlier");
    expect(sign.period).toBe("Nov 2026");
  });

  it("shows a figure with no comparison rather than a zero change", () => {
    const [sign] = signsFor("Banking", indicators("cards", [["2025-10-01", 100, null], ["2026-11-01", 110, null]]), TODAY);
    expect([sign.change, sign.changeText, sign.yearAgo]).toEqual([null, null, null]);
  });

  it("says a year-to-date total covers April onwards", () => {
    const [sign] = signsFor("Insurance", indicators("general_premium", [["2026-11-01", 200, 100]]), TODAY);
    expect(sign.period).toBe("April to Nov 2026");
  });

  it("leaves out a feed that has stopped", () => {
    expect(signsFor("Auto", indicators("vehicles_car", [["2025-11-01", 1, 1]]), TODAY)).toEqual([]);
    expect(signsFor("Metals", { commodities: [{ slug: "copper", symbol: "HG=F", last: 5, year: 1, unit: "lb", as_of: "2026-11-01" }] }, TODAY)).toEqual([]);
  });

  it("compares the repo rate with the one in force a year before", () => {
    const rates = [{ effective_date: "2025-12-05", repo_rate: 5.25 }, { effective_date: "2026-12-04", repo_rate: 6 }];
    const [sign] = signsFor("Banking", { rates }, TODAY);
    expect(sign.value).toBe("6.00%");
    expect(sign.yearAgo).toBe("5.25%");
    expect(sign.changeText).toBe("Up 0.75 points on a year earlier");
  });

  it("reads output growth by the industry's name and dates it", () => {
    const industry = { period: "2026-11-01", industries: [{ name: "Basic metals", now: 0.9, before: 4.7, index: 1 }] } as SignData["industry"];
    const [sign] = signsFor("Metals", { industry }, TODAY);
    expect([sign.label, sign.value, sign.period, sign.href]).toEqual(["Basic metals output", "+0.9%", "Nov 2026", "/economy/industry"]);
  });

  it("is empty for a sector with no plain figure", () => {
    for (const sector of ["IT", "Telecom", "Defence", "Tech", "Diversified"]) expect(signsFor(sector, {}, TODAY)).toEqual([]);
  });
});
