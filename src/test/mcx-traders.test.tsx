import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const answer = vi.hoisted(() => ({ rows: [] as object[] }));
vi.mock("@/integrations/supabase/client", () => {
  const query = { select: () => query, order: () => query, limit: () => Promise.resolve({ data: answer.rows, error: null }) };
  return { supabase: { from: () => query } };
});
import McxTraders from "@/components/markets/McxTraders";

const row = (trade_date: string, symbol: string, value_crore: number) => ({ trade_date, symbol, value_crore, own_pct: 62.93, client_pct: 37.07, algo_pct: 64.91 });
const show = () => render(<QueryClientProvider client={new QueryClient()}><McxTraders /></QueryClientProvider>);

describe("who trades on MCX", () => {
  beforeEach(() => { answer.rows = []; });

  it("shows the latest day only", async () => {
    answer.rows = [row("2026-12-24", "GOLD", 100392.24), row("2026-12-24", "CARDAMOM", 0.14), row("2026-12-23", "GOLD", 5)];
    show();
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("rowheader").map((h) => h.textContent)).toEqual(["Gold", "Cardamom"]);
    expect(within(within(table).getAllByRole("row")[1]).getAllByRole("cell").filter((c) => c.textContent).map((c) => c.textContent)).toEqual(["1,00,392", "62.9%", "37.1%", "64.9%"]);
    expect(screen.getByText(/24 Dec 2026/)).toBeInTheDocument();
  });

  it("shows nothing before the first day is stored", async () => {
    const { container } = show();
    await Promise.resolve();
    expect(container).toHaveTextContent("");
  });
});
