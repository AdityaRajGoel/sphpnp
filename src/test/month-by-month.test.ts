import { describe, expect, it } from "vitest";
import { monthByMonth, sizeStep, unfinishedMonth, withoutTinyLevels } from "@/lib/month-by-month";

/** Consecutive month-end levels from `from`. */
function series(from: string, levels: number[]): Map<string, number> {
  const [y, m] = from.split("-").map(Number);
  return new Map(levels.map((level, i) => {
    const n = y * 12 + m - 1 + i;
    return [`${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`, level];
  }));
}
const rising = (from: string, months: number) => series(from, Array.from({ length: months }, (_, i) => 100 * 1.01 ** i));

describe("monthByMonth", () => {
  it("is null with fewer than 24 monthly changes, and for nothing", () => {
    expect(monthByMonth(new Map(), null)).toBeNull();
    expect(monthByMonth(rising("2024-01", 24), null)).toBeNull();
    expect(monthByMonth(rising("2024-01", 25), null)).not.toBeNull();
  });

  it("works each change from the month before, and the year from December to December", () => {
    const table = monthByMonth(series("2023-12", [100, 110, 99, ...Array(9).fill(99), 120, ...Array(12).fill(120)]), null)!;
    const year = table.years.find((y) => y.year === 2024)!;
    expect(year.cells[0]).toBeCloseTo(10);
    expect(year.cells[1]).toBeCloseTo(-10);
    expect(year.cells[2]).toBe(0);
    expect(year.total).toBeCloseTo(20);
    expect(table.years.map((y) => y.year)).toEqual([2025, 2024]);
  });

  it("leaves a month blank, not zero, when the month before is missing", () => {
    const gappy = new Map(rising("2023-12", 30));
    gappy.delete("2024-03");
    const year = monthByMonth(gappy, null)!.years.find((y) => y.year === 2024)!;
    expect(year.cells.slice(2, 4)).toEqual([null, null]);
    expect(year.cells[4]).toBeCloseTo(1);
  });

  it("has no total for a year without the December before it", () => {
    const first = monthByMonth(rising("2023-01", 36), null)!.years.at(-1)!;
    expect(first.cells[0]).toBeNull();
    expect(first.total).toBeNull();
  });

  it("gives counts per calendar month only from five full years", () => {
    expect(monthByMonth(rising("2020-12", 49), null)!.calendar).toBeNull();
    expect(monthByMonth(rising("2020-12", 61), null)!.calendar![0]).toMatchObject({ rose: 5, of: 5 });
  });

  it("takes the middle change, between the two middle years when the count is even", () => {
    const januaries = [5, -1, 3, 2, -4, 10];
    let level = 100;
    const levels = [level];
    januaries.forEach((move) => Array.from({ length: 12 }, (_, m) => levels.push((level *= m === 0 ? 1 + move / 100 : 1))));
    const january = monthByMonth(series("2019-12", levels), null)!.calendar![0];
    expect(january).toMatchObject({ rose: 4, of: 6 });
    expect(january.median).toBeCloseTo(2.5);
  });

  it("leaves the unfinished month out of the counts but keeps it in the grid", () => {
    const data = rising("2020-12", 73);
    const table = monthByMonth(data, "2026-12")!;
    expect(table.years[0].cells[11]).toBeCloseTo(1);
    expect(table.calendar![11].of).toBe(5);
    expect(table.calendar![0].of).toBe(6);
    expect(table.years[0].total).toBeCloseTo((1.01 ** 12 - 1) * 100);
  });

  it("does not change the series it was given", () => {
    const data = rising("2020-12", 61);
    const before = [...data];
    monthByMonth(data, "2025-12");
    expect([...data]).toEqual(before);
  });
});

describe("unfinishedMonth", () => {
  it("is the month of the last price while that month is running", () => {
    expect(unfinishedMonth("2026-12-24", "2026-12-30")).toBe("2026-12");
  });
  it("is none once a later month has begun and the prices reached the month's end", () => {
    expect(unfinishedMonth("2026-10-30", "2026-11-02")).toBeNull();
    expect(unfinishedMonth("2026-12-31", "2027-01-01")).toBeNull();
  });
  it("stays unfinished when the prices stopped part way through", () => {
    expect(unfinishedMonth("2026-09-10", "2026-12-30")).toBe("2026-09");
  });
  it("is none without a date", () => {
    expect(unfinishedMonth(null, "2026-12-30")).toBeNull();
  });
});

describe("odd stored rows", () => {
  it("drops rupee-lakh levels too small to work a percentage from", () => {
    expect([...withoutTinyLevels(series("2024-01", [100000, 900, 1200])).keys()]).toEqual(["2024-01", "2024-03"]);
  });
  it("puts a move in one of three strengths by size alone", () => {
    expect([sizeStep(0), sizeStep(-2.9), sizeStep(3), sizeStep(-7.9), sizeStep(8), sizeStep(-40)]).toEqual([0, 0, 1, 1, 2, 2]);
  });
});
