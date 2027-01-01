import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { furthest, industryName, type IndustryMove } from "@/lib/industry-moves";

vi.mock("@/components/Header", () => ({ default: () => null }));
vi.mock("@/components/Footer", () => ({ default: () => null }));
vi.mock("@/components/StockTicker", () => ({ default: () => null }));
vi.mock("@/components/WhatsAppButton", () => ({ default: () => null }));
const move = (industry: string, change: number | null, companies = 10): IndustryMove => ({ industry, companies, rising: 4, trade_date: "2027-01-01", market_cap_cr: 1000, pe: 20, change_1d: 0.5, change_1w: 1, change_1m: change, change_3m: null, change_6m: 2, change_1y: 3 });
const rows = [move("Pharmaceuticals", 1.2, 120), move("E-Retail/ E-Commerce", -4), move("Rubber", 6.1), move("Hospital", null)];
vi.mock("@/lib/industry-moves", async (original) => ({
  ...(await original<typeof import("@/lib/industry-moves")>()), loadIndustryMoves: () => Promise.resolve(rows),
  loadIndustryCompanies: (name: string) => Promise.resolve(name === "Rubber" ? [{ symbol: "M&M", name: "Example Rubber", close: 1234.5, change_pct: 1, market_cap_cr: 5000, pe: null, high_52: null, low_52: null, trade_date: "2027-01-01", change_1m: -2, change_1y: null }] : []),
}));
import IndustriesPage from "@/pages/IndustriesPage";

const show = (path: string) => render(<HelmetProvider><QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[path]}><IndustriesPage /></MemoryRouter></QueryClientProvider></HelmetProvider>);

describe("industries", () => {
  it("finds the furthest each way, and nothing twice when there are few", () => {
    const { up, down } = furthest(rows, "1m", 2);
    expect([up.map((r) => r.industry), down.map((r) => r.industry)]).toEqual([["Rubber", "Pharmaceuticals"], ["E-Retail/ E-Commerce"]]);
    expect(furthest([], "1m")).toEqual({ up: [], down: [] });
  });
  it("mends the spacing of a name", () => expect(industryName("E-Retail/ E-Commerce")).toBe("E-Retail/E-Commerce"));
  it("lists every industry with a link to its companies", async () => {
    show("/markets/industries");
    const row = within(await screen.findByRole("table", { name: /Industries by market value/ })).getByRole("row", { name: /E-Retail/ });
    expect(within(row).getAllByRole("cell").map((c) => c.textContent)).toEqual(["10", "+0.5%", "+1.0%", "−4.0%", "—", "+2.0%", "+3.0%", "20.0"]);
    expect(within(row).getByRole("link")).toHaveAttribute("href", "/markets/industries?industry=E-Retail%2F%20E-Commerce#companies");
    expect(screen.queryByRole("heading", { name: /^Companies:/ })).toBeNull();
  });
  it("opens one industry's companies from the address, and says when there is none of that name", async () => {
    const first = show("/markets/industries?industry=Rubber");
    expect(await screen.findByRole("link", { name: "Example Rubber" })).toHaveAttribute("href", "/stock/M%26M");
    first.unmount();
    show("/markets/industries?industry=Nothing");
    expect(await screen.findByText(/no line of business with this name/)).toBeInTheDocument();
  });
});
