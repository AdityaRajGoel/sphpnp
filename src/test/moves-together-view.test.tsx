import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import MovedWith from "@/components/world/MovedWith";
import PairFigures from "@/components/world/moves/PairFigures";
import type { Series } from "@/lib/moves-together";

const month = (i: number) => `${2022 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
const series = (seed: number, n = 40): Series => new Map(Array.from({ length: n }, (_, i) => [month(i), 100 + ((i * seed) % 11)]));

vi.mock("@/lib/moves-together-data", async (original) => ({
  ...(await original<typeof import("@/lib/moves-together-data")>()),
  getSeries: async (symbols: string[]) => new Map(symbols.map((s, i) => [s, { series: series(s === "GC=F" ? 7 : i + 2), asOf: "2026-12-28" }])),
}));

const shown = (symbol: string) => render(
  <QueryClientProvider client={new QueryClient()}><MemoryRouter><MovedWith symbol={symbol} /></MemoryRouter></QueryClientProvider>,
);

describe("MovedWith", () => {
  it("lists three closest and three least, each linking to the pair", async () => {
    shown("GC=F");
    expect(await screen.findByText("Moved with it least")).toBeInTheDocument();
    const links = screen.getAllByRole("link").map((l) => l.getAttribute("href")!);
    expect(links).toHaveLength(7);
    expect(links.filter((l) => l.includes("a=GC%3DF"))).toHaveLength(6);
    expect(links.some((l) => l.includes("b=GC%3DF"))).toBe(false);
  });
  it("shows nothing for a yield or a pair of foreign currencies", () => {
    expect(shown("^TNX").container).toBeEmptyDOMElement();
    expect(shown("EURUSD=X").container).toBeEmptyDOMElement();
  });
});

describe("PairFigures", () => {
  it("says how many months there are when too few", () => {
    render(<PairFigures a={{ name: "A", series: series(3, 12) }} b={{ name: "B", series: series(5, 12) }} years={5} />);
    expect(screen.getByText("These two share 11 months of moves. At least 24 are needed for a figure.")).toBeInTheDocument();
  });
});
