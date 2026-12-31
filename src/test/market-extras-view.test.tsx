import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import RupeeOffshore from "@/components/world/RupeeOffshore";
import CryptoDerivatives from "@/components/world/CryptoDerivatives";
import UsListings from "@/components/world/UsListings";

const stored = vi.hoisted(() => ({ rows: {} as Record<string, object> }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ select: () => ({ eq: (_: string, key: string) => ({ maybeSingle: async () => ({ data: stored.rows[key] ? { data: stored.rows[key] } : null, error: null }) }) }) }) },
}));

const show = (node: ReactNode) => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>{node}</MemoryRouter></QueryClientProvider>);

describe("the new sections", () => {
  const offshore = { date: "2026-12-29", expiries: [{ expiry: "2027-01-29", median: 93.84, low: 93.75, high: 93.96, deals: 5858, usd: 6.6e9 }], history: [] };
  it("shows the difference from spot only when that day's spot is held", async () => {
    stored.rows["rupee-offshore"] = { ...offshore, spot: null };
    show(<RupeeOffshore symbol="INR=X" />);
    expect(await screen.findByText("₹93.84")).toBeInTheDocument();
    expect(screen.queryByText("Against spot, a year")).toBeNull();
    expect(screen.getByText(/not Indian exchange prices, and not a forecast/)).toBeInTheDocument();
  });
  it("adds it when it is", async () => {
    stored.rows["rupee-offshore"] = { ...offshore, spot: { rate: 93.5, date: "2026-12-29" } };
    show(<RupeeOffshore symbol="INR=X" />);
    expect(await screen.findByText("+4.28%")).toBeInTheDocument();
  });
  it("shows nothing on other instruments", () => {
    const { container } = show(<><RupeeOffshore symbol="EURINR=X" /><CryptoDerivatives symbol="SOL-USD" /></>);
    expect(container).toBeEmptyDOMElement();
  });
  it("lists a coin's futures and options", async () => {
    stored.rows["crypto-derivatives:BTC"] = { coin: "BTC", at: "2026-12-30T09:17:00.000Z", index: 50_000, perpetual: { price: 50_010, openInterest: 6e8 }, futures: [{ expiry: "2027-03-26", price: 50_500, premium: 1, yearly: 4.24, openInterest: 2e8 }], options: [{ expiry: "2027-01-29", calls: 200, puts: 120, ratio: 0.6, iv: 42 }] };
    show(<CryptoDerivatives symbol="BTC-USD" />);
    expect(await screen.findByRole("table", { name: "Bitcoin futures by expiry" })).toHaveTextContent("+4.24%");
    expect(screen.getByRole("table", { name: "Bitcoin options by expiry" })).toHaveTextContent("42.0%");
  });
  it("lists new US companies, with blank-cheque ones apart and a dash for what the cover leaves out", async () => {
    const listing = { cik: 7, name: "Acme Bio", symbol: "ACME", exchange: "Nasdaq", price: 18, size: 2e8, date: "2026-12-15", shell: false, url: "https://www.sec.gov/a-index.htm" };
    stored.rows["us-listings"] = { until: "2026-12-29", listings: [listing, { ...listing, cik: 8, name: "Shell Acquisition", symbol: null, exchange: null, price: null, size: null, shell: true }] };
    show(<UsListings />);
    const companies = await screen.findByRole("table", { name: "Companies" });
    expect(companies).toHaveTextContent("$18.00");
    expect(companies).toHaveTextContent("$200M");
    expect(companies).not.toHaveTextContent("Shell Acquisition");
    expect(screen.getByRole("table", { name: "Blank-cheque companies" })).toHaveTextContent("—");
    expect(screen.getByRole("link", { name: /Acme Bio/ })).toHaveAttribute("href", listing.url);
  });
});
