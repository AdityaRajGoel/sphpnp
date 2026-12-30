import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChiefExecutivePay, Insiders, LargeHolders } from "@/components/world/SecPeople";
import { dealingTotals, oneLineEach, yearBefore, type Trade } from "@/lib/sec-people";
import type { Profile } from "@/lib/world-instruments";

const answers: { mark: unknown; trades: unknown[] } = vi.hoisted(() => ({ mark: null, trades: [] }));
vi.mock("@/integrations/supabase/client", () => {
  const query = (name: string) => {
    const chain: Record<string, unknown> = {};
    for (const step of ["select", "eq", "gt", "order"]) chain[step] = () => chain;
    return { ...chain, select: () => chain, ...Object.assign(chain, { maybeSingle: async () => ({ data: answers.mark, error: null }), limit: async () => ({ data: name === "sec_insider_trades" ? answers.trades : [], error: null }) }) };
  };
  return { supabase: { from: query } };
});

const trade = (over: Partial<Trade>): Trade => ({ accession: "0001-26-1", traded: "2026-12-21", kind: "sold", name: "Kevan Parekh", role: "CFO", shares: 100, price: 10, value: 1000, held: 900, planned: true, also: 0, ...over });
const show = (profile: Profile | null = null) => render(<QueryClientProvider client={new QueryClient()}><Insiders name="Acme" cik={7} profile={profile} /></QueryClientProvider>);

describe("insiders' own dealing", () => {
  beforeEach(() => { answers.mark = { as_of: "2026-12-29", sets: ["2026q3", "2026q2", "2026q1", "2025q4"] }; answers.trades = []; });

  it("adds up each side, the planned share, and the deals without a price", () => {
    const totals = dealingTotals([trade({}), trade({ name: "B", shares: 300, planned: false, value: null, price: null }), trade({ kind: "bought", planned: null })]);
    expect(totals).toEqual([{ kind: "bought", people: 1, shares: 100, value: 1000, unpriced: 0, planned: null }, { kind: "sold", people: 2, shares: 400, value: 1000, unpriced: 1, planned: 25 }]);
    expect(yearBefore("2026-12-29")).toBe("2025-12-29");
  });

  it("says the totals in a sentence and links each form", async () => {
    answers.trades = [trade({}), trade({ accession: "0001-26-2", name: "Ann Lee", role: null, price: null, value: null, planned: false })];
    show();
    expect(await screen.findByText(/^Sold: 200 shares worth \$1,000, by 2 people\. 50% of the shares went under plans set up in advance\. The worth leaves out one deal/)).toBeInTheDocument();
    const [, first, second] = within(screen.getByRole("table")).getAllByRole("row");
    expect(within(first).getByRole("link")).toHaveAttribute("href", "https://www.sec.gov/Archives/edgar/data/7/0001261/0001-26-1-index.htm");
    expect(first).toHaveTextContent("Soldplanned");
    expect(within(second).getAllByRole("cell").slice(3).map((c) => c.textContent)).toEqual(["—", "—"]);
  });

  it("counts once a deal that related holders each report", () => {
    const deals = [trade({}), trade({ accession: "0001-26-2", name: "Parekh Trust" }), trade({ accession: "0001-26-3", name: "Ann Lee", held: 5 }), trade({ traded: "2026-12-20" })];
    const lines = oneLineEach(deals);
    expect(lines.map((t) => [t.name, t.also])).toEqual([["Kevan Parekh", 1], ["Ann Lee", 0], ["Kevan Parekh", 0]]);
    expect(dealingTotals(lines)).toMatchObject([{ shares: 300, people: 2 }]);
  });

  it("waits until a whole year of archives has been read", async () => {
    answers.mark = { as_of: "2026-09-30", sets: ["2026q3"] };
    answers.trades = [trade({})];
    show({ insider_trades: [{ name: "From Yahoo", role: null, date: "2026-12-01", kind: "sold", shares: 5, value: 50 }] } as unknown as Profile);
    expect(await screen.findByText("From Yahoo")).toBeInTheDocument();
  });

  it("says so when nobody dealt", async () => { show(); expect(await screen.findByText(/No purchase or sale in the forms read, which run to/)).toBeInTheDocument(); });

  it("shows the older list until the forms have been read", async () => {
    answers.mark = null;
    show({ insider_trades: [{ name: "From Yahoo", role: null, date: "2026-12-01", kind: "sold", shares: 5, value: 50 }] } as unknown as Profile);
    expect(await screen.findByText("From Yahoo")).toBeInTheDocument();
  });
});

describe("the chief executive's pay", () => {
  it("lists each year, both chiefs when the post changed hands", () => {
    render(<ChiefExecutivePay name="Acme" years={[{ end: "2025-12-31", chiefs: [{ name: "New One", total: 2_000_000, paid: -500_000 }, { name: "Old One", total: 900_000, paid: null }], others: 750_000, holder: 142.4, peers: null }, { end: "2024-12-31", chiefs: [{ name: null, total: 0, paid: 0 }], others: null, holder: null, peers: null }]} />);
    const [, newest, oldest] = within(screen.getByRole("table")).getAllByRole("row");
    expect(newest).toHaveTextContent("New One, Old One");
    expect(within(newest).getAllByRole("cell").map((c) => c.textContent)).toEqual(["$2 million$900,000", "−$500,000—", "$750,000", "$142"]);
    expect(within(oldest).getAllByRole("cell").map((c) => c.textContent)).toEqual(["$0", "$0", "—", "—"]);
  });
});

describe("holders of more than 5%", () => {
  it("links each form and marks one who may seek influence", () => {
    const stake = { accession: "a", cik: 7, holder: "A Fund", others: 0, percent: 7.48, shares: 1_099_168_953, as_of: "2026-03-31", filed: "2026-04-29", active: false, url: "https://www.sec.gov/a", people: ["A Fund"] };
    render(<LargeHolders name="Acme" stakes={[stake, { ...stake, accession: "b", holder: "A Founder", active: true, as_of: null, shares: null }]} />);
    const [, fund, founder] = within(screen.getByRole("table")).getAllByRole("row");
    expect(fund).toHaveTextContent("7.5%1,099,168,953");
    expect(within(fund).getByRole("link")).toHaveAttribute("href", "https://www.sec.gov/a");
    expect(founder).toHaveTextContent("may seek influence");
    expect(founder).toHaveTextContent("filed ");
  });
});
