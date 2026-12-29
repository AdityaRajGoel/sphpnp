import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ReportFigures } from "@/components/unlisted/ReportFigures";
import type { AnnualFacts } from "@/lib/annual-report";
import { cleanUnlistedReport } from "../../supabase/functions/_shared/annual-report-clean";

const CR = 1e7;
const report = (over: Partial<AnnualFacts> = {}): AnnualFacts => ({ fiscal_year: 2026, document_url: "https://www.sample.example/ar-2026.pdf", foreign_exchange: null, regions: null, customers: null, research: null, ...over });

describe("an unlisted company's annual report on its page", () => {
  it("shows foreign exchange, large customers and research, with the report itself", () => {
    render(<ReportFigures report={report({ foreign_exchange: { earned: [282 * CR, null], spent: [16 * CR, null] }, customers: { count: 4, said: null }, research: [20 * CR, 21 * CR] })} />);
    expect(screen.getByRole("heading", { name: "From its annual report" })).toBeInTheDocument();
    expect(screen.getByText("Earned").parentElement).toHaveTextContent("₹282");
    expect(screen.getByText("4 customers")).toBeInTheDocument();
    expect(screen.getByText("Spent on research and development, FY26").parentElement).toHaveTextContent("₹20");
    expect(screen.getByRole("link", { name: "FY26 annual report" })).toHaveAttribute("href", "https://www.sample.example/ar-2026.pdf");
  });
  it("is left out when the report gave no figures", () => {
    expect(render(<ReportFigures report={report()} />).container).toBeEmptyDOMElement();
    expect(render(<ReportFigures report={null} />).container).toBeEmptyDOMElement();
  });
});

describe("storing it", () => {
  const posted = (over: object = {}) => cleanUnlistedReport({ slug: "sample-works", fiscal_year: 2026, url: "https://www.sample.example/files/Annual%20Report.pdf", foreign: { earned: [5, null], spent: null }, ...over });
  it("keeps the facts and the address", () => { expect(posted()).toEqual({ slug: "sample-works", fiscal_year: 2026, url: "https://www.sample.example/files/Annual%20Report.pdf", foreign: { earned: [5, null], spent: null }, regions: null, customers: null, research: null }); });
  it.each([{ slug: "../x" }, { fiscal_year: 1999 }, { url: "http://www.sample.example/a.pdf" }, { url: "javascript:alert(1)" }, { url: "https://user@sample.example/a.pdf" }, { url: "https://sample.example/a\"b.pdf" }])("refuses %j", (over) => { expect(posted(over)).toBeNull(); });
});
