import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { MarketSalesView, MonthlySalesView } from "@/components/world/MonthlySales";
import type { CompanySales, SalesList } from "@/lib/market-reports";

const chips: CompanySales = {
  toDate: 5_047_523_834_000, toDateBefore: 3_474_050_704_000,
  months: [{ month: "2026-11-01", sales: 561_906_541_000, yearAgo: 343_613_802_000 }, { month: "2026-10-01", sales: 586_890_319_000, yearAgo: null }],
};
const show = (over: Partial<CompanySales> = {}) => render(<MemoryRouter><MonthlySalesView name="TSMC" sales={{ ...chips, ...over }} /></MemoryRouter>);

describe("a Taiwanese company's monthly sales", () => {
  it("sets the month beside the one before, the year before and the year so far", () => {
    show();
    const figures = screen.getByLabelText("Monthly sales of TSMC");
    expect(figures).toHaveTextContent("Sales in Nov 2026561.9 billion Taiwan dollars+63.5% in a year");
    expect(figures).toHaveTextContent("The month before586.9 billion Taiwan dollars−4.3% since then");
    expect(figures).toHaveTextContent("Jan to Nov 20265,047.5 billion Taiwan dollars+45.3% on the same months of 2025");
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("link", { name: "Open Government Data License" })).toHaveAttribute("href", "https://data.gov.tw/license");
  });
  it("lists the months once three are held, and says nothing of a year so far in January", () => {
    show({ months: [{ month: "2027-01-01", sales: 6e11, yearAgo: 4e11 }, { month: "2026-12-01", sales: 5e11, yearAgo: null }, ...chips.months] });
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1).map((r) => r.textContent);
    expect(rows[0]).toMatch(/^Jan 2027600.0400.0\+50.0%$/);
    expect(rows[1]).toMatch(/^Dec 2026500.0——$/);
    expect(screen.queryByText(/so far|Jan to/)).toBeNull();
  });
  it("gives no percentage where the year before had none", () => {
    show({ toDateBefore: null, months: [{ month: "2026-11-01", sales: -2e9, yearAgo: null }] });
    const figures = screen.getByLabelText("Monthly sales of TSMC");
    expect(figures).toHaveTextContent("−2,000 million Taiwan dollars");
    expect(figures).not.toHaveTextContent("%");
  });

  const list: SalesList = { month: "2026-11-01", companies: [
    { symbol: "2330.TW", name: "TSMC", slug: "tsmc", sales: 561.9e9, yearAgo: 343.6e9, toDate: 5047e9, toDateBefore: 3474e9 },
    { symbol: "2882.TW", name: "Cathay Financial", slug: "cathay-financial", sales: 15.3e9, yearAgo: null, toDate: 273.2e9, toDateBefore: 288.9e9 },
  ] };
  it("lists the market's companies by sales, each with its page", () => {
    render(<MemoryRouter><MarketSalesView list={list} /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Sales in Nov 2026" })).toBeInTheDocument();
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("TSMC561.9+63.5%+45.3%");
    expect(rows[1]).toHaveTextContent("Cathay Financial15.3—−5.4%");
    expect(within(rows[0]).getByRole("link", { name: "TSMC" })).toHaveAttribute("href", "/global-markets/taiwan/tsmc");
  });
});
