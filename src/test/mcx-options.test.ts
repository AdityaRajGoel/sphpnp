import { describe, expect, it } from "vitest";
import { buildChain, daysBetween, maxPain, strikeWindow, type McxOptionRow } from "@/lib/mcx-options";

const row = (strike: number, option_type: "CE" | "PE", oi: number, close = 10, volume = 5): McxOptionRow => ({ strike, option_type, close, volume, oi });

describe("buildChain", () => {
  it("puts calls and puts of a strike on one row, sorted by strike", () => {
    const chain = buildChain([row(7200, "PE", 30), row(7000, "CE", 10), row(7200, "CE", 20)], null);
    expect(chain.map((r) => r.strike)).toEqual([7000, 7200]);
    expect(chain[0]).toMatchObject({ call: { oi: 10 }, put: null });
    expect(chain[1]).toMatchObject({ call: { oi: 20 }, put: { oi: 30 } });
  });
  it("leaves open-interest change empty without a previous day, and counts a new strike from zero", () => {
    expect(buildChain([row(7000, "CE", 10)], null)[0].call?.oiChange).toBeNull();
    const chain = buildChain([row(7000, "CE", 10), row(7100, "CE", 4)], [row(7000, "CE", 25)]);
    expect(chain[0].call?.oiChange).toBe(-15);
    expect(chain[1].call?.oiChange).toBe(4);
  });
});

describe("maxPain", () => {
  it("finds the strike where payouts to option buyers are smallest", () => {
    // Settling at 110 pays 1,000; at 100 or 120 it pays 1,100.
    const chain = buildChain([row(100, "CE", 50), row(110, "CE", 10), row(110, "PE", 10), row(120, "PE", 50)], null);
    expect(maxPain(chain)).toBe(110);
  });
  it("is null for an empty chain", () => {
    expect(maxPain([])).toBeNull();
  });
});

describe("strikeWindow", () => {
  const chain = buildChain([100, 110, 120, 130, 140].map((s) => row(s, "CE", 1)), null);
  it("keeps strikes either side of the one nearest the reference", () => {
    expect(strikeWindow(chain, 121, 1).map((r) => r.strike)).toEqual([110, 120, 130]);
    expect(strikeWindow(chain, 99, 1).map((r) => r.strike)).toEqual([100, 110]);
  });
  it("returns everything for all strikes or no reference", () => {
    expect(strikeWindow(chain, 121, 0)).toHaveLength(5);
    expect(strikeWindow(chain, null, 2)).toHaveLength(5);
  });
});

describe("daysBetween", () => {
  it("counts calendar days", () => {
    expect(daysBetween("2026-12-11", "2026-12-16")).toBe(5);
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
  });
});
