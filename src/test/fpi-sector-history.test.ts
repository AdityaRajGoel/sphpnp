import { describe, expect, it } from "vitest";
import { fortnightsBetween, fortnightStart, runText, sectorHistory, signedNet, type HistoryRow } from "@/lib/fpi-sector-history";

const row = (fortnight_end: string, sector: string, net: number | null, auc: number | null = 100): HistoryRow => ({ fortnight_end, sector, equity_net_cr: net, equity_auc_cr: auc });
const ENDS = ["2026-01-31", "2026-02-15", "2026-02-28", "2026-03-15"];
const series = (sector: string, nets: (number | null)[], auc = 100) => ENDS.map((f, i) => row(f, sector, nets[i], auc));
const ROWS = [
  ...series("Power", [-5, 10, 20, 30], 25),
  ...series("Realty", [1, 2, 3, -4], 75),
  ...series("Others", [9, 9, 9, 9]),
  ...series("Sovereign", [0, 0, 0, 0], 0),
  ...series("Total", [5, 21, 32, 35], 200),
];

describe("fortnights", () => {
  it("lists every half month between two ends, February included", () => {
    expect(fortnightsBetween("2026-01-31", "2026-03-15")).toEqual(ENDS);
  });
  it("starts on the 1st or the 16th", () => {
    expect(fortnightStart("2026-03-15")).toBe("2026-03-01");
    expect(fortnightStart("2026-02-28")).toBe("2026-02-16");
  });
});

describe("sectorHistory", () => {
  it("leaves out Total, Others and Sovereign, and sorts by the total of the period", () => {
    const h = sectorHistory(ROWS, null)!;
    expect(h.lines.map((l) => l.sector)).toEqual(["Power", "Realty"]);
    expect(h.lines.map((l) => l.total)).toEqual([55, 2]);
    expect(h.all.total).toBe(93);
  });
  it("totals only the chosen period, while the grid keeps its columns", () => {
    const h = sectorHistory(ROWS, 2)!;
    expect(h.lines.map((l) => l.total)).toEqual([50, -1]);
    expect(h.columns).toEqual(ENDS);
    expect(h.period).toEqual(["2026-02-28", "2026-03-15"]);
  });
  it("counts buying and the current run", () => {
    const [power, realty] = sectorHistory(ROWS, null)!.lines;
    expect([power.bought, power.given, power.run]).toEqual([3, 4, { side: "bought", count: 3 }]);
    expect(realty.run).toEqual({ side: "sold", count: 1 });
  });
  it("ends a run at a missing fortnight and gives no total for a period with a gap", () => {
    const rows = ROWS.filter((r) => !(r.sector === "Power" && r.fortnight_end === "2026-02-28"));
    const power = sectorHistory(rows, null)!.lines.find((l) => l.sector === "Power")!;
    expect(power.cells).toEqual([-5, 10, null, 30]);
    expect(power.run).toEqual({ side: "bought", count: 1 });
    expect(power.total).toBeNull();
    expect([power.bought, power.given]).toEqual([2, 3]);
  });
  it("ends a run at a fortnight missing from the whole report", () => {
    const h = sectorHistory(ROWS.filter((r) => r.fortnight_end !== "2026-02-28"), null)!;
    expect(h.lines.find((l) => l.sector === "Power")!.run).toEqual({ side: "bought", count: 1 });
  });
  it("gives the share of all holdings now and a year earlier", () => {
    const rows = [row("2025-03-15", "Power", 1, 10), row("2025-03-15", "Total", 1, 100), ...ROWS];
    const h = sectorHistory(rows, null)!;
    const power = h.lines.find((l) => l.sector === "Power")!;
    expect([power.held, power.share, power.shareBefore]).toEqual([25, 12.5, 10]);
    expect(h.yearBefore).toBe("2025-03-15");
  });
  it("says nothing where the year-earlier fortnight or a value is missing", () => {
    const power = sectorHistory([row("2026-03-15", "Power", 1, null), row("2026-03-15", "Total", 1, 100)], null)!.lines[0];
    expect([power.held, power.share, power.shareBefore]).toEqual([null, null, null]);
  });
  it("is null with no rows, and does not change its input", () => {
    expect(sectorHistory([], null)).toBeNull();
    const copy = structuredClone(ROWS);
    sectorHistory(ROWS, 2);
    expect(ROWS).toEqual(copy);
  });
});

describe("words and numbers", () => {
  it("signs amounts", () => {
    expect([signedNet(123456.4), signedNet(-20), signedNet(0.2), signedNet(null)]).toEqual(["+1,23,456", "−20", "0", "Not given"]);
  });
  it("writes a run as a sentence", () => {
    expect(runText({ side: "bought", count: 5 })).toBe("Bought in each of the last 5 fortnights");
    expect(runText({ side: "sold", count: 1 })).toBe("Sold in the latest fortnight");
    expect(runText({ side: "flat", count: 0 })).toBe("No net buying or selling in the latest fortnight");
    expect(runText({ side: "missing", count: 0 })).toBe("Latest fortnight not given");
  });
});
