import { describe, expect, it } from "vitest";
import { parsePeers, peerFigure } from "../../supabase/functions/_shared/prospectus-peers";
import type { PageTable, TableCell } from "../../supabase/functions/_shared/prospectus-cells";

// The shape of a real table, with invented companies and figures: eight columns, headings over several rows.
const EDGES = [100, 180, 240, 300, 360, 420, 480, 540, 600];
const row = (...cells: (string | null)[]): TableCell[] => cells.flatMap((text, i): TableCell[] => (text === null ? [] : [[EDGES[i], EDGES[i + 1], text]]));
const HEAD: TableCell[][] = [
  [[100, 180, "Name of the company"], [180, 240, "Face value (₹)"], [240, 300, "Revenue from"], [300, 420, "EPS (₹)"], [420, 480, "P/E on the closing price"], [480, 540, "RoNW (%)"], [540, 600, "NAV per"]],
  [[240, 300, "operations (₹ in lakhs)"], [300, 360, "Basic"], [360, 420, "Diluted"], [540, 600, "share (₹)"]],
];
const OWN = row("Example Wires Limited*", "10.00", "27,943.51", "8.98", "8.90", "[●]", "30.40", "29.53");
const DIVIDER: TableCell[][] = [[[100, 600, "Listed Peers"]]];
const RIVALS = [row("Sample Cables\nLimited(2)", "2.00", "1,10,743.63", "57.74", "57.60", "16.38", "39.40", "146.31"), row("Model Power Ltd", "10.00", "39,910.91", "(3.10)", "(3.10)", "NA", "(5.20)", "60.00")];
const table = (rows: TableCell[][], over: Partial<PageTable> = {}): PageTable => ({ page: 144, kind: "peers", rows, ...over });
const textOf = (rows: TableCell[][]): string => rows.map((r) => r.map((c) => c[2].replace(/\n/g, " ")).join("     ")).join("\n");
const read = (rows: TableCell[][], text = textOf(rows), over: Partial<PageTable> = {}) => parsePeers([table(rows, over)], text, "example-wires").rows;
const FULL = [...HEAD, OWN, ...DIVIDER, ...RIVALS];

describe("a row of printed marks", () => {
  const MARKS = "#".repeat(28);
  it("does not hold up the reading of a figure or a name", () => {
    const start = performance.now();
    expect(peerFigure(`9${MARKS}a`)).toBeUndefined();
    read([...HEAD, OWN, ...DIVIDER, row(`${MARKS}a`, "10.00", "300.00", "5.00", "5.00", "10.00", "8.00", "50.00"), ...RIVALS]);
    expect(performance.now() - start).toBeLessThan(100);
  });
  it("still leaves footnote marks off", () => {
    expect(["9.50*#(1)", "12.00 (ii)^", "(3.25)*"].map(peerFigure)).toEqual([9.5, 12, -3.25]);
  });
});

describe("the listed companies an IPO compares itself with", () => {
  it("takes each figure from the column its heading names", () => {
    expect(read(FULL)).toEqual([
      { name: "Example Wires Limited", own: true, revenue: 2_794_351_000, price: null, eps: 8.9, pe: null, ronw: 30.4, nav: 29.53 },
      { name: "Sample Cables Limited", own: false, revenue: 11_074_363_000, price: null, eps: 57.6, pe: 16.38, ronw: 39.4, nav: 146.31 },
      { name: "Model Power Ltd", own: false, revenue: 3_991_091_000, price: null, eps: -3.1, pe: null, ronw: -5.2, nav: 60 },
    ]);
  });
  it("knows the company itself by name when nothing divides it from the others", () => {
    expect(read([...HEAD, OWN, ...RIVALS]).map((r) => r.own)).toEqual([true, false, false]);
  });
  it("leaves out a row whose figures do not follow each other in the text, and counts it", () => {
    const { rows, left } = parsePeers([table(FULL)], textOf(FULL).replace("57.74", "75.74"), "example-wires");
    expect(rows.map((r) => r.name)).toEqual(["Example Wires Limited", "Model Power Ltd"]);
    expect(left).toBe(1);
  });
  it("leaves out a company whose own figures contradict each other, and counts it", () => {
    const odd = row("Typo Motors Limited", "2.00", "500.00", "29.37", "29.37", "9.24", "22.90", "2.00");
    const { rows, left } = parsePeers([table([...FULL, odd])], textOf([...FULL, odd]), "example-wires");
    expect(rows.map((r) => r.name)).not.toContain("Typo Motors Limited");
    expect(left).toBe(1);
  });
  it("reads past a serial number, words broken by a narrow column, and a name's second line", () => {
    const shifted = (cells: TableCell[], serial?: string): TableCell[] => [...(serial ? [[70, 100, serial] as TableCell] : []), ...cells];
    const head = HEAD.map((r) => r.map((c): TableCell => [c[0], c[1], c[2].replace("P/E on the closing price", "Price/e arning s ratio")]));
    const rows = [...head, shifted(OWN, "1."), ...DIVIDER, shifted(row("Sample\nCables", "2.00", "13,061.5 7", "57.74", "57.60", "16.38", "39.40", "146.31"), "2"), [[100, 180, "Private Limited"] as TableCell], shifted(RIVALS[1], "3")];
    expect(read(rows).map((r) => [r.name, r.revenue])).toEqual([["Example Wires Limited", 2_794_351_000], ["Sample Cables Private Limited", 1_306_157_000], ["Model Power Ltd", 3_991_091_000]]);
  });
  it("takes the diluted column where a figure is given both ways", () => {
    const rows = FULL.map((r) => r.map((c): TableCell => [c[0], c[1], c[2] === "Face value (₹)" ? "P/E (Basic)" : c[2] === "P/E on the closing price" ? "P/E (Diluted)" : c[2]]));
    expect(read(rows)[1].pe).toBe(16.38);
  });
  it("keeps the consolidated row of a company given both ways, without the word", () => {
    const both = [row("Example Wires Limited - Standalone", "10.00", "20,000.00", "8.00", "8.00", "[●]", "28.00", "28.50"), row("Example Wires Limited - Consolidated", ...OWN.slice(1).map((c) => c[2]))];
    expect(read([...HEAD, ...both, ...DIVIDER, ...RIVALS]).filter((r) => r.own)).toMatchObject([{ name: "Example Wires Limited", eps: 8.9 }]);
  });
  it("drops brackets after a name and a name the column cut off", () => {
    const rows = [...HEAD, OWN, ...DIVIDER, row("Sample Cables Limited (formerly known as Old Cables Ltd)", ...RIVALS[0].slice(1).map((c) => c[2])), row("Unicommer", ...RIVALS[1].slice(1).map((c) => c[2]))];
    expect(read(rows).map((r) => r.name)).toEqual(["Example Wires Limited", "Sample Cables Limited"]);
  });
  it("shows no P/E that the printed price and earnings contradict", () => {
    const rows = FULL.map((r) => r.map((c): TableCell => [c[0], c[1], c[2] === "Face value (₹)" ? "Closing price (₹)" : c[2] === "2.00" ? "300.00" : c[2]]));
    expect(read(rows)[1]).toMatchObject({ price: 300, eps: 57.6, pe: null });
  });
  const swapped = (a: number, b: number, percent = "") =>
    [...HEAD, ...[OWN, ...RIVALS].map((r) => r.map((c, i): TableCell => (i === a ? [c[0], c[1], `${r[b][2]}${percent}`] : i === b ? [c[0], c[1], r[a][2]] : c)))];
  it("refuses a table where earnings, book value and return do not fit together", () => {
    expect(read(swapped(4, 7))).toEqual([]);
  });
  it("refuses a table with percentages under book value", () => {
    expect(read(swapped(7, 6, "%"))).toEqual([]);
  });
  it("refuses a table with two years side by side", () => {
    const rows = FULL.map((r) => r.map((c): TableCell => [c[0], c[1], c[2] === "Face value (₹)" ? "P/E, 2025" : c[2]]));
    expect(read(rows)).toEqual([]);
  });
  it("has nothing to show when the company names no rival, or only itself", () => {
    expect(read([...HEAD, OWN])).toEqual([]);
    expect(parsePeers([], "There are no listed peers.", "example-wires")).toEqual({ rows: [], left: 0 });
  });
  it("carries a table on over the page", () => {
    const first = [...HEAD, OWN, ...DIVIDER, RIVALS[0]];
    const both = parsePeers([table(first), table([RIVALS[1]], { page: 145 })], textOf(FULL), "example-wires");
    expect(both.rows).toHaveLength(3);
  });
  it("does not take the next page's table of the company's own measures for more rivals", () => {
    // Read on from the page before, these had been shown as companies called "Net Worth" and "October 1, 2024".
    const measures = [row("Net worth", "Lakhs", "4,000.00", "297.95", "186.52", "55.00", "186.52", "297.95"), row("October 1, 2024", "10.00", "5,000.00", "10.00", "10.00", "33.00", "31.00", "33.00"), row("Solar", "MW", "935.00", "785.00", "635.00", "12.00", "10.00", "11.00")];
    const next = table(measures, { page: 145 });
    expect(parsePeers([table(FULL), next], textOf([...FULL, ...measures]), "example-wires")).toEqual(parsePeers([table(FULL)], textOf(FULL), "example-wires"));
  });
  it("keeps a company printed without the word Limited when its price, earnings and P/E agree", () => {
    const heads: TableCell[][] = [[[100, 180, "Name of the company"], [180, 240, "Closing price (₹)"], [240, 300, "Revenue from operations (₹ in lakhs)"], [300, 420, "EPS (₹)"], [420, 480, "P/E"], [480, 540, "RoNW (%)"], [540, 600, "NAV per share (₹)"]], [[300, 360, "Basic"], [360, 420, "Diluted"]]];
    const rows = [...heads, OWN, ...DIVIDER, row("Sample Finance", "394.65", "3,190.00", "37.50", "37.25", "10.59", "16.09", "250.03"), row("Return on equity", "51.00", "59.00", "93.02", "51.39", "59.00", "59.00", "93.02")];
    expect(read(rows).map((r) => r.name)).toEqual(["Example Wires Limited", "Sample Finance"]);
  });
  it("reads no revenue when the unit is not printed", () => {
    const rows = FULL.map((r) => r.map((c): TableCell => [c[0], c[1], c[2].replace(" (₹ in lakhs)", "")]));
    expect(read(rows)[0].revenue).toBeNull();
    expect(read(rows, textOf(rows), { above: "(₹ in million, unless stated)" })[0].revenue).toBe(27_943_510_000);
  });
});

describe("a cell of that table", () => {
  it.each([["1,10,743.63", 110743.63], ["(5.20)", -5.2], ["-5.20", -5.2], ["48.01%", 48.01], ["19.49*", 19.49], ["16.38(3)", 16.38], ["24.5x", 24.5], ["₹ 283.35", 283.35]])("reads %s", (text, value) => expect(peerFigure(text)).toBe(value));
  it.each(["NA", "N.A.", "-", "[●]", "[●]*", "Not applicable", "NM"])("knows %s for no figure", (text) => expect(peerFigure(text)).toBeNull());
  it.each(["Consolidated", "March 31, 2026", "12.5 to 14.2"])("takes %s for something else", (text) => expect(peerFigure(text)).toBeUndefined());
});
