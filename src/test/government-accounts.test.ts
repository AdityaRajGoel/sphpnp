import { describe, expect, it } from "vitest";
import { accountsMonths, accountsReport, budgetLines, mergeMonths, monthTables, settle, taxMonths } from "../../supabase/functions/_shared/government-accounts";
import { rolling, soFar, taxLines, wholeYears, yearBegan, yearName } from "@/lib/government-finances";

const NAMES = ["April", "May", "June", "July", "August", "September", "October", "November", "December", "January", "February", "March(Prov.)"];
/** A table as the accounts print it: the month and running total of this year, then of last year. */
const table = (title: string, now: number[], before: number[]) => {
  const running = (v: number[], i: number) => v.slice(0, i + 1).reduce((a, b) => a + b, 0);
  const pair = (v: number[], i: number) => (i < v.length ? `<td><p>${v[i]}</p></td><td>${running(v, i)}</td>` : "<td>&nbsp;</td><td></td>");
  return `<p>Monthly Trend</p><p>${title}</p><p>(refer to item</p><table><tr><td>Months</td><td>2026-27</td><td>2025-26</td></tr>${NAMES.map((n, i) => `<tr class=x><td>${n}</td>${pair(now, i)}${pair(before, i)}</tr>`).join("")}</table>`;
};
const year = (v: number) => Array<number>(12).fill(v);
const accounts = (now: number, before: number) => [
  table("TAX REVENUE (Net)", [now], year(before)), table("NON-TAX REVENUE", [10], year(10)), table("TOTAL RECEIPTS", [now + 15], year(before + 15)),
  table("REVENUE EXPENDITURE <b>INTEREST PAYMENTS</b>", [30], year(30)), table("CAPITAL EXPENDITURE", [20], year(20)),
  table("TOTAL EXPENDITURE", [now + 65], year(before + 65)), table("FISCAL DEFICIT", [50], year(50)), table("REVENUE DEFICIT", [35], year(35)),
].join("");
const taxes = (title = "CORPORATE TAX") => [["GROSS TAX REVENUE", 500], [title, 100], ["TAXES ON INCOME OTHER THAN CORPORATE TAX", 150], ["CUSTOMS", 40], ["UNION EXCISE DUTIES", 50], ["ASSIGNMENT TO STATES", 90], ["CENTRAL GOODS AND SERVICES TAX", 120], ["INTEGRATED GOODS AND SERVICE TAX", -20]]
  .map(([name, v]) => table(`Tax Revenue (Net) (${name})`, [Number(v) * 2], year(Number(v)))).join("");
const glance = (deficit: number, heading = "Budget Estimates") => `<p>${heading} 2026-2027</p><table>${[["Tax Revenue (Net)", 1000, 200], ["Non-Tax Revenue", 100, 10], ["Total Receipts", 1200, 215], ["of which Interest Payments", 400, 30], ["Capital Expenditure", 300, 20], ["Total Expenditure", 1800, 265], ["Fiscal Deficit", 600, deficit]]
  .map(([label, a, b], i) => `<tr><td>${i + 1}</td><td>${label}</td><td>${a}</td><td>${b}</td><td>20%</td><td>(18.5%)</td></tr>`).join("")}</table>`;

describe("reading the government's monthly accounts", () => {
  it("keeps a month when its running total was mistyped, and corrects it when the month was", () => {
    expect(settle([{ value: 100, running: 100 }, { value: 200, running: 390 }, { value: 50, running: 350 }])).toEqual([100, 200, 50]);
    expect(settle([{ value: 100, running: 100 }, { value: 1200, running: 300 }, { value: 50, running: 350 }])).toEqual([100, 200, 50]);
  });
  it("reads this year as far as it goes and the whole year before", () => {
    const tax = monthTables(table("TAX REVENUE (Net)", [7, 8], year(5)), 2026).get("TAXREVENUENET")!;
    expect(tax.size).toBe(14);
    expect([tax.get("2026-05-01"), tax.get("2026-03-01"), tax.get("2025-04-01")]).toEqual([8, 5, 5]);
  });
  it("gives each month its receipts, spending and deficit", () => {
    const months = accountsMonths(accounts(200, 100), 2026);
    expect(months).toHaveLength(13);
    expect(months[12]).toEqual({ period: "2026-04-01", tax: 200, nonTax: 10, received: 215, revenueSpent: 245, interest: 30, capital: 20, spent: 265, deficit: 50 });
  });
  it("refuses a page whose spending and receipts do not give its deficit, or that lacks a table", () => {
    expect(() => accountsMonths(accounts(200, 100).replace(/>50</g, ">950<"), 2026)).toThrow(/is not the deficit/);
    expect(() => accountsMonths(table("FISCAL DEFICIT", [1], year(1)), 2026)).toThrow(/no table/);
  });
  it("adds the kinds of GST up and takes either name for the company tax", () => {
    for (const name of ["CORPORATE TAX", "CORPORATION TAX"]) {
      expect(taxMonths(taxes(name), 2026)[12]).toEqual({ period: "2026-04-01", gross: 1000, corporate: 200, income: 300, trading: null, gst: 200, customs: 80, excise: 100, states: 180 });
    }
  });
  it("reads the Budget beside the amount so far, and knows a revised estimate", () => {
    expect(budgetLines(glance(50)).budget.find((b) => b.key === "deficit")).toEqual({ key: "deficit", year: 600, soFar: 50, before: 18.5 });
    expect([budgetLines(glance(50)).revised, budgetLines(glance(50, "Revised Estimates")).revised]).toEqual([false, true]);
  });
  it("makes a report only when the pages agree and no month is missing", () => {
    const [months, tax] = [accountsMonths(accounts(200, 100), 2026), taxMonths(taxes(), 2026)];
    expect(accountsReport(glance(50), months, tax).period).toBe("2026-04-01");
    expect(() => accountsReport(glance(500), months, tax)).toThrow(/deficit so far/);
    expect(() => accountsReport(glance(50), months.filter((m) => m.period !== "2025-09-01"), tax)).toThrow(/missing before 2025-10-01/);
    expect(() => accountsReport(glance(50), months, tax.slice(0, 5))).toThrow(/different months/);
  });
  it("lets a later page replace what an earlier one said", () => {
    expect(mergeMonths([{ period: "2026-04-01", v: 1 }, { period: "2026-03-01", v: 1 }], [{ period: "2026-04-01", v: 2 }])).toEqual([{ period: "2026-03-01", v: 1 }, { period: "2026-04-01", v: 2 }]);
  });
});

describe("what the accounts say", () => {
  const [months, tax] = [accountsMonths(accounts(200, 100), 2026), taxMonths(taxes(), 2026)];
  it("names financial years by the April they begin in", () => {
    expect([yearBegan("2026-03-01"), yearBegan("2026-04-01"), yearName(2099)]).toEqual([2025, 2026, "2099-00"]);
  });
  it("sets this year beside the same months of last year", () => {
    const { now, before } = soFar(months);
    expect([now.map((m) => m.period), before.map((m) => m.period)]).toEqual([["2026-04-01"], ["2025-04-01"]]);
  });
  it("ranks the taxes, and the small ones are what is left", () => {
    const lines = taxLines(tax);
    expect(lines[0]).toEqual({ key: "income", now: 300, before: 150, share: 30, change: 100 });
    expect(lines.at(-1)).toEqual({ key: "other", now: 120, before: 60, share: 12, change: 100 });
  });
  it("adds up twelve months at a time, and only whole years as years", () => {
    expect(rolling(months, ["deficit"])).toEqual([{ x: "2026-03-01", deficit: 600 }, { x: "2026-04-01", deficit: 600 }]);
    expect(wholeYears(months)).toEqual([{ year: "2025-26", received: 1380, spent: 1980, capital: 240, interest: 360, deficit: 600 }]);
  });
});
