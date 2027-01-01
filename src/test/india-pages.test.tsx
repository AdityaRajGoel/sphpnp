import type { ReactElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GrowthReport, IndustryReport, JobsReport, PricesReport } from "../../supabase/functions/_shared/india-economy";

const reports: Record<string, unknown> = {};
vi.mock("@/components/Header", () => ({ default: () => null }));
vi.mock("@/components/Footer", () => ({ default: () => null }));
vi.mock("@/components/StockTicker", () => ({ default: () => null }));
vi.mock("@/components/WhatsAppButton", () => ({ default: () => null }));
vi.mock("@/components/economy/TrendChart", () => ({ default: ({ label }: { label: string }) => <div role="img" aria-label={label} /> }));
vi.mock("@/lib/market-reports", async (original) => ({ ...(await original<typeof import("@/lib/market-reports")>()), getReport: (key: string) => Promise.resolve(reports[key] ?? null) }));

import GovernmentFinancesPage from "@/pages/GovernmentFinancesPage";
import IndiaGrowthPage from "@/pages/IndiaGrowthPage";
import IndiaIndustryPage from "@/pages/IndiaIndustryPage";
import IndiaInflationPage from "@/pages/IndiaInflationPage";
import IndiaJobsPage from "@/pages/IndiaJobsPage";

const show = (page: ReactElement, path: string) => render(<HelmetProvider><QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[path]}>{page}</MemoryRouter></QueryClientProvider></HelmetProvider>);
const cellsOf = async (table: RegExp, row: RegExp) => within(within(await screen.findByRole("table", { name: table })).getByRole("row", { name: row })).getAllByRole("cell").map((c) => c.textContent);

const quarters = ["2025-07-01", "2025-10-01", "2026-01-01", "2026-04-01", "2026-07-01"].map((period, i) => ({ period, real: 7 + i / 10, nominal: 10, size: 9_000_000 }));
const growth: GrowthReport = { period: "2026-07-01", quarters, industries: [{ name: "Manufacturing", size: 1, share: 15.9, now: 9.3, before: 9.2, yearAgo: null }], spending: [{ key: "imports", size: 2_615_203, share: 29.1, now: 1.6, before: -1.1 }], years: [] };
const prices: PricesReport = {
  period: "2026-11-01", headline: { all: 6.17, before: 6.09, rural: 6.74, urban: 5.46 }, divisions: [{ name: "Health", now: 2.47, before: 2.06 }], rises: [{ name: "Onion", change: 117.87 }], falls: [{ name: "Tomato", change: -19.23 }], states: [{ name: "Kerala", now: 5, before: null }],
  wholesale: { period: "2026-10-01", all: 11.92, groups: [{ name: "Minerals", parent: "Primary articles", change: 11.9 }, { name: "Primary articles", parent: null, change: 9.35 }], rises: [{ name: "Garlic", change: 96.5 }], falls: [] },
};
const line = (name: string) => ({ name, now: 2.8, before: 14.2, index: 117.8 });
const industry: IndustryReport = { period: "2026-11-01", general: line("All industry"), sectors: [line("Manufacturing")], uses: [line("Capital goods")], industries: [line("Textiles")], history: [{ period: "2026-11-01", general: 2.8, mining: -4.7, manufacturing: 2.8, power: 9.8 }] };
const month = (period: string) => ({ period, all: 4.7, rural: 3.9, urban: 6.3, men: 4.6, women: 4.7, young: 14 });
const jobs: JobsReport = { period: "2026-11-01", unemployment: [month("2025-04-01"), month("2026-11-01")], taking: [{ period: "2026-11-01", all: 56.3, men: 77.7, women: 36.1 }], states: { quarter: "2026-07-01", before: null, rows: [{ name: "Kerala", now: 8.7, before: null }] } };

beforeEach(() => { Object.keys(reports).forEach((k) => delete reports[k]); });

describe("the pages about India's economy", () => {
  it("shows growth by industry and spending, and says which figures are ours", async () => {
    reports["india-growth"] = growth;
    show(<IndiaGrowthPage />, "/economy/growth");
    expect(await cellsOf(/Growth by industry/, /Manufacturing/)).toEqual(["15.9%", "9.3%", "9.2%", "—"]);
    expect(await cellsOf(/Spending in/, /Imports/)).toEqual(["₹26.2 lakh crore", "29.1%", "1.6%", "−1.1%"]);
    expect(screen.getByText(/worked out by Rajat Finance .* not official statistics/)).toBeInTheDocument();
    expect(within(screen.getByRole("navigation", { name: "India's economy" })).getByRole("link", { name: "Growth" })).toHaveAttribute("aria-current", "page");
  });
  it("shows prices by kind, item, state and wholesale group, the main group first", async () => {
    reports["india-prices"] = prices;
    show(<IndiaInflationPage />, "/economy/inflation");
    expect(await cellsOf(/Dearer for households/, /Onion/)).toEqual(["117.87%"]);
    expect(await cellsOf(/Cheaper for households/, /Tomato/)).toEqual(["−19.23%"]);
    expect(within(screen.getByRole("table", { name: /Wholesale inflation by group/ })).getAllByRole("rowheader").map((r) => r.textContent)).toEqual(["Primary articles", "Minerals"]);
    expect(screen.queryByRole("table", { name: /Cheaper at wholesale/ })).toBeNull();
  });
  it("shows output by industry with the month before", async () => {
    reports["india-industry"] = industry;
    show(<IndiaIndustryPage />, "/economy/industry");
    expect(await cellsOf(/Factory output by industry/, /Textiles/)).toEqual(["2.8%", "14.2%", "117.8"]);
  });
  it("shows unemployment by group and state, with one column when there is one quarter", async () => {
    reports["india-jobs"] = jobs;
    show(<IndiaJobsPage />, "/economy/jobs");
    expect(await cellsOf(/Unemployment by group/, /Aged 15 to 29/)).toEqual(["14.0%", "14.0%"]);
    expect(await cellsOf(/Unemployment by state/, /Kerala/)).toEqual(["8.7%"]);
  });
  it("shows the government's year beside its Budget, and credits its own source", async () => {
    const months = Array.from({ length: 13 }, (_, i) => ({ period: new Date(Date.UTC(2025, 3 + i, 1)).toISOString().slice(0, 10), tax: 100_000, nonTax: 10_000, received: 120_000, revenueSpent: 150_000, interest: 40_000, capital: 50_000, spent: 200_000, deficit: 80_000 }));
    const taxes = months.map(({ period }) => ({ period, gross: 200_000, corporate: 40_000, income: 60_000, trading: 5_000, gst: 70_000, customs: 10_000, excise: 10_000, states: 50_000 }));
    reports["india-accounts"] = { period: "2026-04-01", revised: false, budget: [{ key: "deficit", year: 1_600_000, soFar: 80_000, before: 4.2 }], months, taxes };
    show(<GovernmentFinancesPage />, "/economy/government");
    expect(await cellsOf(/2026-27 Budget/, /Fiscal deficit/)).toEqual(["16,00,000", "80,000", "5.0%", "4.2%"]);
    expect(await cellsOf(/Central taxes collected/, /^GST/)).toEqual(["₹70,000 crore", "₹35", "0.0%"]);
    expect(await cellsOf(/accounts by year/, /2025-26/)).toEqual(["14,40,000", "24,00,000", "6,00,000", "4,80,000", "9,60,000"]);
    expect(screen.getByText(/Source: Controller General of Accounts.*Government of India/)).toBeInTheDocument();
  });
  it("says so when the figures cannot be read", async () => {
    show(<IndiaJobsPage />, "/economy/jobs");
    expect(await screen.findByText(/could not be loaded/)).toBeInTheDocument();
  });
});
