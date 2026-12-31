import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import * as borrowing from "@/lib/borrowing";
import MarginRate from "@/components/stock/MarginRate";
import ShareLending from "@/components/stock/ShareLending";
import BorrowingPage from "@/pages/BorrowingPage";

const loan = { symbol: "AAA", as_of: "2026-12-30", returns_on: "2027-02-02", shares: 1000, value: 5000, high: 6, low: 4, deals: 3 };
vi.mock("@/lib/borrowing", async (actual) => {
  const real = await actual<typeof import("@/lib/borrowing")>();
  return { ...real, loadFundingBoard: vi.fn(), loadLendingBoard: vi.fn(), loadStockLending: vi.fn(), loadMarginRate: vi.fn() };
});
vi.mock("@/components/DataPageShell", () => ({ default: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
const show = (node: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{node}</MemoryRouter></QueryClientProvider>);

describe("withPrice", () => {
  it("gives the average fee and its share of the price, and neither share nor worth without a price", () => {
    expect(borrowing.withPrice(loan, 500)).toMatchObject({ fee: 5, feePct: 1, worth: 500_000 });
    expect(borrowing.withPrice(loan, null)).toMatchObject({ fee: 5, feePct: null, worth: null });
  });
});

describe("fundedStocks", () => {
  it("compares shares with the earlier day, but not for a new stock or across a split", () => {
    const now = [{ symbol: "A", shares: 110, amount: 5 }, { symbol: "B", shares: 10, amount: 9 }, { symbol: "C", shares: 500, amount: 1 }];
    const before = [{ symbol: "A", shares: 100, amount: 4 }, { symbol: "C", shares: 100, amount: 1 }];
    expect(borrowing.fundedStocks(now, before, new Set(["C"]))).toEqual([
      { symbol: "B", shares: 10, amount: 9, change: null }, { symbol: "A", shares: 110, amount: 5, change: 10 }, { symbol: "C", shares: 500, amount: 1, change: null },
    ]);
  });
});

describe("the stock page's cards", () => {
  it("shows the fee beside the day the shares go back", async () => {
    vi.mocked(borrowing.loadStockLending).mockResolvedValue({ as_of: "2026-12-30", daysTraded: 1, rows: [borrowing.withPrice(loan, 500)] });
    show(<ShareLending symbol="AAA" />);
    expect(await screen.findByText("2 Feb 2027")).toBeInTheDocument();
    expect(screen.getByText("1.00% of the price")).toBeInTheDocument();
  });
  it("shows the margin on one lakh rupees, and says when there is no extra", async () => {
    vi.mocked(borrowing.loadMarginRate).mockResolvedValue({ as_of: "2026-12-30", var_pct: 9.3, extreme_pct: 3.5, extra_pct: 0, total_pct: 12.8 });
    show(<MarginRate symbol="AAA" />);
    expect(await screen.findByText(/₹12,800 on ₹1 lakh/)).toBeInTheDocument();
    expect(screen.getByText("None")).toBeInTheDocument();
  });
  it("shows nothing for a stock in neither file", () => {
    vi.mocked(borrowing.loadStockLending).mockResolvedValue(null);
    vi.mocked(borrowing.loadMarginRate).mockResolvedValue(null);
    expect(show(<><ShareLending symbol="ZZZ" /><MarginRate symbol="ZZZ" /></>).container).toBeEmptyDOMElement();
  });
});

describe("/markets/borrowing", () => {
  beforeEach(() => {
    vi.mocked(borrowing.loadLendingBoard).mockResolvedValue({ as_of: "2026-12-30", rows: [borrowing.withPrice(loan, 500)] });
    vi.mocked(borrowing.loadFundingBoard).mockResolvedValue({
      as_of: "2026-12-29", since: "2026-12-22", closing: 15_295_766, opening: 15_278_882,
      stocks: [{ symbol: "BIG", shares: 1e6, amount: 90_000, change: -4 }, { symbol: "MID", shares: 1e5, amount: 5_000, change: 25 }, { symbol: "TINY", shares: 10, amount: 2, change: 900 }],
    });
  });
  it("lists every loan of shares, however many there were", async () => {
    vi.mocked(borrowing.loadLendingBoard).mockResolvedValue({ as_of: "2026-12-30", rows: Array.from({ length: 184 }, (_, i) => borrowing.withPrice({ ...loan, symbol: `S${i}` }, 500)) });
    show(<BorrowingPage />);
    expect(await screen.findByRole("link", { name: "S183" })).toBeInTheDocument();
  });
  it("lists every stock by amount, and leaves tiny loans out of the week's changes", async () => {
    show(<BorrowingPage />);
    expect(await screen.findByRole("link", { name: "TINY" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Up most in a week" }));
    expect(screen.getByRole("link", { name: "MID" })).toHaveAttribute("href", "/stock/MID");
    expect(screen.queryByRole("link", { name: "TINY" })).toBeNull();
    expect(screen.queryByRole("link", { name: "BIG" })).toBeNull();
    expect(screen.getByRole("table", { name: "Shares lent on 30 Dec 2026" })).toHaveTextContent("₹5.00");
  });
});
