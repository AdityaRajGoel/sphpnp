import { describe, expect, it } from "vitest";
import { foreignOnly, indianMedians, pairForIndia, pairsForWorld, rowsOfSector } from "@/lib/sector-pairs";
import type { MetricRow } from "@/lib/screener-metrics";
import type { ListedStock } from "@/lib/world-stocks";

const row = (sector: string, pe: number, dividend: number | null): MetricRow =>
  ({ symbol: `${sector}${pe}`, quote: { sector, name: `${sector}${pe}`, pe, price: 10, change_pct: 1, market_cap: 100 }, fundamentals: { dividend_yield: dividend }, risk: null, scores: null }) as unknown as MetricRow;

describe("sector pairs", () => {
  it("leaves out sectors with no honest match", () => {
    expect(pairForIndia("IT")?.world).toBe("technology");
    expect(pairForIndia("Infra")).toBeUndefined();
    expect(pairsForWorld("financials").map((p) => p.india)).toEqual(["Banking", "NBFC", "Insurance"]);
    expect(pairsForWorld("utilities")).toEqual([]);
  });

  it("takes medians of profitable companies for P/E and of held yields only", () => {
    const rows = [row("IT", 10, 0), row("IT", 20, 2), row("IT", -5, null), row("Pharma", 90, 1)];
    const own = rowsOfSector(rows, "IT");
    const medians = indianMedians(own);
    expect(medians).toMatchObject({ companies: 3, pe: 15, dividendYield: 1 });
    expect(indianMedians([])).toMatchObject({ companies: 0, pe: null, year: null, dividendYield: null, pricedOn: null });
  });

  it("does not call an Indian company's New York listing foreign", () => {
    const stocks = ["AAPL", "INFY", "MSFT", "WIT", "NVDA", "TSM", "AVGO", "ORCL"].map((symbol) => ({ symbol }) as ListedStock);
    expect(foreignOnly(stocks).map((s) => s.symbol)).toEqual(["AAPL", "MSFT", "NVDA", "TSM", "AVGO"]);
  });
});
