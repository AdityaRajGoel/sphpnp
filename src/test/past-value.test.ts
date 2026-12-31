import { describe, expect, it } from "vitest";
import { durationWords, parseChoices, simulate, sharedSpan, yearEndRows, type Input } from "@/lib/past-value";

const series = (from: string, levels: number[]) => {
  const start = Number(from.slice(0, 4)) * 12 + Number(from.slice(5, 7)) - 1;
  return new Map(levels.map((v, i) => [`${Math.floor((start + i) / 12)}-${String(((start + i) % 12) + 1).padStart(2, "0")}`, v]));
};
const input = (symbol: string, from: string, levels: number[], asOf: string | null = null): Input => ({ symbol, series: series(from, levels), asOf });
const known = new Set(["^NSEI", "GC=F", "^GSPC", "nse:Nifty Bank", "SI=F"]);

describe("sharedSpan", () => {
  it("uses the months all assets have and says which one is short", () => {
    const span = sharedSpan([input("a", "2020-01", Array(48).fill(1)), input("b", "2022-01", Array(20).fill(1))], 10)!;
    expect(span).toMatchObject({ from: "2022-01", to: "2023-08", months: 19, short: true, limitedBy: ["b"] });
  });
  it("takes only the asked years when there is enough", () => {
    expect(sharedSpan([input("a", "2020-01", Array(48).fill(1))], 1)).toMatchObject({ from: "2022-12", to: "2023-12", months: 12, short: false });
  });
  it("starts again after a gap in the months", () => {
    const gappy = new Map([["2020-01", 1], ["2020-03", 2], ["2020-04", 3]]);
    expect(sharedSpan([{ symbol: "a", series: gappy, asOf: null }], 1)).toMatchObject({ from: "2020-03", months: 1 });
  });
  it("is null with nothing to compare", () => {
    expect(sharedSpan([], 1)).toBeNull();
    expect(sharedSpan([input("a", "2020-01", [1])], 1)).toBeNull();
    expect(sharedSpan([input("a", "2020-01", [1, 2]), input("b", "2021-01", [1, 2])], 1)).toBeNull();
  });
});

describe("simulate", () => {
  const made = [input("a", "2024-01", [100, 200, 100, 150], "2024-04-15")];
  it("buys at each month end before the newest level, never at it", () => {
    const [r] = simulate(made, sharedSpan(made, 1)!, 1000, "monthly").results;
    // 10 units + 5 units + 10 units = 25 units, valued at 150.
    expect(r.invested).toBe(3000);
    expect(r.value).toBeCloseTo(3750, 6);
    expect(r.gain).toBeCloseTo(750, 6);
    expect(r.gainPct).toBeCloseTo(25, 6);
    expect(r.valuedOn).toBe("2024-04-15");
    expect(r.yearly).toBeNull();
  });
  it("finds the month the value stood lowest against the money put in", () => {
    const [r] = simulate(made, sharedSpan(made, 1)!, 1000, "monthly").results;
    expect(r.low).toEqual({ month: "2024-03", invested: 3000, value: 2500 });
  });
  it("puts a single amount in at the start", () => {
    const run = simulate(made, sharedSpan(made, 1)!, 1000, "once");
    expect(run.results[0].value).toBeCloseTo(1500, 6);
    expect(run.points.map((p) => p.invested)).toEqual([1000, 1000, 1000, 1000]);
  });
  it("gives the compound yearly rate for a single amount over a year", () => {
    const levels = [100, ...Array(11).fill(105), 110];
    const year = [input("a", "2022-12", levels, "2023-12-31")];
    const [r] = simulate(year, sharedSpan(year, 1)!, 1000, "once").results;
    expect(r.yearly).toBeCloseTo(10, 1);
  });
  it("gives a rate of nil for monthly money on a flat price", () => {
    const flat = [input("a", "2022-12", Array(13).fill(50), "2023-12-31")];
    expect(simulate(flat, sharedSpan(flat, 1)!, 500, "monthly").results[0].yearly).toBeCloseTo(0, 4);
  });
});

describe("yearEndRows", () => {
  it("lists each December and the newest month once", () => {
    const made = [input("a", "2022-11", Array(16).fill(10))];
    const run = simulate(made, sharedSpan(made, 10)!, 100, "monthly");
    expect(yearEndRows(run.points).map((r) => [r.month, r.latest])).toEqual([["2022-12", false], ["2023-12", false], ["2024-02", true]]);
  });
});

describe("parseChoices", () => {
  const parse = (q: string) => parseChoices(new URLSearchParams(q), known);
  it("falls back to the defaults", () => {
    expect(parse("")).toEqual({ assets: ["^NSEI", "GC=F", "^GSPC"], amount: 5000, mode: "monthly", years: 10 });
  });
  it("drops unknown and repeated symbols and keeps three", () => {
    expect(parse("a=SI%3DF,zzz,SI%3DF,nse%3ANifty+Bank,GC%3DF,%5ENSEI").assets).toEqual(["SI=F", "nse:Nifty Bank", "GC=F"]);
  });
  it("keeps amounts and years inside their limits", () => {
    expect(parse("amount=1&years=99&mode=once")).toMatchObject({ amount: 500, years: 10, mode: "once" });
    expect(parse("amount=99999999")).toMatchObject({ amount: 100000 });
    expect(parse("amount=abc&years=2.5")).toMatchObject({ amount: 5000, years: 10 });
  });
});

describe("durationWords", () => {
  it("writes months as years and months", () => {
    expect([durationWords(119), durationWords(12), durationWords(1), durationWords(25)]).toEqual(["9 years and 11 months", "1 year", "1 month", "2 years and 1 month"]);
  });
});
