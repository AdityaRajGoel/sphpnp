import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as activity from "@/lib/market-activity";
import * as market from "@/lib/market-data";
import MarketActivityPage from "@/pages/MarketActivityPage";

vi.mock("@/lib/market-activity", async (actual) => ({ ...(await actual<typeof activity>()), loadActivityDays: vi.fn(), loadActivityMonths: vi.fn(), loadBusiestDays: vi.fn() }));
vi.mock("@/lib/market-data", async (actual) => ({ ...(await actual<typeof market>()), breadthHistory: vi.fn() }));
vi.mock("@/components/Header", () => ({ default: () => null }));
vi.mock("@/components/Footer", () => ({ default: () => null }));
vi.mock("@/components/StockTicker", () => ({ default: () => null }));

vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

const days = Array.from({ length: 21 }, (_, i) => ({ trade_date: `2026-12-${String(31 - i).padStart(2, "0")}`, value_cr: i === 0 ? 150_000 : 100_000, trades: 40_000_000, market_cap_cr: 50_000_000 }));
const month = (m: string, daily: number) => ({ month: `${m}-01`, sessions: 20, value_cr: daily * 20, trades: 800_000_000, last_date: `${m}-28`, market_cap_cr: 50_000_000 });
const show = () => render(
  <HelmetProvider><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><MarketActivityPage /></MemoryRouter></QueryClientProvider></HelmetProvider>,
);

describe("/markets/activity", () => {
  beforeEach(() => {
    vi.mocked(activity.loadActivityDays).mockResolvedValue(days);
    vi.mocked(activity.loadActivityMonths).mockResolvedValue([month("2025-12", 100_000), month("2026-12", 125_000)]);
    vi.mocked(activity.loadBusiestDays).mockResolvedValue(days.slice(0, 1));
    vi.mocked(market.breadthHistory).mockResolvedValue([{ trade_date: "2026-12-31", advances: 1963, declines: 1000, unchanged: 34 }]);
  });

  it("sets the last session beside the twenty before it, and each day beside its risers and fallers", async () => {
    show();
    expect(await screen.findByText("+50%")).toBeInTheDocument();
    const table = await screen.findByRole("table", { name: /last 20 sessions/ });
    expect(within(table).getAllByRole("row")).toHaveLength(21);
    expect(await within(table).findByText("1,963")).toBeInTheDocument();
  });

  it("gives each year's change in daily value", async () => {
    show();
    const table = await screen.findByRole("table", { name: /by calendar year/ });
    expect(within(table).getByRole("row", { name: /2026/ })).toHaveTextContent("₹1,25,000 Cr+25%");
  });

  it("keeps the rest of the page when one block cannot be loaded", async () => {
    vi.mocked(activity.loadBusiestDays).mockImplementation(async () => { throw new Error("down"); });
    show();
    expect(await screen.findByText(/could not be loaded/)).toBeInTheDocument();
    expect(await screen.findByRole("table", { name: /by calendar year/ })).toBeInTheDocument();
  });
});
