import { describe, expect, it } from "vitest";
import { parseTrade } from "../../supabase/functions/_shared/prospectus-trade";
import { periodOf } from "../../supabase/functions/_shared/prospectus-periods";
import type { PageTable, TableCell } from "../../supabase/functions/_shared/prospectus-cells";

// Shapes of real tables, with invented companies and figures.
const cells = (...list: [number, number, string][]): TableCell[] => list;
const EDGES = [150, 205, 258, 304, 349, 395, 440];
const line = (label: string, ...figures: string[]): TableCell[] => [[67, 150, label], ...figures.map((f, i): TableCell => [EDGES[i], EDGES[i + 1], f])];
const HEAD = [
  cells([67, 150, "Particulars"], [155, 252, "01.04.2025 -"], [258, 349, "2024-25"], [349, 440, "2023-24"]),
  cells([155, 252, "30.09.2025"]),
  cells([155, 200, "Amount"], [211, 252, "%"], [264, 299, "Amount"], [309, 344, "%"], [355, 390, "Amount"], [400, 435, "%"]),
];
const TOPS = [
  line("Top 1 Customer", "500.00", "10.00%", "800.00", "8.00%", "900.00", "10.00%"),
  line("Top 5 Customers", "2,000.00", "40.00%", "3,500.00", "35.00%", "3,600.00", "40.00%"),
  line("Top 10 Customers", "3,500.00", "70.00%", "6,000.00", "60.00%", "5,400.00", "60.00%"),
];
const table = (rows: TableCell[][], over: Partial<PageTable> = {}): PageTable => ({ page: 27, kind: "customers", above: "Our largest customers (₹ in lakhs)", rows, ...over });
const SLUG = "example-wires";
const customers = (rows: TableCell[][], over: Partial<PageTable> = {}) => parseTrade([table(rows, over)], SLUG).customers;

describe("the period a column of a prospectus is about", () => {
  it.each([
    ["Fiscal 2026", "2026-03-31", 12], ["FY 2025", "2025-03-31", 12], ["2024-25", "2025-03-31", 12], ["FY 2023-2024", "2024-03-31", 12], ["31-Mar-25", "2025-03-31", 12],
    ["March 31, 2024", "2024-03-31", 12], ["For the year ended 31st March 2023", "2023-03-31", 12], ["For the Six months period ended on September 30, 2025", "2025-09-30", 6],
    ["01.04.2025 - 30.09.2025", "2025-09-30", 6], ["Nine months period ended December 31, 2025", "2025-12-31", 9], ["June 30, 2026", "2026-06-30", 3], ["Three-month period ended June 30, 2026", "2026-06-30", 3],
    ["For the period/year ending Oct. 31, 2025", "2025-10-31", 7], ["March 2026", "2026-03-31", 12], ["Fiscal Year 2026", "2026-03-31", 12], ["Financial Years 2025", "2025-03-31", 12], ["Year ended December 31, 2025", "2025-12-31", 12], ["September’ 2025", "2025-09-30", 6],
  ])("%s", (text, end, months) => { expect(periodOf(text)).toEqual({ end, months }); });
  it.each(["Particulars", "Amount (₹ in lakhs)", "2031 units", "As on date", "% of revenue"])("is none for %s", (text) => { expect(periodOf(text)).toBeNull(); });
  it("is none when two periods stand over one column", () => { expect(periodOf("Fiscal 2025 Fiscal 2024")).toBeNull(); });
});

describe("how much of its sales a company gets from its largest customers", () => {
  it("reads each share under its own period", () => {
    expect(customers([...HEAD, ...TOPS])).toEqual({
      periods: [{ end: "2025-09-30", months: 6 }, { end: "2025-03-31", months: 12 }, { end: "2024-03-31", months: 12 }],
      top: [{ count: 1, shares: [10, 8, 10] }, { count: 5, shares: [40, 35, 40] }, { count: 10, shares: [70, 60, 60] }], named: [],
    });
  });
  it("reads a row of percentages under a row of amounts", () => {
    const head = [cells([67, 150, "Particulars"], [150, 258, "Fiscal 2026"], [258, 349, "Fiscal 2025"])];
    const wide = (label: string, a: string, b: string) => cells([67, 150, label], [150, 258, a], [258, 349, b]);
    expect(customers([...head, wide("Revenue from top 1 customer", "100.00", "200.00"), wide("Percentage from top 1 customer", "20.00%", "25.00%"),
      wide("Revenue from top 5 customers", "300.00", "400.00"), wide("Percentage of revenue from operations from top 5 customers", "60.00%", "50.00 %")])?.top)
      .toEqual([{ count: 1, shares: [20, 25] }, { count: 5, shares: [60, 50] }]);
  });
  it("adds up a list of customers given one by one, largest first", () => {
    const list = [30, 20, 10, 5, 4, 3].map((share, i) => line(`Customer ${i + 1}`, `${share * 50}.00`, `${share}.00%`, `${share * 100}.00`, `${share}.00%`));
    expect(customers([...HEAD.map((r) => r.filter((c) => c[0] < 349)), ...list])?.top).toEqual([{ count: 1, shares: [30, 30] }, { count: 5, shares: [69, 69] }]);
  });
  it("does not add up a list that is not in order of size", () => {
    const list = [30, 5, 10, 20, 4].map((share, i) => line(`Customer ${i + 1}`, `${share * 50}.00`, `${share}.00%`));
    expect(customers([...HEAD.map((r) => r.filter((c) => c[0] < 258)), ...list])).toBeNull();
  });
  it("leaves out a period in which an amount and its share do not fit the others", () => {
    const read = customers([...HEAD, TOPS[0], line("Top 5 Customers", "2,000.00", "14.00%", "3,500.00", "35.00%", "3,600.00", "40.00%"), TOPS[2]]);
    expect(read?.periods.map((p) => p.end)).toEqual(["2025-03-31", "2024-03-31"]);
    expect(read?.top[1]).toEqual({ count: 5, shares: [35, 40] });
  });
  it("takes a row that only says it is a percentage as the share of the row above", () => {
    const head = [cells([67, 150, "Particulars"], [150, 258, "Fiscal 2026"], [258, 349, "Fiscal 2025"])];
    const wide = (label: string, a: string, b: string) => cells([67, 150, label], [150, 258, a], [258, 349, b]);
    expect(customers([...head, wide("Top 1 Customer", "100.00", "200.00"), wide("% of revenue from operations", "20.00%", "25.00%"), wide("Top 5 Customers", "300.00", "400.00"), wide("% of revenue from operations", "60.00%", "50.00%")])?.top)
      .toEqual([{ count: 1, shares: [20, 25] }, { count: 5, shares: [60, 50] }]);
  });
  it("reads a label that runs on over the lines below its figures", () => {
    const wrapped = (first: string, rest: string[], ...figures: string[]) => [line(first, ...figures), ...rest.map((t) => cells([67, 150, t]))];
    expect(customers([...HEAD, ...wrapped("Business", ["with Top", "Single", "Customer"], "500.00", "10.00%", "800.00", "8.00%", "900.00", "10.00%"), ...wrapped("From", ["Top 5", "Customers"], "2,000.00", "40.00%", "3,500.00", "35.00%", "3,600.00", "40.00%")])?.top)
      .toEqual([{ count: 1, shares: [10, 8, 10] }, { count: 5, shares: [40, 35, 40] }]);
  });
  it("reads a table with the periods down its side", () => {
    const rows = [
      cells([150, 205, "Top 1"], [205, 258, "Percentage"], [258, 304, "Top 10"], [304, 349, "Percentage"]),
      cells([67, 150, "Period/ Fiscal"], [150, 205, "Customer (₹ million)"], [205, 258, "of revenue (%)"], [258, 304, "Customers (₹ million)"], [304, 349, "of revenue (%)"]),
      line("Three months", "500.00", "10.00", "3,500.00", "70.00"), cells([67, 150, "ended June 30,"]), cells([67, 150, "2026"]), line("2026", "800.00", "8.00", "6,000.00", "60.00"),
    ];
    expect(customers(rows)).toEqual({ periods: [{ end: "2026-06-30", months: 3 }, { end: "2026-03-31", months: 12 }], top: [{ count: 1, shares: [10, 8] }, { count: 10, shares: [70, 60] }], named: [] });
  });
  it("does not take the largest overseas customers for the largest customers", () => {
    const overseas = [line("Top 5 overseas customers", "900.00", "18.00%", "1,000.00", "10.00%", "900.00", "10.00%")];
    expect(customers([...HEAD, ...TOPS, ...overseas])?.top[1]).toEqual({ count: 5, shares: [40, 35, 40] });
  });
  it("gives a share the year of the amount before it when its own heading has none", () => {
    const head = [cells([67, 150, "Particulars"], [150, 205, "FY 2026"], [205, 258, "% of Revenue"], [258, 304, "FY 2025"], [304, 349, "% of Revenue"])];
    expect(customers([...head, line("Top 5 Customers", "2,000.00", "40.00%", "3,500.00", "35.00%")])?.top).toEqual([{ count: 5, shares: [40, 35] }]);
  });
  it("reads a list with a serial number in front", () => {
    const numbered = (n: number, amount: string, share: string) => cells([40, 66, `${n}.`], [67, 150, `Customer ${n}`], [150, 205, amount], [205, 258, share]);
    expect(customers([cells([40, 66, "Sr. No."], [67, 150, "Particulars"], [150, 258, "Fiscal 2026"]), cells([150, 205, "Amount"], [205, 258, "% of revenue"]), numbered(1, "500.00", "10.00"), numbered(2, "400.00", "8.00")])?.top).toEqual([{ count: 1, shares: [10] }]);
  });
  it("does not take a heading of years for a row of figures", () => {
    const head = [cells([67, 150, "Particulars"], [150, 349, "Fiscal"]), cells([150, 258, "2026"], [258, 349, "2025"]), cells([150, 205, "Revenue"], [205, 258, "Percentage"], [258, 304, "Revenue"], [304, 349, "Percentage"])];
    expect(customers([...head, line("Top 5 customers", "2,000.00", "40.00%", "3,500.00", "35.00%")])).toEqual({ periods: [{ end: "2026-03-31", months: 12 }, { end: "2025-03-31", months: 12 }], top: [{ count: 5, shares: [40, 35] }], named: [] });
  });
  it("reads two periods set side by side, each with its own names", () => {
    const head = [cells([67, 258, "Fiscal 2026"], [260, 449, "Fiscal 2025"]), cells([67, 150, "Customer"], [150, 205, "Sales"], [205, 258, "% of sales"], [260, 340, "Customer"], [340, 395, "Sales"], [395, 449, "% of sales"])];
    const two = (a: string, b: string, c: string, d: string, e: string, f: string) => cells([67, 150, a], [150, 205, b], [205, 258, c], [260, 340, d], [340, 395, e], [395, 449, f]);
    expect(customers([...head, two("Sample Motors Limited", "500.00", "10.00%", "Model Power Ltd", "900.00", "9.00%"), two("Model Power Ltd", "400.00", "8.00%", "Sample Motors Limited", "800.00", "8.00%")])?.named)
      .toEqual([{ name: "Sample Motors Limited", shares: [10, 8] }, { name: "Model Power Ltd", shares: [8, 9] }]);
  });
  it("takes a list numbered Top 1, Top 2, Top 3 for the single customers it holds", () => {
    const list = [20, 10, 8, 4, 2].map((share, i) => line(`Top ${i + 1} Customer`, `${share * 50}.00`, `${share}.00%`));
    expect(customers([...HEAD.map((r) => r.filter((c) => c[0] < 258)), ...list])?.top).toEqual([{ count: 1, shares: [20] }, { count: 5, shares: [44] }]);
  });
  it("does not take a share of the order book or of receivables for a share of sales", () => {
    expect(customers([...HEAD, ...TOPS], { above: "as a percentage of our total Order Book" })).toBeNull();
    expect(customers([...HEAD, ...TOPS], { above: "as a percentage of trade receivables" })).toBeNull();
  });
  it("needs more than the end of a company's name", () => {
    expect(customers([...HEAD, line("Private Limited", "500.00", "10.00%", "800.00", "8.00%", "900.00", "10.00%"), ...TOPS])?.named).toEqual([]);
  });
  it("keeps a table that says standalone when no other says consolidated", () => {
    expect(customers([...HEAD, ...TOPS], { above: "(Standalone basis)" })?.top).toHaveLength(3);
  });
  it("reads on over the page under the headings of the page before", () => {
    const pages = [table([...HEAD, TOPS[0]], { page: 27 }), table([TOPS[1], TOPS[2]], { page: 28, above: "" })];
    expect(parseTrade(pages, SLUG).customers?.top.map((t) => t.shares)).toEqual([[10, 8, 10], [40, 35, 40], [70, 60, 60]]);
  });
  it("prefers the figures of the whole group to those of the company alone", () => {
    const alone = [line("Top 1 Customer", "500.00", "12.00%", "800.00", "9.00%", "900.00", "12.00%")];
    const both = parseTrade([table([...HEAD, ...TOPS], { above: "On the basis of consolidated statements" }), table([...HEAD, ...alone], { above: "On the basis of standalone statements" })], SLUG);
    expect(both.customers?.top[0].shares).toEqual([10, 8, 10]);
  });
  it("takes the one period named over a list that has none in its headings", () => {
    const head = [cells([67, 150, "Name of customer"], [150, 205, "Amount"], [205, 258, "% of revenue"])];
    expect(customers([...head, line("Customer 1", "500.00", "10.00%"), line("Customer 2", "400.00", "8.00%")], { above: "Our customers for the year ended March 31, 2026" }))
      .toEqual({ periods: [{ end: "2026-03-31", months: 12 }], top: [{ count: 1, shares: [10] }], named: [] });
  });
  it("is left out when ten customers come to less than five", () => {
    const only = (rows: TableCell[][]) => rows.map((r) => r.filter((c) => !/^[\d,]+\.\d\d$|Amount/.test(c[2])));
    expect(customers(only([...HEAD, ...TOPS]))?.top).toHaveLength(3);
    expect(customers(only([...HEAD, TOPS[0], line("Top 5 Customers", "1", "72.00%", "1", "35.00%", "1", "40.00%"), TOPS[2]]))).toBeNull();
  });
  it("is left out when two tables of one document differ", () => {
    const other = [...HEAD, line("Top 5 Customers", "2,500.00", "50.00%", "3,000.00", "30.00%", "3,600.00", "40.00%"), line("Top 10 Customers", "3,500.00", "70.00%", "6,000.00", "60.00%", "5,400.00", "60.00%")];
    expect(parseTrade([table([...HEAD, ...TOPS]), table(other, { page: 200 })], SLUG).customers).toBeNull();
  });
  it("does not take a range of customers for a count", () => {
    expect(customers([...HEAD, TOPS[0], line("Top 5 to 10 Customers", "1,500.00", "30.00%", "2,500.00", "25.00%", "1,800.00", "20.00%")])?.top.map((t) => t.count)).toEqual([1]);
  });
  it("names the customers that are companies, and nobody else", () => {
    const named = [line("Sample Motors Limited*", "500.00", "10.00%", "800.00", "8.00%", "900.00", "10.00%"), line("Rakesh Verma", "450.00", "9.00%", "700.00", "7.00%", "810.00", "9.00%"), line("Model Power Ltd", "400.00", "8.00%", "600.00", "6.00%", "720.00", "8.00%")];
    expect(customers([...HEAD, ...named, ...TOPS])?.named).toEqual([{ name: "Sample Motors Limited", shares: [10, 8, 10] }, { name: "Model Power Ltd", shares: [8, 6, 8] }]);
  });
  it("leaves the words around a name out", () => {
    expect(customers([...HEAD, line("Revenue from Sample Mines Limited and its subsidiaries", "500.00", "10.00%", "800.00", "8.00%", "900.00", "10.00%")])?.named[0].name).toBe("Sample Mines Limited");
  });
  const nameOf = (label: string) => customers([...HEAD, line(label, "500.00", "10.00%", "800.00", "8.00%", "900.00", "10.00%")])?.named.map((n) => n.name);
  it.each([
    ["Sample Motors Limited Indian 2W and 3W automotive sector", "Sample Motors Limited"], ["NA NA NA Model Power Limited", "Model Power Limited"], ["Sample Cards Private Limited Yes", "Sample Cards Private Limited"],
    ["Royal Sample (a unit of Model Motors Limited) Indian 2W sector", "Royal Sample (a unit of Model Motors Limited)"], ["Sample & Sample Limited – Tractor Division", "Sample & Sample Limited – Tractor Division"],
    ["State Power Distribution Corporation Limited", "State Power Distribution Corporation Limited"], ["Sample Gear, Inc.", "Sample Gear, Inc."],
  ])("reads %s as a name", (printed, name) => { expect(nameOf(printed)).toEqual([name]); });
  it.each(["Customer 1 Pvt. – Infrastructure Development", "Supplier 3 Private Limited Company Yes", "Customer B Limited"])("does not take %s for a name", (printed) => { expect(nameOf(printed) ?? []).toEqual([]); });
  it("gives one row to a company spelled two ways", () => {
    const two = [[...line("Sample Fabrics Private Limited", "500.00", "10.00%")], [[67, 150, "Sample Fabrics Pvt. Ltd."], [304, 349, "8.00%"], [258, 304, "800.00"], [349, 395, "900.00"], [395, 440, "10.00%"]] as TableCell[]];
    expect(customers([...HEAD, ...two, ...TOPS])?.named).toEqual([{ name: "Sample Fabrics Private Limited", shares: [10, 8, 10] }]);
  });
  it("does not name the company itself or its auditor among them", () => {
    expect(customers([...HEAD, line("Example Wires Limited", "500.00", "10.00%", "800.00", "8.00%", "900.00", "10.00%"), ...TOPS])?.named).toEqual([]);
  });
});

describe("how much a company buys from its largest suppliers", () => {
  const suppliers = TOPS.map((r) => r.map((c, i): TableCell => (i ? c : [c[0], c[1], c[2].replace("Customer", "Supplier")])));
  it("keeps customers and suppliers of one table apart", () => {
    const both = parseTrade([table([...HEAD, ...TOPS, ...suppliers.slice(1)], { kind: "suppliers", above: "Top customers, and suppliers as a % of total purchases" })], SLUG);
    expect(both.customers?.top.map((t) => t.count)).toEqual([1, 5, 10]);
    expect(both.suppliers?.top.map((t) => t.count)).toEqual([5, 10]);
  });
  it("says what the share is a share of, and is left out when that is not purchases", () => {
    expect(parseTrade([table([...HEAD, ...suppliers], { kind: "suppliers", above: "as a percentage of total purchases" })], SLUG).suppliers?.top).toHaveLength(3);
    expect(parseTrade([table([...HEAD, ...suppliers], { kind: "suppliers", above: "as a percentage of total expenses" })], SLUG).suppliers).toBeNull();
  });
});
