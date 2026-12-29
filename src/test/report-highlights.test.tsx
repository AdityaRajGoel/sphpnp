import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ReportHighlights from "@/components/world/ReportHighlights";
import type { ReportFacts } from "@/lib/sec-company";

const facts: ReportFacts = {
  research: { value: 8_091_000_000, before: 6_456_000_000 }, buybacks: null,
  end: "2025-12-31", currency: "USD", contracted: { value: 72_400_000_000, before: 63_400_000_000 }, tax: { value: 18.7, before: 21.3 },
  customers: [{ name: "Sample Stores, Inc.", share: 25, before: 23 }, { name: "Customer B", share: 13, before: null }], debt: [1_822_000_000, 4_817_000_000, 0, 2_955_000_000, 3_411_000_000, null],
};
const show = (over: Partial<ReportFacts> = {}) => render(<ReportHighlights name="Example Co" facts={{ ...facts, ...over }} />);

describe("what a US yearly report says beyond its accounts, on the page", () => {
  it("leads with orders in hand, the largest customer, debt due soon and tax", () => {
    show();
    const figures = screen.getByLabelText("From the yearly report of Example Co");
    expect(figures).toHaveTextContent("Work contracted, not yet done72.4 billion US dollars+14.2% in a year");
    expect(figures).toHaveTextContent("Largest customer25% of salesSample Stores, Inc.");
    expect(figures).toHaveTextContent("Debt due within a year1,822 million US dollars");
    expect(figures).toHaveTextContent("Tax as a share of profit18.7%21.3% the year before");
  });
  it("says when the report has no figure for the later years", () => {
    show({});
    expect(screen.getByText("It gives no figure for debt due after the years shown.")).toBeInTheDocument();
  });
  it("gives research and its own shares, each with its change", () => {
    show({ buybacks: { value: 862_000_000, before: null } });
    const figures = screen.getByLabelText("From the yearly report of Example Co");
    expect(figures).toHaveTextContent("Spent on research8,091 million US dollars+25.3% in a year");
    expect(figures).toHaveTextContent("Spent on its own shares862 million US dollars");
  });
  it("leaves out a change that only says there was next to nothing before", () => {
    show({ buybacks: { value: 5_950_000_000, before: 500_000_000 } });
    expect(screen.getByText("Spent on its own shares").parentElement).toHaveTextContent(/dollars$/);
  });
  it("does not call four customers the largest one", () => {
    show({ customers: [{ name: "Four customers", share: 61, before: 54 }, { name: "Customer B", share: 12, before: null }] });
    const figures = screen.getByLabelText("From the yearly report of Example Co");
    expect(figures).toHaveTextContent("Largest customer12% of salesCustomer B");
    expect(screen.getByRole("row", { name: /Four customers/ })).toHaveTextContent("61%54%");
  });
  it("lists the customers and the years in which the debt falls due", () => {
    show();
    expect(within(screen.getByRole("table", { name: /tenth of sales/ })).getAllByRole("row").map((r) => r.textContent)).toEqual(["CustomerShare of salesYear before", "Sample Stores, Inc.25%23%", "Customer B13%—"]);
    expect(within(screen.getByRole("table", { name: /debt falls due/ })).getAllByRole("rowheader").map((r) => r.textContent)).toEqual(["Within a year", "Year to Dec 2027", "Year to Dec 2028", "Year to Dec 2029", "Year to Dec 2030"]);
  });
  it("shows only what the report gives", () => {
    show({ customers: [], debt: null, contracted: null });
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByText(/without its name/)).toBeNull();
    expect(screen.getByText("Tax as a share of profit")).toBeInTheDocument();
  });
});
