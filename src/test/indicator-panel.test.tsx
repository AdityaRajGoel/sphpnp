import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import IndicatorPanel from "@/components/early/IndicatorPanel";
import { SECTORS, type Indicator, type Metric } from "@/lib/early-numbers";

// jsdom has no layout, so the chart is left out; the browser tests draw it.
vi.mock("@/components/economy/TrendChart", () => ({ default: () => null }));

const life = SECTORS[0], general = SECTORS[1], cards = SECTORS[2];
const row = (symbol: string, metric: Metric, points: Indicator["points"]): Indicator => ({ symbol, metric, points });
const months = (value: number, yearAgo: number): Indicator["points"] => ["2026-07-01", "2026-08-01", "2026-09-01", "2026-10-01", "2026-11-01"].map((m) => [m, value, yearAgo]);

it("shows the quarter so far, the industry share and past quarters beside reported sales", () => {
  render(<IndicatorPanel symbol="LICI" name="LIC" sector={life} sales={new Map([["2026-09-01", 9.9]])}
    rows={[row("LICI", "life_premium", months(200, 160)), row("LICI", "life_policies", months(50, 100)), row("*", "life_premium", months(400, 400))]} />);
  expect(screen.getByRole("heading", { name: "October and November 2026" })).toBeInTheDocument();
  expect(screen.getByText("50.0%")).toBeInTheDocument();
  const table = screen.getByRole("table");
  expect(within(table).getByRole("row", { name: /Jul to Sep 2026/ })).toHaveTextContent("₹600 crore+25.0%+9.9%");
  expect(within(table).getByRole("row", { name: /Oct and Nov 2026/ })).toHaveTextContent("—");
  fireEvent.click(screen.getByRole("button", { name: "Policies sold" }));
  expect(within(screen.getByRole("table")).getByRole("row", { name: /Jul to Sep 2026/ })).toHaveTextContent("150−50.0%");
});

it("leaves out a line of business the insurer does not have", () => {
  const zero = months(0, 0);
  render(<IndicatorPanel symbol="STARHEALTH" name="Star Health" sector={general}
    rows={[row("STARHEALTH", "general_premium", [["2026-04-01", 100, 80]]), row("STARHEALTH", "general_motor", zero), row("STARHEALTH", "general_health", [["2026-04-01", 99, 79]])]} />);
  expect(screen.getByRole("button", { name: "Health premium" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Motor premium" })).toBeNull();
});

it("does not set a bank's cards beside the whole bank's sales", () => {
  render(<IndicatorPanel symbol="HDFCBANK" name="HDFC Bank" sector={cards} sales={new Map([["2026-09-01", 9.9]])} rows={[row("HDFCBANK", "card_spend", months(200, 160))]} />);
  expect(screen.queryByText(/Reported sales/)).toBeNull();
});

it("draws nothing without figures", () => {
  const { container } = render(<IndicatorPanel symbol="LICI" name="LIC" sector={life} rows={[]} />);
  expect(container).toBeEmptyDOMElement();
});
