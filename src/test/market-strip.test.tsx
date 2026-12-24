import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MarketStrip from "@/components/header/MarketStrip";

const { snapshots, live } = vi.hoisted(() => ({ snapshots: vi.fn(), live: vi.fn() }));
vi.mock("@/lib/market-data", () => ({ marketSnapshots: snapshots }));
vi.mock("@/hooks/useLiveMarket", () => ({ useLiveMarket: live }));

const show = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><MarketStrip /></MemoryRouter>
  </QueryClientProvider>,
);
const gift = () => screen.getByRole("link", { name: /GIFT NIFTY/ });
const status = (gift_nifty: unknown) => [{ kind: "market_status", as_of: null, payload: { gift_nifty, nifty: null } }];

describe("MarketStrip", () => {
  beforeEach(() => {
    snapshots.mockReset();
    live.mockReturnValue({ indices: [{ key: "NIFTY", name: "NIFTY 50", price: "25,280.40", change: "-0.96%", up: false }], vix: null, loading: false });
  });

  it("shows GIFT Nifty with its contract month and move", async () => {
    snapshots.mockResolvedValue(status({ last: 25368.5, change: 64, change_pct: 0.25, expiry: "2026-12-29", as_of: "2026-12-24T15:58:56Z" }));
    show();
    await waitFor(() => expect(gift()).toHaveTextContent("GIFT NIFTY Dec25,368.5+0.25%"));
  });

  it.each([["the feed has no quote", () => snapshots.mockResolvedValue(status(null))], ["the feed fails", () => snapshots.mockRejectedValue(new Error("down"))]])(
    "says the quote is not available when %s, instead of loading forever", async (_, arrange) => {
      arrange();
      show();
      await waitFor(() => expect(gift()).toHaveTextContent("not available"));
      expect(gift().querySelector(".animate-pulse")).toBeNull();
    });

  it("shows a placeholder while the quote is still loading", () => {
    snapshots.mockReturnValue(new Promise(() => {}));
    show();
    expect(gift().querySelector(".animate-pulse")).not.toBeNull();
  });
});
