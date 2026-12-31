import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import ListedAbroad from "@/components/links/ListedAbroad";
import ListedInMumbai from "@/components/links/ListedInMumbai";

vi.mock("@/lib/shares-abroad", async (original) => ({
  ...(await original<typeof import("@/lib/shares-abroad")>()),
  loadComparison: vi.fn(async () => ({ dollars: 11.82, rupeesPerShare: 1106.03, newYorkDate: "2026-12-28", nseClose: 1093.3, nseDate: "2026-12-28", gapPct: 1.16 })),
}));

const show = (node: ReactNode) => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>{node}</MemoryRouter></QueryClientProvider>);

describe("blocks for companies listed in both places", () => {
  it("renders nothing for other companies", () => {
    expect(show(<><ListedAbroad symbol="TCS" /><ListedInMumbai symbol="AAPL" /></>).container).toBeEmptyDOMElement();
  });

  it("shows the New York price and gap on the Indian page", async () => {
    show(<ListedAbroad symbol="INFY" />);
    expect(await screen.findByText("$11.82")).toBeInTheDocument();
    expect(screen.getByText("+1.2%")).toBeInTheDocument();
  });

  it("points back to the NSE share from the foreign page", async () => {
    show(<ListedInMumbai symbol="INFY" />);
    expect(await screen.findByRole("link", { name: "Infosys on NSE" })).toHaveAttribute("href", "/stock/INFY");
  });
});
