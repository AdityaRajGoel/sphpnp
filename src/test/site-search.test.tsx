import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { groupHits, popularPages, searchNames, type SearchHit } from "@/lib/site-search";

const hit = (over: Partial<SearchHit>): SearchHit => ({ kind: "stock", code: "TCS", name: "Tata Consultancy Services", detail: "TCS", path: "/stock/TCS", fit: 1, size: 1, ...over });
const ANSWERS: Record<string, SearchHit[]> = {
  infosys: [hit({ code: "INFY", name: "Infosys", detail: "INFY", path: "/stock/INFY", fit: 0 })],
  sbin: [hit({ code: "SBIN", name: "State Bank of India", detail: "SBIN", path: "/stock/SBIN", fit: 0 })],
  sbi: [hit({ code: "SBILIFE", name: "SBI Life Insurance", path: "/stock/SBILIFE" }), hit({ kind: "fund", code: "sbi-large-cap-fund", name: "SBI Large Cap Fund", path: "/mutual-funds/sbi-large-cap-fund" }), hit({ code: "SBIN", name: "State Bank of India", path: "/stock/SBIN", fit: 2 })],
};
const { rpc, invoke } = vi.hoisted(() => ({ rpc: vi.fn(), invoke: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc, functions: { invoke } } }));

beforeEach(() => {
  rpc.mockReset().mockImplementation((_name: string, args: { p_query: string }) => Promise.resolve({ data: ANSWERS[args.p_query] ?? [], error: null }));
  invoke.mockReset().mockResolvedValue({ data: { success: true, results: [] }, error: null });
});

describe("grouping what fits", () => {
  it("puts the group with the best fit first", () => {
    const groups = groupHits([hit({ fit: 2 }), hit({ kind: "fund", code: "f", name: "Tata Digital Fund", fit: 1 })], "tata digi");
    expect(groups.map((g) => g.heading)).toEqual(["Mutual funds", "Companies in India"]);
  });
  it("puts a page the reader named ahead of names that only start so", () => {
    expect(groupHits([hit({ name: "Bonds Ltd", fit: 1 })], "bonds")[0]).toMatchObject({ heading: "Pages and tools", items: [{ path: "/bonds" }, ...Array(4).fill(expect.anything())] });
  });
  it("offers well-used pages before anything is typed", () => {
    expect(popularPages().items.map((i) => i.path)).toEqual(["/market-pulse", "/screener", "/mutual-funds", "/ipo", "/bonds", "/etfs", "/global-markets", "/calculators"]);
  });
});

describe("looking names up", () => {
  it("brings the company a nickname stands for first, once, with what the letters also fit", async () => {
    expect((await searchNames("SBI")).map((h) => h.code)).toEqual(["SBIN", "SBILIFE", "sbi-large-cap-fund"]);
  });
  it("looks for the name alone when nothing fits the name with a topic after it", async () => {
    expect((await searchNames("infosys results")).map((h) => h.code)).toEqual(["INFY"]);
    expect((await searchNames("SBI share price")).map((h) => h.code)).toEqual(["SBIN", "SBILIFE", "sbi-large-cap-fund"]);
    expect((await searchNames("infosys q3 results 2026")).map((h) => h.code)).toEqual(["INFY"]);
  });
  it("leaves a name that fits as typed, and a topic with no name before it", async () => {
    ANSWERS["sbi stock"] = [hit({ code: "X", name: "SBI Stock Fund" })];
    expect((await searchNames("sbi stock")).map((h) => h.code)).toEqual(["X"]);
    expect(await searchNames("share price")).toEqual([]);
    expect(await searchNames("nobody limited")).toEqual([]);
  });
  it("does not ask for a single letter", async () => {
    expect(await searchNames("t")).toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });
});

import SiteSearch from "@/components/search/SiteSearch";
import { openSiteSearch } from "@/components/search/site-search-events";
import { ASK_AI_EVENT } from "@/components/assistant/ask-ai-events";

const Where = () => <output data-testid="where">{useLocation().pathname}</output>;
const show = (at = "/") => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[at]}><SiteSearch /><Where /><input aria-label="other" /></MemoryRouter></QueryClientProvider>);
const where = () => screen.getByTestId("where").textContent;
const picked = () => document.querySelector("[cmdk-item][data-selected=true]")?.textContent;

describe("the search box", () => {
  beforeAll(async () => {
    // Loaded on demand in the app; here first, so that a busy machine does not outlast the wait for the box.
    await import("@/components/search/SiteSearchDialog");
    Element.prototype.scrollIntoView = () => {};
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  });
  const type = async (text: string) => {
    openSiteSearch();
    const box = await screen.findByRole("combobox");
    fireEvent.change(box, { target: { value: text } });
    return box;
  };

  it("opens the company typed when Enter is pressed", async () => {
    show();
    const box = await type("infosys");
    await waitFor(() => expect(picked()).toContain("Infosys"));
    fireEvent.keyDown(box, { key: "Enter" });
    expect(where()).toBe("/stock/INFY");
  });
  it("opens with Ctrl+K anywhere, and with a slash only when not typing", async () => {
    show();
    fireEvent.keyDown(screen.getByLabelText("other"), { key: "/" });
    expect(screen.queryByRole("combobox")).toBeNull();
    fireEvent.keyDown(document.body, { key: "/" });
    expect(await screen.findByRole("combobox")).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true });
    await waitFor(() => expect(screen.queryByRole("combobox")).toBeNull());
  });
  it("hands a question to Ask AI", async () => {
    const asked = vi.fn();
    window.addEventListener(ASK_AI_EVENT, (e) => asked((e as CustomEvent).detail), { once: true });
    show();
    const box = await type("How are gains on equity taxed?");
    await waitFor(() => expect(picked()).toContain("How are gains"));
    fireEvent.keyDown(box, { key: "Enter" });
    expect(asked).toHaveBeenCalledWith("How are gains on equity taxed?");
    expect(where()).toBe("/");
  });
  it("takes a long name for a name, not a question", async () => {
    rpc.mockResolvedValue({ data: [hit({ kind: "index", code: "x", name: "Nifty India Corporate Group Index - Tata Group", path: "/indices" })], error: null });
    show();
    await type("nifty india corporate group index");
    await waitFor(() => expect(picked()).toContain("Tata Group"));
  });
  it("looks on BSE only when nothing on the site fits", async () => {
    invoke.mockResolvedValue({ data: { success: true, results: [{ symbol: "ELCIDIN", name: "Elcid Investments", yahoo: "ELCIDIN.BO" }] }, error: null });
    show();
    const box = await type("elcid");
    await waitFor(() => expect(picked()).toContain("Elcid Investments"));
    fireEvent.keyDown(box, { key: "Enter" });
    expect(where()).toBe("/stock/ELCIDIN.BO");
  });
  it("still lists the site's pages, and says so, when the search cannot be reached", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    show();
    await type("sip calc");
    expect(await screen.findByText("SIP calculator")).toBeInTheDocument();
    expect(await screen.findByText(/could not be reached/, undefined, { timeout: 4000 })).toBeInTheDocument();
  });
  it("does not offer Ask AI where the assistant is off", async () => {
    show("/open-account");
    await type("infosys");
    await screen.findByText("Infosys");
    expect(screen.queryByText("Ask AI")).toBeNull();
  });
});
