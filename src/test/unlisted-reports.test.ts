import { describe, expect, it } from "vitest";
import { latestAnnualReport, reportYear } from "../../supabase/functions/_shared/unlisted-reports";

const TODAY = "2026-12-29", PAGE = "https://www.sample.example/investors/";
const link = (href: string, text: string): string => `<a class="x" href="${href}"><span>${text}</span></a>`;
const latest = (...links: string[]) => latestAnnualReport(links.join("\n"), PAGE, TODAY);

describe("the year an annual report is for", () => {
  it.each([["Annual Report 2025-26", 2026], ["Annual Report FY.2024-2025", 2025], ["Annual Report FY- 26", 2026], ["20th-Annual-Report-25-26.pdf", 2026], ["63rd Annual Report, 2026", 2026], ["AR_FY2026", 2026]])("%s", (text, year) => {
    expect(reportYear(text, TODAY)).toBe(year);
  });
  it.each(["Annual Report", "Annual Report 2027-28", "Annual Report 1999", "report-1787572375.pdf"])("has none in %s", (text) => { expect(reportYear(text, TODAY)).toBeNull(); });
});

describe("the newest annual report on a company's own page", () => {
  it("takes the latest year, whatever the order", () => {
    expect(latest(link("/files/ar-2024.pdf", "Annual Report 2023-24"), link("/files/a%20b.pdf", "Annual Report 2025-26"), link("/files/ar-2025.pdf", "Annual Report 2024-25")))
      .toEqual({ url: "https://www.sample.example/files/a%20b.pdf", fiscal_year: 2026 });
  });
  it("does not call an old report the latest", () => {
    expect(latest(link("/files/ar.pdf", "Annual Report 2019-20"))).toBeNull();
    expect(latest(link("/files/ar.pdf", "Annual Report 2023-24"))?.fiscal_year).toBe(2024);
  });
  it("reads the file's name when the link only says download", () => {
    expect(latest(link("/wp-content/uploads/2026/09/Annual-Report_FY-2025-26.pdf", "Download"))?.fiscal_year).toBe(2026);
  });
  it("passes over other papers, other companies' reports and pages", () => {
    expect(latest(link("/a.pdf", "Annual Return 2025-26"), link("/b.pdf", "Notice of AGM and Annual Report 2025-26"), link("/c.pdf", "Subsidiary Annual Report 2025-26"), link("/annual-report-2025-26", "Annual Report 2025-26"), link("http://www.sample.example/d.pdf", "Annual Report 2025-26"))).toBeNull();
  });
});
