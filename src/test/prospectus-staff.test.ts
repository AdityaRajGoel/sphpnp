import { describe, expect, it } from "vitest";
import { parseStaff } from "../../supabase/functions/_shared/prospectus-staff";
import type { PageTable, TableCell } from "../../supabase/functions/_shared/prospectus-cells";

const EDGES = [50, 90, 300, 380, 460, 540];
/** null leaves a cell out, as an empty one is. */
const row = (...texts: (string | null)[]): TableCell[] => texts.flatMap((t, i): TableCell[] => (t === null ? [] : [[EDGES[i], EDGES[i + 1], t]]));
const table = (rows: TableCell[][], over: Partial<PageTable> = {}): PageTable => ({ page: 170, kind: "staff", above: "As of December 15, 2025, we had 152 permanent employees. The department wise split is set forth below:", rows, ...over });
const HEAD = row("Sr. No.", "Department", "Number of employees");
const BODY = [row("1.", "Accounts & Finance Department", "18"), row("2.", "Administration", "36"), row("3.", "Production*", "81"), row("4.", "Purchase", "17")];
const TOTAL = row(null, "Total", "152");

describe("who works for a company, from its prospectus", () => {
  it("reads the departments when they add up to the total", () => {
    expect(parseStaff([table([HEAD, ...BODY, TOTAL])])).toEqual({ total: 152, on: "2025-12-15", departments: [{ name: "Production", count: 81 }, { name: "Administration", count: 36 }, { name: "Accounts & Finance", count: 18 }, { name: "Purchase", count: 17 }] });
  });
  it("is nothing when they do not", () => {
    expect(parseStaff([table([HEAD, ...BODY, row(null, "Total", "153")])])).toBeNull();
  });
  it("is nothing without a printed total", () => { expect(parseStaff([table([HEAD, ...BODY])])).toBeNull(); });
  it("reads a table that runs on over the page", () => {
    expect(parseStaff([table([HEAD, ...BODY.slice(0, 2)]), table([...BODY.slice(2), TOTAL], { page: 171, above: "" })])?.total).toBe(152);
  });
  it("takes the column of totals where there are several", () => {
    const head = row(null, "Department", "Permanent", "Contract", "Total");
    const rows = [row(null, "Finance", "10", "-", "10"), row(null, "Production", "50", "40", "90"), row(null, "Sales", "20", "5", "25"), row(null, "Total", "80", "45", "125")];
    expect(parseStaff([table([head, ...rows])])?.total).toBe(125);
  });
  const PARTS = [row("1.", "Administration:"), row(null, "Management", "05"), row(null, "Accounts & Billing", "06"), row(null, "Human Resources", "08"), row(null, "Total (Administration)", "19")];
  const REST = [row("2.", "Manufacturing", "301"), row("3.", "Purchase & Stores", "08"), row(null, "Total", "328")];
  it("does not take one part's total for the whole company's", () => {
    expect(parseStaff([table([HEAD, ...PARTS])])).toBeNull();
    expect(parseStaff([table([HEAD, ...PARTS, ...REST])])).toMatchObject({ total: 328, departments: [{ name: "Manufacturing", count: 301 }, { name: "Human Resources" }, { name: "Purchase & Stores" }, { name: "Accounts & Billing" }, { name: "Management" }] });
    expect(parseStaff([table([HEAD, ...PARTS]), table(REST, { page: 171, above: "" })])?.total).toBe(328);
  });
  it("goes on to the grand total", () => {
    const more = [row(null, "Contract workers", "400"), row(null, "Grand total", "552")];
    expect(parseStaff([table([HEAD, ...BODY, TOTAL, ...more])])?.total).toBe(552);
    expect(parseStaff([table([HEAD, ...BODY, TOTAL]), table(more, { page: 171, above: "" })])?.total).toBe(552);
    expect(parseStaff([table([HEAD, ...BODY, TOTAL, row(null, "Contract workers", "400"), row(null, "Grand total", "600")])])).toBeNull();
    expect(parseStaff([table([HEAD, ...BODY, TOTAL]), table([row(null, "Office", "20"), row(null, "Grand total", "152")], { page: 171, above: "" })])?.total).toBe(152);
  });
  it("reads thousands with their comma", () => {
    expect(parseStaff([table([HEAD, row(null, "Operations", "1,349"), row(null, "Sales", "251"), row(null, "Management", "410"), row(null, "Total", "2,010")])])?.departments[0]).toEqual({ name: "Operations", count: 1349 });
  });
  it("does not take money, or a list of something else, for people", () => {
    expect(parseStaff([table([row("Sr. No.", "Department", "Salary (₹ in lakhs)"), ...BODY, TOTAL])])).toBeNull();
    expect(parseStaff([table([row("Sr. No.", "Machine", "Quantity"), row("1.", "Lathe", "3"), row("2.", "Press", "4"), row("3.", "Crane", "1"), row(null, "Total", "8")], { above: "Our plant has the machines below" })])).toBeNull();
  });
  it("does not store a list of people by name", () => {
    expect(parseStaff([table([row("Sr. No.", "Name of employee", "Years of service"), row("1.", "Rakesh Verma", "3"), row("2.", "Anita Rao", "4"), row("3.", "Vijay Shah", "5"), row(null, "Total", "12")])])).toBeNull();
  });
  it("gives no date when the document names none beside the table", () => { expect(parseStaff([table([HEAD, ...BODY, TOTAL], { above: "Our employees by department:" })])?.on).toBeNull(); });
});
