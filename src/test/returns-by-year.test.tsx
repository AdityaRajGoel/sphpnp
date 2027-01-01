import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as data from "@/lib/moves-together-data";
import { YEAR_ASSETS } from "@/lib/asset-returns";
import ReturnsByYearPage from "@/pages/ReturnsByYearPage";

vi.mock("@/lib/moves-together-data", async (actual) => ({ ...(await actual<typeof data>()), getSeries: vi.fn() }));
vi.mock("@/components/Header", () => ({ default: () => null }));
vi.mock("@/components/Footer", () => ({ default: () => null }));
vi.mock("@/components/StockTicker", () => ({ default: () => null }));

/** Two December closes and the months between: +10% in 2024, then `second` in 2025. */
const series = (second: number): data.Stored => {
  const levels = Array.from({ length: 25 }, (_, i) => (i <= 12 ? 100 + (i * 10) / 12 : 110 * (1 + (second * (i - 12)) / 12)));
  return { series: new Map(levels.map((v, i) => [i === 0 ? "2023-12" : `${2024 + Math.floor((i - 1) / 12)}-${String(((i - 1) % 12) + 1).padStart(2, "0")}`, v])), asOf: "2025-12-31" };
};
const show = () => render(
  <HelmetProvider><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><ReturnsByYearPage /></MemoryRouter></QueryClientProvider></HelmetProvider>,
);
const firstColumn = (table: HTMLElement) => within(table).getAllByRole("rowheader").map((h) => h.firstChild?.textContent);

describe("/markets/returns-by-year", () => {
  beforeEach(() => {
    vi.mocked(data.getSeries).mockResolvedValue(new Map(YEAR_ASSETS.slice(0, 7).map((a, i) => [a.symbol, series(i / 10 - 0.2)])));
  });

  it("sorts by the newest full year, and by another when it is selected", async () => {
    show();
    const table = await screen.findByRole("table", { name: /Change in rupees in each calendar year/ });
    expect(firstColumn(table).slice(0, 2)).toEqual(["US shares", "Silver"]);
    expect(within(table).getByRole("columnheader", { name: "2025" })).toHaveAttribute("aria-sort", "descending");
    fireEvent.click(within(table).getByRole("button", { name: "2024" }));
    expect(within(table).getByRole("columnheader", { name: "2024" })).toHaveAttribute("aria-sort", "descending");
    expect(within(table).getByRole("columnheader", { name: "2025" })).not.toHaveAttribute("aria-sort");
  });

  it("names the first and last asset of each year", async () => {
    show();
    const table = await screen.findByRole("table", { name: /rose most/ });
    expect(within(table).getByRole("row", { name: /2025/ })).toHaveTextContent("US shares +40.0%");
    expect(within(table).getByRole("row", { name: /2025/ })).toHaveTextContent("Large companies −20.0%");
  });

  it("says so when the figures cannot be loaded", async () => {
    vi.mocked(data.getSeries).mockRejectedValue(new Error("down"));
    show();
    expect((await screen.findAllByText(/could not be loaded/, {}, { timeout: 4000 })).length).toBeGreaterThan(0);
  });
});
