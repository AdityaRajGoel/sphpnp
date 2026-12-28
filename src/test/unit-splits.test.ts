import { describe, expect, it } from "vitest";
import { splitBetween, unsplit } from "../../supabase/functions/_shared/unit-splits";

const days = (...values: number[]) => values.map((v, i) => ({ date: `2026-03-${String(i + 1).padStart(2, "0")}`, v }));
const flat = (...values: number[]) => unsplit(days(...values), (p) => p.v, (p, v) => ({ ...p, v })).map((p) => Math.round(p.v * 1000) / 1000);

describe("splitBetween", () => {
  it("knows a split from a bad day", () => {
    expect(splitBetween(14401.8, 143.2)).toBe(100); // LICMFGOLD, 6 March 2026
    expect(splitBetween(228.41, 23.21)).toBe(10); // SILVERADD, 28 August 2026
    expect(splitBetween(100, 97)).toBe(1);
    // Debt funds have lost half in a day when a borrower failed. That is a loss, not a split.
    expect(splitBetween(100, 47)).toBe(1);
  });
  it("knows units put together, too", () => {
    expect(splitBetween(10.02, 1002.4)).toBe(0.01);
  });
  it("leaves nonsense alone", () => {
    expect(splitBetween(0, 10)).toBe(1);
    expect(splitBetween(10, 0)).toBe(1);
  });
});

describe("unsplit", () => {
  it("puts the whole record in today's units", () => {
    expect(flat(1000, 1010, 101.5, 102)).toEqual([100, 101, 101.5, 102]);
  });
  it("carries two splits back", () => {
    expect(flat(10000, 1010, 1020, 10.3)).toEqual([10, 10.1, 10.2, 10.3]);
  });
  it("returns an untouched record as it was", () => {
    const points = days(10, 10.2, 10.1);
    expect(unsplit(points, (p) => p.v, (p, v) => ({ ...p, v }))).toEqual(points);
  });
});
