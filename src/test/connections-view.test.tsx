import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { findCompanies } from "@/components/connections/CompanySearch";
import ConnectionsDiagram from "@/components/connections/ConnectionsDiagram";
import ConnectionsList from "@/components/connections/ConnectionsList";
import ConnectionsLink from "@/components/links/ConnectionsLink";
import { nameIndex, type Connection } from "@/lib/connections";

const entry: Connection = { key: "TATASTEEL", name: "Tata Steel", symbol: "TATASTEEL", href: "/stock/TATASTEEL", section: "dealings", facts: [{ type: "dealing", text: "Dealings.", source: null }] };

describe("connections views", () => {
  it("walks from company to company and keeps the share page one step away", () => {
    render(<MemoryRouter><ConnectionsList entries={[entry]} trail={["TATAPOWER"]} /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "Tata Steel" }).getAttribute("href")).toBe("/connections?c=TATASTEEL&via=TATAPOWER");
    expect(screen.getByRole("link", { name: "Share page" }).getAttribute("href")).toBe("/stock/TATASTEEL");
  });

  it("draws linked companies as links and describes the picture", () => {
    const { container } = render(<MemoryRouter><ConnectionsDiagram name="Tata Power Company" entries={[entry]} trail={["TATAPOWER"]} /></MemoryRouter>);
    expect(container.querySelector("svg a")?.getAttribute("href")).toBe("/connections?c=TATASTEEL&via=TATAPOWER");
    expect(container.querySelector("desc")?.textContent).toContain("listed in full below");
  });

  it("links a share to its connections", () => {
    render(<MemoryRouter><ConnectionsLink symbol="M&M" name="Mahindra" /></MemoryRouter>);
    expect(screen.getByRole("link").getAttribute("href")).toBe("/connections?c=M%26M");
  });

  it("finds a company by symbol first", () => {
    const names = nameIndex([{ symbol: "TATAPOWER", name: "Tata Power Company Limited" }, { symbol: "ABC", name: "Tatapower Traders Limited" }]);
    expect(findCompanies(names, "tatapower").map((c) => c.symbol)).toEqual(["TATAPOWER", "ABC"]);
    expect(findCompanies(names, "t")).toEqual([]);
  });
});
