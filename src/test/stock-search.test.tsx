import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { findStocks, type Listed } from "@/lib/stock-search";

const LISTED: Listed[] = [
  { symbol: "CMSINFO", name: "CMS Info Systems", size: 8_000 },
  { symbol: "INFOBEAN", name: "InfoBeans Technologies Limited", size: null },
  { symbol: "INFY", name: "Infosys", size: 440_000 },
  { symbol: "ASTRAMICRO", name: "Astra Microwave Products", size: 9_000 },
  { symbol: "TATATECH", name: "Tata Technologies", size: 30_000 },
  { symbol: "TMPV", name: "Tata Motors Passenger Vehicles", size: 150_000 },
  { symbol: "TMCV", name: "Tata Motors", size: 160_000 },
  { symbol: "M&M", name: "Mahindra & Mahindra", size: 410_000 },
  { symbol: "SBIN", name: "State Bank of India", size: 1_000_000 },
  { symbol: "SHALPAINTS", name: "Shalimar Paints Limited", size: null },
];
const symbols = (query: string) => findStocks(LISTED, query).map((s) => s.symbol);

describe("finding a stock by what is typed", () => {
  it("puts the company of that name first, not one with the same letters in it", () => {
    expect(symbols("infosys")).toEqual(["INFY"]);
    expect(symbols("tata mot")).toEqual(["TMCV", "TMPV"]);
  });
  it("puts an exact symbol first and larger companies before smaller ones", () => {
    expect(symbols("sbin")[0]).toBe("SBIN");
    expect(symbols("info")).toEqual(["INFY", "INFOBEAN", "CMSINFO"]);
  });
  it("finds words inside a name in any order, and symbols with an ampersand", () => {
    expect(symbols("bank india")).toEqual(["SBIN"]);
    expect(symbols("m&m")).toEqual(["M&M"]);
    expect(symbols("mahindra and mahindra")).toEqual(["M&M"]);
  });
  it("finds small companies, and nothing for letters that match no one", () => {
    expect(symbols("shalimar")).toEqual(["SHALPAINTS"]);
    expect(symbols("zzzzqq")).toEqual([]);
  });
  it("offers the largest companies before anything is typed", () => {
    expect(symbols("  ").slice(0, 2)).toEqual(["SBIN", "INFY"]);
  });
});

vi.mock("@/lib/stock-search", async (original) => ({ ...(await original<typeof import("@/lib/stock-search")>()), loadListed: () => Promise.resolve(LISTED) }));
vi.mock("@/lib/world-stocks", async (original) => ({ ...(await original<typeof import("@/lib/world-stocks")>()), listStocks: ({ search }: { search: string }) => Promise.resolve({ rows: search === "apple" ? [{ symbol: "AAPL", name: "Apple", market: "us", slug: "apple" }] : [], count: 0 }) }));
import StockSearchDialog from "@/components/stock/StockSearchDialog";

const Where = () => <output>{useLocation().pathname}</output>;
const show = () => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><StockSearchDialog open onOpenChange={() => {}} /><Where /></MemoryRouter></QueryClientProvider>);

describe("the stock search dialog", () => {
  beforeAll(() => {
    Element.prototype.scrollIntoView = () => {};
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  });
  const type = async (text: string, result: string) => {
    show();
    const box = await screen.findByRole("combobox");
    await screen.findByText("SBIN");
    fireEvent.change(box, { target: { value: text } });
    await screen.findByText(result);
    await waitFor(() => expect(document.querySelector("[cmdk-item][data-selected=true]")?.textContent).toContain(result));
    fireEvent.keyDown(box, { key: "Enter" });
  };
  it("opens the company typed when Enter is pressed", async () => {
    await type("infosys", "INFY");
    expect(screen.getByRole("status", { hidden: true }).textContent).toBe("/stock/INFY");
  });
  it("opens a company abroad when none in India fits", async () => {
    await type("apple", "Apple");
    expect(screen.getByRole("status", { hidden: true }).textContent).toBe("/global-markets/us/apple");
  });
});
