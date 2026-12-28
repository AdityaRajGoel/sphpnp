import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { offListNote } from "@/lib/off-list-stock";

const state = vi.hoisted(() => ({ deals: [] as unknown[], loading: false }));
vi.mock("@/hooks/useStockMarketData", () => ({ useStockMarketData: () => ({ data: state.loading ? undefined : { deals: state.deals }, isLoading: state.loading }) }));
vi.mock("@/components/Header", () => ({ default: () => null }));
vi.mock("@/components/Footer", () => ({ default: () => null }));
vi.mock("@/components/WhatsAppButton", () => ({ default: () => null }));
const seo = vi.hoisted(() => ({ noindex: undefined as boolean | undefined }));
vi.mock("@/components/SEOHead", () => ({ default: (p: { noindex?: boolean }) => { seo.noindex = p.noindex; return null; } }));

import OffListStock from "@/components/stock/OffListStock";

const bar = { trade_date: "2026-04-13", open: 3000, high: 3010, low: 2980, close: 2986.8, prev_close: 2990, volume: 10, deliv_pct: 50, turnover_lacs: 1 };
const deal = { deal_key: "a", trade_date: "2025-10-03", kind: "bulk", symbol: "OLDCO", company: "Old Company Limited", client: "A FUND", side: "buy", quantity: 1000, price: 10 };
const show = (last: typeof bar | null) => render(<MemoryRouter><OffListStock symbol="OLDCO" last={last} /></MemoryRouter>);

beforeEach(() => { state.deals = []; state.loading = false; });

describe("a symbol that is not on NSE's list of company shares", () => {
  it("says when it left, for a share that stopped trading", () => {
    expect(offListNote("2026-04-13", "2026-12-28")).toMatch(/no longer lists a share under this symbol/);
  });
  it("does not call a fund or a trust that traded this week gone", () => {
    expect(offListNote("2026-12-24", "2026-12-28")).toMatch(/^This trades on NSE, but not as a company's share/);
  });
  it("claims neither when no trade is on record", () => {
    expect(offListNote(null, "2026-12-28")).toMatch(/^NSE's list of company shares does not carry this symbol/);
  });

  it("shows the last trading day and close, and stays out of search engines", () => {
    show(bar);
    expect(screen.getByRole("heading", { level: 1, name: "OLDCO" })).toBeTruthy();
    expect(screen.getByText("₹2,986.80")).toBeTruthy();
    expect(screen.getByText("13 Apr 2026")).toBeTruthy();
    expect(seo.noindex).toBe(true);
  });
  it("shows the large deals of a symbol without prices, under the company's name", () => {
    state.deals = [deal];
    show(null);
    expect(screen.getByRole("heading", { level: 1, name: "Old Company Limited" })).toBeTruthy();
    expect(screen.getByText("A FUND")).toBeTruthy();
  });
  it("is still a page not found when nothing at all is on record", () => {
    show(null);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("No page at this address");
  });
});
