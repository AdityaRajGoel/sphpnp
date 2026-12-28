import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import MainBusinesses from "@/components/stock/MainBusinesses";
import LongTermGrowth from "@/components/stock/LongTermGrowth";
import { growthRows } from "@/lib/long-term-growth";
import type { Filed } from "@/lib/filing-facts";
import type { Sustainability } from "../../supabase/functions/_shared/filing-sustainability";

const filing = (products: Sustainability["products"]) =>
  ({ period_end: "2026-03-31", basis: null, source_url: null, filed_at: null, data: { products } as Sustainability }) as Filed<Sustainability>;
const growth = [
  { title: "Compounded Sales Growth", values: [{ period: "10 Years", pct: 15 }, { period: "5 Years", pct: 18 }, { period: "3 Years", pct: 6 }, { period: "TTM", pct: 20 }] },
  { title: "Stock Price CAGR", values: [{ period: "10 Years", pct: null }, { period: "5 Years", pct: 2 }, { period: "3 Years", pct: -2 }, { period: "1 Year", pct: -21 }] },
  { title: "Return on Equity", values: [{ period: "10 Years", pct: null }, { period: "Last Year", pct: null }] },
];

describe("MainBusinesses", () => {
  it("shows a company's only business, which the old list left out", () => {
    render(<MainBusinesses annual={null} filing={filing([{ name: "Computer Programming, Consultancy and Related Activities", pct: 100 }])} />);
    expect(screen.getByText("Computer Programming, Consultancy and Related Activities")).toBeInTheDocument();
    expect(screen.getByText("100% of turnover")).toBeInTheDocument();
  });
  it("puts the largest first and keeps one with no share given", () => {
    render(<MainBusinesses annual={null} filing={filing([{ name: "Small", pct: 10 }, { name: "Unknown", pct: null }, { name: "Large", pct: 65.22 }])} />);
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Large65.2% of turnover", "Small10% of turnover", "Unknown"]);
  });
  it("is absent without products", () => {
    const { container } = render(<MainBusinesses annual={null} filing={filing([])} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("growthRows", () => {
  it("reads each measure by period and drops one with no figures", () => {
    expect(growthRows(growth)).toEqual([
      { label: "Sales", years10: 15, years5: 18, years3: 6, latest: 20 },
      { label: "Share price", years10: null, years5: 2, years3: -2, latest: -21 },
    ]);
    expect(growthRows(undefined)).toEqual([]);
  });
});

describe("LongTermGrowth", () => {
  it("shows a dash for a period the company has no history for", () => {
    render(<LongTermGrowth growth={growth} asOf="2026-12-20T10:00:00Z" />);
    expect(screen.getByRole("row", { name: "Share price – 2% −2% −21%" })).toBeInTheDocument();
    expect(screen.getByText(/20 Dec 2026/)).toBeInTheDocument();
  });
});
