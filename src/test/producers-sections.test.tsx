import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import OilCountries from "@/components/world/supply/OilCountries";
import IndiaCrops from "@/components/world/supply/IndiaCrops";
import UsAuctions from "@/components/world/UsAuctions";
import { getProducerReport } from "@/lib/producers";

vi.mock("@/lib/producers", () => ({ getProducerReport: vi.fn() }));
const stored = vi.mocked(getProducerReport);
const show = (node: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{node}</MemoryRouter></QueryClientProvider>);
afterEach(cleanup);

const flows = { produced: 556.1, imported: 4496.7, exported: null, refined: 5568.6, stocks: 45279.8 };

describe("the producers' sections", () => {
  it("names each country's month and the year before", async () => {
    stored.mockResolvedValue({ month: "2026-10", countries: [{ code: "IN", name: "India", month: "2026-03", now: flows, yearAgo: { ...flows, produced: 589.9 } }] });
    show(<OilCountries />);
    expect(await screen.findByText("Mar 2026")).toBeTruthy();
    expect(screen.getByText("590 a year before")).toBeTruthy();
    expect(screen.getByText("45.3")).toBeTruthy();
  });
  it("shows an auction's yield, cover and indirect share", async () => {
    stored.mockResolvedValue({ coming: [], results: [{ cusip: "A", date: "2026-12-29", issued: "2026-12-31", matures: "2033-12-31", label: "7-Year note", amount: 44, rate: 4.985, rateKind: "yield", cover: 2.3, indirect: 50.5 }] });
    show(<UsAuctions />);
    expect(await screen.findByText("4.985%")).toBeTruthy();
    expect(screen.getByText("$44 billion")).toBeTruthy();
    expect(screen.getByText(/includes foreign central banks/)).toBeTruthy();
  });
  it("draws nothing for crops until there are figures", async () => {
    stored.mockResolvedValue(null);
    const { container } = show(<IndiaCrops />);
    await vi.waitFor(() => expect(stored).toHaveBeenCalledWith("crops-by-country"));
    expect(container.textContent).toBe("");
  });
});
