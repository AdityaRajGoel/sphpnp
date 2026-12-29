import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import SalesBreakdown from "@/components/world/SalesBreakdown";
import { salesFit, type SalesSplit } from "@/lib/sec-company";
import { REMAINDER } from "../../supabase/functions/_shared/sec-sales";

const B = 1e9;
const SPLIT: SalesSplit = {
  end: "2026-09-26", currency: "USD", total: 200 * B, before: 160 * B,
  product: [{ name: "Phones", value: 130 * B, before: 100 * B }, { name: "Watches", value: 71 * B, before: null }, { name: REMAINDER, value: -1 * B, before: 2 * B }],
  region: [{ name: "United States", value: 150 * B, before: 120 * B }, { name: "Other countries", value: 50 * B, before: 40 * B }],
};
const cells = (table: HTMLElement, row: number) => within(within(table).getAllByRole("row")[row]).getAllByRole("cell").map((c) => c.textContent);

describe("where a company's sales come from", () => {
  it("shows each way the company splits its sales, with share and change", () => {
    render(<SalesBreakdown name="Acme" sales={SPLIT} />);
    const table = screen.getByRole("table", { name: /By product or service/ });
    expect(within(table).getAllByRole("rowheader").map((h) => h.textContent)).toEqual(["Phones", "Watches", REMAINDER]);
    expect(cells(table, 1)).toEqual(["130.0", "65.0%", "+30.0%"]);
    expect(cells(table, 2)).toEqual(["71.0", "35.5%", "—"]);
    // A share or a growth rate of an adjustment means nothing.
    expect(cells(table, 3)).toEqual(["−1.0", "—", "—"]);
    expect(screen.getByRole("table", { name: /By country or region/ })).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: /By business segment/ })).toBeNull();
  });

  it("names the largest business when the report only says products and services, and keeps names in English", () => {
    const products = [{ name: "Sales of products", value: 180 * B, before: null }, { name: "Services", value: 20 * B, before: null }], segment = [{ name: "Automotive", value: 170 * B, before: null }, { name: "Finance", value: 30 * B, before: null }];
    const { rerender } = render(<SalesBreakdown name="Acme" sales={{ ...SPLIT, product: products, segment }} />);
    expect(figure(/^Largest part$/)).toHaveTextContent(/Automotive.*85\.0% of sales/);
    expect(screen.getByRole("rowheader", { name: "Finance" }).querySelector("[translate=no]")).not.toBeNull();
    expect(screen.getByRole("rowheader", { name: "United States" }).querySelector("[translate=no]")).toBeNull();
    rerender(<SalesBreakdown name="Acme" sales={{ ...SPLIT, product: products }} />);
    expect(figure(/^Largest part$/)).toHaveTextContent(/Sales of products/);
  });

  const figure = (label: RegExp) => screen.getByText(label).closest("div")!;

  it("leads with the year's sales, the largest part and the largest market, in the report's own currency", () => {
    const { unmount } = render(<SalesBreakdown name="Acme" sales={SPLIT} />);
    expect(figure(/^Sales in the year to Sept? 2026$/)).toHaveTextContent(/200\.0 billion US dollars.*\+25\.0% on the year before/);
    expect(figure(/^Largest part$/)).toHaveTextContent(/Phones.*65\.0% of sales/);
    expect(figure(/^Largest market$/)).toHaveTextContent(/United States.*75\.0% of sales/);
    expect(screen.getByText(/Amounts in billion US dollars/)).toBeInTheDocument();
    unmount();
    render(<SalesBreakdown name="Acme" sales={{ ...SPLIT, currency: "JPY", before: null, product: undefined }} />);
    expect(figure(/^Sales in the year to/)).toHaveTextContent(/200\.0 billion yen$/);
    expect(screen.queryByText("Largest part")).toBeNull();
  });

  const accounts = (revenue: number | null, end = "2026-09-30", currency = "USD") => ({ currency, annual: [{ end: "2025-09-30", revenue: 1 }, { end, revenue }] });

  it("is checked against the revenue in the accounts for the same year", () => {
    expect(salesFit(SPLIT, accounts(196 * B))).toEqual({ isShown: true, revenue: null });
    expect(salesFit(SPLIT, accounts(150 * B))).toEqual({ isShown: true, revenue: 150 * B });
    // MetLife's report splits 3% of its revenue: those shares say nothing about the company.
    expect(salesFit(SPLIT, accounts(6_000 * B))).toEqual({ isShown: false, revenue: 6_000 * B });
    // Nothing to compare with: another year, another currency, no figure, no accounts.
    for (const other of [accounts(6_000 * B, "2025-12-31"), accounts(6_000 * B, "2026-09-30", "EUR"), accounts(null), accounts(0), null]) {
      expect(salesFit(SPLIT, other)).toEqual({ isShown: true, revenue: null });
    }
  });

  it("says so when its total is not the revenue in the accounts", () => {
    const { rerender } = render(<SalesBreakdown name="Acme" sales={SPLIT} revenue={150 * B} />);
    expect(screen.getByText("These parts add up to 200.0. The accounts below show 150.0 as revenue for the same year.")).toBeInTheDocument();
    rerender(<SalesBreakdown name="Acme" sales={SPLIT} revenue={null} />);
    expect(screen.queryByText(/The accounts below show/)).toBeNull();
  });

  it("does not call a leftover group of countries a market", () => {
    const region = ["Other countries", "Rest of world", "All other countries", "International", "Non-US", "Foreign countries"].map((name, i) => ({ name, value: (50 - i) * B, before: null }));
    render(<SalesBreakdown name="Acme" sales={{ ...SPLIT, product: undefined, region: [...region, { name: "Japan", value: 5 * B, before: null }] }} />);
    expect(figure(/^Largest market$/)).toHaveTextContent(/Japan.*2\.5% of sales/);
  });
});
