import { readFileSync } from "node:fs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import EarlyNumbers from "@/components/stock/EarlyNumbers";
import { getCompanyUpdates, getIndicators } from "@/lib/early-numbers";

vi.mock("@/components/economy/TrendChart", () => ({ default: () => null }));
vi.mock("@/lib/early-numbers", async (load) => ({ ...(await load<typeof import("@/lib/early-numbers")>()), getIndicators: vi.fn(), getCompanyUpdates: vi.fn() }));

const UPDATE = { news_id: "1", symbol: "MARUTI", subject: "Production Volume: November 2026", url: "https://www.bseindia.com/1.pdf", published_at: "2026-12-01T10:00:00Z" };
const show = (symbol: string) => render(
  <QueryClientProvider client={new QueryClient()}><MemoryRouter><EarlyNumbers symbol={symbol} name={symbol} statements={{}} /></MemoryRouter></QueryClientProvider>,
);

beforeEach(() => {
  vi.mocked(getIndicators).mockReset().mockResolvedValue([{ symbol: "LICI", metric: "life_premium", points: [["2026-10-01", 200, 160]] }]);
  vi.mocked(getCompanyUpdates).mockReset().mockResolvedValue([]);
});

it("shows a covered company's official figures", async () => {
  show("LICI");
  expect(await screen.findByRole("heading", { name: "October 2026" })).toBeInTheDocument();
  expect(screen.queryByText("Updates the company filed")).toBeNull();
});

it("shows only the filed updates of a company no regulator reports on", async () => {
  vi.mocked(getCompanyUpdates).mockResolvedValue([UPDATE]);
  show("COALINDIA");
  expect(await screen.findByRole("link", { name: UPDATE.subject })).toHaveAttribute("href", UPDATE.url);
  expect(getIndicators).not.toHaveBeenCalled();
});

it("leaves no empty section on a company with neither", async () => {
  const { container } = show("TCS");
  await waitFor(() => expect(getCompanyUpdates).toHaveBeenCalled());
  expect(container).toBeEmptyDOMElement();
});

// ICICI Life and Go Digit are on the lighter page, which was first left out.
it("is on both kinds of stock page", () => {
  for (const page of ["StockPage", "LiteStockPage"]) expect(readFileSync(`src/pages/${page}.tsx`, "utf-8")).toContain("<EarlyNumbers ");
});
