import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ statements: {} as Record<string, unknown>, profile: null as unknown }));

vi.mock("@/lib/lite-stock", async (original) => ({
  ...(await original<typeof import("@/lib/lite-stock")>()),
  loadSecurity: () => Promise.resolve({ symbol: "ACME", name: "Acme Limited", series: "EQ", board: "main", listing_date: "2020-01-02", isin: "INE000000001", face_value: 10 }),
  loadEodHistory: () => Promise.resolve([{ trade_date: "2026-12-23", open: 9, high: 11, low: 8, close: 10, prev_close: 9, volume: 100, deliv_pct: 50, turnover_lacs: 1 }]),
  loadCorporateActions: () => Promise.resolve([]),
}));
vi.mock("@/hooks/useStockStatements", () => ({ useStockStatements: () => ({ loading: false, error: null, statements: state.statements, profile: state.profile }) }));
vi.mock("@/hooks/useStockDisclosures", () => ({ useStockDisclosures: () => ({ trades: [], announcements: [], shareholding: null }) }));

// Each panel is tested on its own; here only that the page asks for it, and with what.
const panel = vi.hoisted(() => (name: string) => ({ default: (p: { symbol?: string }) => <div data-testid={name}>{p.symbol ?? ""}</div> }));
vi.mock("@/components/stock/LatestResults", () => panel("results"));
vi.mock("@/components/stock/RedFlagsCard", () => panel("flags"));
vi.mock("@/components/stock/StockIndexLinks", () => panel("indices"));
vi.mock("@/components/stock/CompanyProfileCard", () => panel("profile"));
vi.mock("@/components/stock/NewsFilingsTimeline", () => panel("news"));
vi.mock("@/components/stock/ShareholdingTable", () => panel("shareholding"));
vi.mock("@/components/stock/PledgeTrend", () => panel("pledge"));
vi.mock("@/components/stock/CompanyDocuments", () => panel("documents"));
vi.mock("@/components/stock/StockExchangeFilings", () => panel("filings"));
vi.mock("@/components/stock/StockDeals", () => panel("deals"));
vi.mock("@/components/stock/LegalWatch", () => panel("legal"));
vi.mock("@/components/stock/SebiActionsList", () => panel("sebi"));
vi.mock("@/components/stock/LiteStockChart", () => panel("chart"));
vi.mock("@/components/Header", () => ({ default: () => null }));
vi.mock("@/components/Footer", () => ({ default: () => null }));
vi.mock("@/components/SEOHead", () => ({ default: () => null }));
vi.mock("@/components/WhatsAppButton", () => ({ default: () => null }));
vi.mock("@/components/CompanyLogo", () => ({ CompanyLogo: () => null }));

import LiteStockPage from "@/pages/LiteStockPage";

const renderPage = () => render(
  <QueryClientProvider client={new QueryClient()}><MemoryRouter><LiteStockPage symbol="ACME" /></MemoryRouter></QueryClientProvider>,
);

beforeEach(() => { state.statements = {}; state.profile = null; });

describe("LiteStockPage company panels", () => {
  it("shows the company's results, profile, news, filings and deals", async () => {
    renderPage();
    await screen.findByRole("heading", { level: 1, name: "Acme Limited" });
    for (const id of ["results", "flags", "indices", "profile", "news", "filings", "deals", "legal", "sebi"]) {
      expect(screen.getByTestId(id).textContent).toBe("ACME");
    }
    expect(screen.queryByTestId("shareholding")).toBeNull();
    expect(screen.getByText(/Financials appear here once we have read this company's filings/)).toBeTruthy();
  });

  it("adds shareholding and documents when the profile holds them, and names no data provider", async () => {
    state.profile = { shareholding: [{ holder: "Promoters", periods: [] }], screener: { documents: {} }, key_metrics: {}, moving_averages: [], roe_history: [], google_finance: null, bse_code: null };
    const { container } = renderPage();
    await screen.findByTestId("shareholding");
    expect(screen.getByTestId("documents")).toBeTruthy();
    expect(screen.getByTestId("pledge")).toBeTruthy();
    expect(container.textContent).not.toMatch(/screener\.in/i);
  });
});
