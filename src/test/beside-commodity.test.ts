import { describe, expect, it } from "vitest";
import { commodityFor, compareWithCommodity, correlationWith, sharedWeeks, linkWords } from "@/lib/beside-commodity";

const DAY = 86_400_000;
const day = (n: number) => new Date(Date.parse("2026-01-05T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
const weekly = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => ({ date: day(i * 7 + 4), close: f(i) }));
const wave = (i: number) => 100 + 10 * Math.sin(i) + (i % 3);

describe("commodityFor", () => {
  it("maps BSE's line to the commodity with daily history", () => {
    expect(commodityFor("Oil Exploration & Production")).toMatchObject({ symbol: "BZ=F", ticker: "BRENT.SPOT" });
    expect(commodityFor("Copper")?.ticker).toBe("COPPER.FUT");
  });
  it("is null for other lines and for commodities without daily history", () => {
    for (const line of ["Sugar", "Aluminium", "Edible Oil", "IT Consulting & Software", "", null]) expect(commodityFor(line)).toBeNull();
  });
});

describe("sharedWeeks", () => {
  it("takes the last day of a week that every series has, pairing by date", () => {
    const a = [{ date: day(0), close: 1 }, { date: day(3), close: 2 }, { date: day(4), close: 3 }];
    const b = [{ date: day(0), close: 10 }, { date: day(3), close: 20 }];
    expect(sharedWeeks([a, b])).toEqual([{ date: day(3), closes: [2, 20] }]);
  });
  it("is empty when a series is empty", () => expect(sharedWeeks([weekly(3, wave), []])).toEqual([]));
});

describe("correlationWith", () => {
  const rows = (other: (i: number) => number, n = 50) => sharedWeeks([weekly(n, wave), weekly(n, other)]);
  it("is 1 for the same moves and -1 for mirrored ones", () => {
    expect(correlationWith(rows((i) => 2 * wave(i)), 1)!.value).toBeCloseTo(1);
    expect(correlationWith(rows((i) => 1000 / wave(i)), 1)!.value).toBeLessThan(-0.99);
  });
  it("needs 40 weekly moves", () => {
    expect(correlationWith(rows(wave, 40), 1)).toBeNull();
    expect(correlationWith(rows(wave, 41), 1)!.weeks).toBe(40);
  });
  it("leaves out the move across a missing week", () => {
    const all = rows(wave, 43);
    expect(correlationWith([...all.slice(0, 20), ...all.slice(21)], 1)!.weeks).toBe(40);
  });
  it("has no answer for a flat series", () => expect(correlationWith(rows(() => 5), 1)).toBeNull());
});

describe("compareWithCommodity", () => {
  it("starts both at 100 on the first shared date", () => {
    const c = compareWithCommodity(weekly(45, wave), weekly(45, (i) => 2 * wave(i)), weekly(45, () => 80))!;
    expect(c.chart[0]).toMatchObject({ share: 100, commodity: 100 });
    expect(c.commodity.value).toBeCloseTo(1);
    expect(c.dollar).toBeNull();
    expect(c.from).toBe(day(4));
  });
  it("is null under 40 shared weeks", () => expect(compareWithCommodity(weekly(30, wave), weekly(30, wave), weekly(30, wave))).toBeNull());
});

describe("linkWords", () => {
  it("uses the world pages' words", () => {
    expect([0.8, 0.5, 0.1, -0.5].map(linkWords)).toEqual(["Moves closely with it", "Moves partly with it", "Moves mostly on its own", "Tends to move the other way"]);
  });
});
