import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import IpoTradeCard from "@/components/ipo/IpoTradeCard";
import IpoStaffCard from "@/components/ipo/IpoStaffCard";
import type { Ipo, IpoCompanyFacts } from "@/lib/ipo";
import { cleanReading, completeness } from "../../supabase/functions/_shared/prospectus";
import { tradeWithSymbols } from "../../supabase/functions/_shared/prospectus-trade";

const periods = [{ end: "2025-09-30", months: 6 }, { end: "2025-03-31", months: 12 }, { end: "2024-03-31", months: 12 }, { end: "2023-03-31", months: 12 }];
const customers = { periods, top: [{ count: 1, shares: [10.4, 8, 10, 1] }, { count: 10, shares: [70, 60, null, 2] }], named: [{ name: "Sample Motors Limited", symbol: "SAMPLE", shares: [10.4, 8, 10, 1] }, { name: "Old Buyer Limited", symbol: null, shares: [null, null, null, 9] }] };
const staff = { total: 152, on: "2025-12-15", departments: [{ name: "Production", count: 134 }, { name: "Finance", count: 18 }] };
const ipo = (over: Partial<IpoCompanyFacts>) => ({ slug: "example-wires", name: "Example Wires", company_facts: { cin: null, auditors: [], directors: [], cases: [], document_kind: "rhp", document_url: "https://nsearchives.nseindia.com/corporate/sample.pdf", document_date: "2026-12-04", ...over } }) as unknown as Ipo;
const show = (node: React.ReactNode) => render(<MemoryRouter>{node}</MemoryRouter>);

describe("who an IPO company sells to and buys from", () => {
  it("gives the share of its largest customers for up to three periods", () => {
    show(<IpoTradeCard ipo={ipo({ trade: { customers, suppliers: null } })} />);
    const table = screen.getByRole("table", { name: "Largest customers" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Share of sales", "6 months to Sept 2025", "Year to Mar 2025", "Year to Mar 2024"]);
    expect(within(table).getByRole("row", { name: /Largest 10 customers/ })).toHaveTextContent("Largest 10 customers70.0%60.0%—");
    expect(screen.queryByText("Largest suppliers")).toBeNull();
  });
  it("links a named customer that is listed, and leaves out one of an older year", () => {
    show(<IpoTradeCard ipo={ipo({ trade: { customers, suppliers: null } })} />);
    expect(screen.getByRole("link", { name: "Sample Motors Limited" })).toHaveAttribute("href", "/stock/SAMPLE");
    expect(screen.queryByText("Old Buyer Limited")).toBeNull();
    expect(screen.getByText("Only companies are named here, not partnerships or people.")).toBeInTheDocument();
  });
  it("explains a dash only where there is one", () => {
    const { unmount } = show(<IpoTradeCard ipo={ipo({ trade: { customers, suppliers: null } })} />);
    expect(screen.getByText("A dash means no figure is given.")).toBeInTheDocument();
    unmount();
    show(<IpoTradeCard ipo={ipo({ trade: { customers: { periods, top: [{ count: 1, shares: [10, 8, 9, 1] }], named: [] }, suppliers: null } })} />);
    expect(screen.queryByText("A dash means no figure is given.")).toBeNull();
    expect(screen.queryByText(/Only companies are named/)).toBeNull();
  });
  it("shows nothing without figures, or before the server sends any", () => {
    expect(show(<IpoTradeCard ipo={ipo({ trade: { customers: null, suppliers: null } })} />).container).toBeEmptyDOMElement();
    expect(show(<><IpoTradeCard ipo={ipo({})} /><IpoStaffCard ipo={ipo({})} /></>).container).toBeEmptyDOMElement();
  });
});

describe("who works for an IPO company", () => {
  it("gives the total, its date and each department", () => {
    show(<IpoStaffCard ipo={ipo({ staff })} />);
    expect(screen.getByText("152 employees").parentElement).toHaveTextContent("152 employees on 15 Dec 2025, by department.");
    expect(screen.getByRole("row", { name: /Production/ })).toHaveTextContent("Production13488%");
  });
});

describe("storing them", () => {
  const posted = (over: object) => cleanReading({ slug: "example-wires", document: { kind: "rhp", url: "https://nsearchives.nseindia.com/corporate/sample.pdf", date: "2026-12-18" }, ...over })!;
  it("checks every posted share again", () => {
    const side = { periods: periods.slice(0, 2), top: [{ count: 5, shares: [40, 35] }, { count: 10, shares: [140, 60] }, { count: 1, shares: [8] }], named: [{ name: "Sample <b>", shares: [1, 2] }, { name: "Sample Motors Limited", shares: [10, "8"], note: "x" }] };
    expect(posted({ trade: { customers: side, suppliers: "no" } }).trade).toEqual({ customers: { periods: periods.slice(0, 2), top: [{ count: 5, shares: [40, 35] }, { count: 10, shares: [null, 60] }], named: [{ name: "Sample Motors Limited", shares: [10, null] }] }, suppliers: null });
    expect(posted({}).trade).toEqual({ customers: null, suppliers: null });
  });
  it("takes the departments only when they come to the total", () => {
    expect(posted({ staff }).staff).toEqual(staff);
    expect(posted({ staff: { ...staff, total: 153 } }).staff).toBeNull();
    expect(completeness(posted({ staff, trade: { customers } }))).toBe(2);
  });
  it("links a named company that is listed", () => {
    const trade = tradeWithSymbols({ customers: { ...customers, named: [{ name: "Sample Motors Ltd", shares: [1, 2, 3, 4] }, { name: "Nobody Limited", shares: [1, 2, 3, 4] }] }, suppliers: null }, [{ symbol: "SAMPLE", name: "Sample Motors Limited" }]);
    expect(trade.customers?.named.map((n) => [n.name, n.symbol])).toEqual([["Sample Motors Limited", "SAMPLE"], ["Nobody Limited", null]]);
  });
});
