import { describe, expect, it } from "vitest";
import { parseMoney } from "../../supabase/functions/_shared/prospectus-money";
import type { PageTable, TableCell } from "../../supabase/functions/_shared/prospectus-cells";

// Shapes from real prospectuses, with invented companies and figures.
const row = (serial: string | null, label: string, ...amounts: string[]): TableCell[] => [
  ...(serial ? [[50, 80, serial] as TableCell] : []), [80, 380, label], ...amounts.map((a, i): TableCell => [380 + i * 60, 440 + i * 60, a]),
];
const table = (rows: TableCell[][], over: Partial<PageTable> = {}): PageTable => ({ page: 110, kind: "money", rows, ...over });
const HEAD: TableCell[] = [[50, 80, "S. No."], [80, 380, "Particulars"], [380, 440, "Amount\n(in ₹ lakhs)*"]];
const USES = [
  HEAD,
  row("1.", "Part payment for the acquisition of Example Yarns\nPrivate Limited", "11,151.00"),
  row("2.", "Funding working capital requirement(2)", "1,000.00"),
  row("3.", "General Corporate Purpose**", "4,047.36"),
  row(null, "Net Proceeds", "16,198.36"),
];

describe("a row of printed marks", () => {
  it("does not hold up the reading of a purpose", () => {
    const start = performance.now();
    parseMoney([table([HEAD, row("1.", `${"#".repeat(28)}a`, "10.00"), ...USES])]);
    expect(performance.now() - start).toBeLessThan(100);
  });
});

describe("what the money is for", () => {
  it("reads each purpose with its amount in rupees when they add up to the printed total", () => {
    expect(parseMoney([table(USES)]).uses).toEqual([
      { label: "Part payment for the acquisition of Example Yarns Private Limited", amount: 1_115_100_000 },
      { label: "Funding working capital requirement", amount: 100_000_000 },
      { label: "General Corporate Purpose", amount: 404_736_000 },
    ]);
  });
  it("leaves out sub-totals, empty columns and a sentence's leftover punctuation", () => {
    const rows = [HEAD, row("A.", "Working capital; and", "750.00", "N.A"), row("B.", "A new plant;", "190.00", "NA"), row(null, "Sub-Total (A+B)", "940.00"), row("C.", "General corporate purposes", "342.90"), row(null, "Total", "1,282.90")];
    expect(parseMoney([table(rows)]).uses.map((u) => [u.label, u.amount])).toEqual([["Working capital", 75_000_000], ["A new plant", 19_000_000], ["General corporate purposes", 34_290_000]]);
    expect(parseMoney([table(USES.map((r) => (r[0][2] === "2." ? [...row("2.", "Funding working capital", "1,000.00").slice(0, 2), [340, 380, "N.A"], [380, 440, "1,000.00"]] as TableCell[] : r)))]).uses[1].label).toBe("Funding working capital");
  });
  it("takes the amount that is spread over the years beside it, and only when it is their sum", () => {
    const head: TableCell[][] = [[[50, 80, "Sr."], [80, 380, "Particulars"], [380, 440, "Total estimated amount (₹ in lakhs)"], [440, 560, "Estimated utilization of Net Proceeds"]], [[440, 500, "Fiscal 2027"], [500, 560, "Fiscal 2028"]]];
    const spread = (first: string) => [...head, row("1.", "Securing guarantees", first, "9,000.00", "6,500.00"), row("2.", "General corporate purposes", "4,226.83", "4,226.83", "-"), row(null, "Total", "19,726.83", "13,226.83", "6,500.00")];
    expect(parseMoney([table(spread("15,500.00"))]).uses.map((u) => u.amount)).toEqual([1_550_000_000, 422_683_000]);
    expect(parseMoney([table(spread("15,600.00"))]).uses).toEqual([]);
  });
  it("needs more than one purpose with money in it", () => {
    const spent = [HEAD, row("1.", "Repaying borrowings", "NA"), row("2.", "A new plant", "85.08"), row("3.", "General corporate purposes", "NA"), row(null, "Net Proceeds", "85.08")];
    expect(parseMoney([table(spent)]).uses).toEqual([]);
  });
  it("puts back a word that shading cut off the first line of a purpose", () => {
    const split = USES.flatMap((r) => (r[0][2] === "2." ? [row("2.", "Repaying a portion of certain", "1,000.00"), [[80, 355, "borrowings availed by\nCompany"], [355, 380, "our"]] as TableCell[]] : [r]));
    expect(parseMoney([table(split)]).uses[1].label).toBe("Repaying a portion of certain borrowings availed by our Company");
  });
  it("gives nothing when they do not add up, or a figure is not filled in yet", () => {
    const with2 = (amount: string) => [table(USES.map((r) => (r[0][2] === "2." ? row("2.", "Funding working capital requirement", amount) : r)))];
    expect(parseMoney(with2("1,900.00")).uses).toEqual([]);
    expect(parseMoney(with2("[●]")).uses).toEqual([]);
  });
  it("takes the unit from the line above the table, and gives nothing without one", () => {
    const bare = USES.map((r) => r.map(([l, t, text]): TableCell => [l, t, text.replace(/\n\(in.*/, "")]));
    expect(parseMoney([table(bare, { above: "the following objects: (₹ in million)" })]).uses[1].amount).toBe(1_000_000_000);
    expect(parseMoney([table(bare)]).uses).toEqual([]);
  });
  it("leaves out the lettered parts of a purpose that has its own amount, and keeps those of one that has none", () => {
    const parts = (whole: string[]) => [
      HEAD, row("1.", "Capital expenditure for two projects", ...whole), row(null, "Of which:"), row("a.", "Lakeside project", "85.00"), row("b.", "Hill project", "543.00"),
      row("2.", "General corporate purposes", "72.00"), row(null, "Total", "700.00"),
    ];
    expect(parseMoney([table(parts(["628.00"]))]).uses.map((u) => u.label)).toEqual(["Capital expenditure for two projects", "General corporate purposes"]);
    expect(parseMoney([table(parts([]))]).uses.map((u) => u.label)).toEqual(["Lakeside project", "Hill project", "General corporate purposes"]);
  });
  it("does not take the sum that leads from gross to net proceeds for a list of purposes", () => {
    const net = [HEAD, row("1.", "Gross Proceeds of the Issue", "17,000.00"), row("2.", "Less: general corporate purposes and expenses", "801.64"), row(null, "Net Proceeds", "16,198.36")];
    expect(parseMoney([table(net)]).uses).toEqual([]);
  });
  it("reads the column paid from the net proceeds where a table also has the total cost and the years", () => {
    const rows = [
      [[50, 80, "S. No."], [80, 380, "Particulars"], [380, 440, "Total estimated cost (in ₹ million)"], [440, 500, "Amount to be funded from the Net Proceeds"], [500, 560, "Fiscal 2027"], [560, 620, "Fiscal 2028"]] as TableCell[],
      row("1.", "New plant", "900", "500", "300", "200"), row("2.", "General corporate purposes", "100", "100", "50", "50"), row(null, "Total", "1,000", "600", "350", "250"),
    ];
    expect(parseMoney([table(rows)]).uses.map((u) => u.amount)).toEqual([500_000_000, 100_000_000]);
  });
  it("adds a wrapped line to its purpose and leaves the listed parts of one out", () => {
    const rows = [HEAD, row("1.", "Repayment of loans taken by", "10.00"), row(null, "the company"), row(null, "(a) loans from a bank; and"), row("2.", "General corporate purposes(1)", "Upto 5.00"), row(null, "Total(1)", "15.00")];
    expect(parseMoney([table(rows)]).uses).toEqual([{ label: "Repayment of loans taken by the company", amount: 1_000_000 }, { label: "General corporate purposes", amount: 500_000 }]);
  });
  it("carries a table on over the page", () => {
    const next = table(USES.slice(2), { page: 111 });
    expect(parseMoney([table(USES.slice(0, 2)), next]).uses).toHaveLength(3);
  });
});

describe("what the issue costs", () => {
  const COSTS = [
    [[80, 380, "Activity"], [380, 440, "Estimated amount (₹ in million)"], [440, 500, "As a % of total estimated Issue expenses"], [500, 560, "As a % of Issue size"]] as TableCell[],
    row("(i)", "BRLMs’ fees and commissions (including underwriting commission)", "60.00", "60.00", "3.00"),
    row("(ii)", "Fees payable to the Registrar to the Issue", "10.00", "10.00", "0.50"),
    row(null, "Others"),
    row(null, "a. Printing and stationery", "30.00", "30.00%", "1.50"),
    row(null, "Total estimated Issue expenses", "100.00", "100.00%", "5.00"),
  ];
  it("reads each cost and never a percentage", () => {
    expect(parseMoney([table(COSTS)]).expenses).toEqual([
      { label: "BRLMs’ fees and commissions (including underwriting commission)", amount: 60_000_000 },
      { label: "Fees payable to the Registrar to the Issue", amount: 10_000_000 },
      { label: "Printing and stationery", amount: 30_000_000 },
    ]);
  });
  it("reads only the tables found for it", () => {
    expect(parseMoney([table(COSTS, { kind: undefined })])).toEqual({ uses: [], expenses: [] });
  });
});
