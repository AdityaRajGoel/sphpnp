import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import FpiRun from "@/components/sectors/FpiRun";
import FpiSectorTable from "@/components/markets/FpiSectorTable";
import { shade } from "@/components/markets/fpi-sector-parts";
import { sectorHistory, sectorPageFor, type HistoryRow } from "@/lib/fpi-sector-history";

const row = (fortnight_end: string, sector: string, net: number): HistoryRow => ({ fortnight_end, sector, equity_net_cr: net, equity_auc_cr: 50 });
const ROWS = ["Power", "Diversified", "Total"].flatMap((s) => [row("2026-11-30", s, -7), row("2026-12-15", s, 9)]);

describe("sector links", () => {
  it("points at our page only where the NSDL sector is wholly part of ours", () => {
    expect(sectorPageFor("Power")).toBe("/sectors/energy");
    expect(sectorPageFor("Healthcare")).toBe("/sectors/pharma");
    expect(sectorPageFor("Financial Services")).toBeNull();
    expect(sectorPageFor("Diversified")).toBeNull();
  });
});

describe("blocks", () => {
  it("marks selling with a dashed edge", () => {
    expect(shade(-5, 10)).toContain("border-dashed");
    expect(shade(5, 10)).not.toContain("border-dashed");
  });
  it("renders the grid with signed figures", () => {
    render(<MemoryRouter><FpiSectorTable history={sectorHistory(ROWS, null)!} periodLabel="12 months" /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "Power" })).toHaveAttribute("href", "/sectors/energy");
    expect(screen.getAllByText("−7").length).toBeGreaterThan(0);
  });
  it("shows a sector page its own NSDL lines, and nothing for an unmapped sector", () => {
    const { container, unmount } = render(<FpiRun rows={ROWS} sector="Energy" />);
    expect(screen.getByText("Bought in the latest fortnight")).toBeInTheDocument();
    expect(container).not.toHaveTextContent("Diversified");
    unmount();
    expect(render(<FpiRun rows={ROWS} sector="Bank" />).container).toBeEmptyDOMElement();
  });
});
