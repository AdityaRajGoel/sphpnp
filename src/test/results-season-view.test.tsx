import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SeasonTotals from "@/components/results/SeasonTotals";
import SectorSeason from "@/components/results/SectorSeason";
import { fetchSeason, readSeason, type SeasonRow } from "@/lib/results-season";

vi.mock("@/lib/results-season", async (original) => ({ ...(await original<typeof import("@/lib/results-season")>()), fetchSeason: vi.fn() }));

const row = (o: Partial<SeasonRow>): SeasonRow => ({
  quarter: "2026-09-30", sector: "Auto", lender: false, expected: 10, filed: 10, compared: 9, jumped: 1,
  sales_now: 120, sales_before: 100, profit_now: 11, profit_before: -10, profit_up: 6, profit_down: 3,
  top_symbol: "AAA", top_now: 5, top_before: -9, fetched_at: "2026-12-28T00:00:00Z", ...o,
});
const show = (ui: React.ReactNode, rows: SeasonRow[]) => {
  vi.mocked(fetchSeason).mockResolvedValue(readSeason(rows));
  return render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>);
};

describe("season blocks", () => {
  beforeEach(() => vi.mocked(fetchSeason).mockReset());

  it("says when nothing can be added up", async () => {
    show(<SeasonTotals />, []);
    expect(await screen.findByText("No quarter has enough figures to add up yet.")).toBeInTheDocument();
  });

  it("shows counts for a barely filed quarter beside the one before", async () => {
    show(<SeasonTotals />, [row({}), row({ quarter: "2026-12-31", filed: 1, sales_now: null, profit_now: null })]);
    expect(await screen.findByText("Results for the quarter to Dec 2026 are still coming in: 1 of 10 companies have filed.")).toBeInTheDocument();
    expect(screen.getByText("1 of 10 filed")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Auto" })).toHaveAttribute("href", "/sectors/auto");
  });

  it("gives a sector no percentage over a loss, and nothing for a sector without figures", async () => {
    show(<SectorSeason sector="Auto" />, [row({})]);
    expect(await screen.findByText("no percentage over a loss")).toBeInTheDocument();
    expect(screen.getByText("10 of 10 companies have filed. Net profit rose at 6 and fell at 3.")).toBeInTheDocument();
  });

  it("renders nothing for an unknown sector", async () => {
    const { container } = show(<SectorSeason sector="Sugar" />, [row({})]);
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
