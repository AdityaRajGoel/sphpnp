import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import FactsTable, { type FactRow } from "@/components/world/FactsTable";
import Figures from "@/components/world/Figures";
import { StockName } from "@/components/world/StockLinks";
import { OilFigures } from "@/components/world/supply/Oil";
import type { OilSupply } from "@/lib/market-reports";

const rows: FactRow[] = [
  { key: "a", name: "Alpha", cells: ["10", "+1%"], values: [10, 1] },
  { key: "b", name: "Beta", cells: ["—", "+9%"], values: [null, 9] },
  { key: "c", name: "Gamma", cells: ["30", "−4%"], values: [30, -4] },
  { key: "in", name: "India", cells: ["5", "+2%"], values: [5, 2], marked: true },
];
const names = () => screen.getAllByRole("rowheader").map((c) => c.textContent);
const table = (over: Partial<Parameters<typeof FactsTable>[0]> = {}) => render(<FactsTable caption="Test figures" head="Country" columns={["Output", "In a year"]} rows={rows} {...over} />);

describe("the table of the deeper global pages", () => {
  it("keeps India's row in a shortened table, and shows every row on request", () => {
    table({ limit: 1 });
    expect(names()).toEqual(["Alpha", "India"]);
    fireEvent.click(screen.getByRole("button", { name: "Show all 4" }));
    expect(names()).toEqual(["Alpha", "Beta", "Gamma", "India"]);
  });
  it("sorts from the largest down with missing figures last, and back again on a second press", () => {
    table();
    fireEvent.click(screen.getByRole("button", { name: "Output" }));
    expect(names()).toEqual(["Gamma", "Alpha", "India", "Beta"]);
    expect(screen.getByRole("columnheader", { name: "Output" })).toHaveAttribute("aria-sort", "descending");
    fireEvent.click(screen.getByRole("button", { name: "Output" }));
    expect(names()).toEqual(["Alpha", "Beta", "Gamma", "India"]);
  });
  it("offers no sorting where the numbers behind the cells are not known", () => {
    table({ rows: rows.map(({ values: _values, ...r }) => r) });
    expect(within(screen.getByRole("table")).queryByRole("button")).toBeNull();
  });
  it("turns rows into cards on a phone when the columns are many or their cells are wide", () => {
    const { container, rerender } = table();
    expect(container.querySelector(".stack-table")).toBeNull();
    rerender(<FactsTable caption="Test figures" head="Country" columns={["Output", "In a year"]} rows={rows} stack />);
    expect(container.querySelector(".stack-table")).not.toBeNull();
  });
});

describe("a company in a filing", () => {
  const links = new Map([["GOOGL", { href: "/global-markets/us/alphabet-google", name: "Alphabet (Google)" }]]);
  const shown = (el: JSX.Element) => render(<MemoryRouter>{el}</MemoryRouter>).container.textContent;
  it("goes by our name for it and leads to its page", () => {
    expect(shown(<StockName name="Alphabet" symbol="GOOGL" links={links} />)).toBe("Alphabet (Google)GOOGL");
    expect(screen.getByRole("link")).toHaveAttribute("href", "/global-markets/us/alphabet-google");
  });
  it("says which class of share it is in place of the ticker of another class", () => {
    expect(shown(<StockName name="Alphabet" symbol="GOOGL" links={links} note="class C" />)).toBe("Alphabet (Google)class C");
  });
  it("keeps the name as filed when we have no page for it", () => {
    expect(shown(<StockName name="Icahn Enterprises" symbol="IEP" links={links} />)).toBe("Icahn EnterprisesIEP");
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("the figures above a report", () => {
  const oil: OilSupply = {
    month: "2026-08", updated: "2026-12-08", world: { now: 101.2, yearAgo: 107.9 }, producers: [], trend: [], consumers: null, outages: null,
    spare: { month: "2026-08", now: 0.01, yearAgo: 3.56 }, stocks: [],
  };
  it("says there is almost nothing spare instead of rounding it to 0.0", () => {
    render(<OilFigures oil={oil} />);
    expect(screen.getByText("Almost nothing")).toBeInTheDocument();
    expect(screen.queryByText(/^0\.0/)).toBeNull();
  });
  it("leaves out a figure without a value", () => {
    render(<Figures label="Test" figures={[{ label: "Known", value: "5" }, { label: "Unknown", value: null }, { label: "Dashed", value: "—" }]} />);
    expect(screen.getAllByRole("term").map((t) => t.textContent)).toEqual(["Known"]);
  });
});
