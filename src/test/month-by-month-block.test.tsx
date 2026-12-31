import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MonthsBody } from "@/components/world/MonthByMonthView";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import MonthByMonth from "@/components/world/MonthByMonth";
import { monthByMonth } from "@/lib/month-by-month";

vi.mock("@/components/ui/WhenNear", () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("@/lib/moves-together-data", () => ({
  USD: "INR=X",
  // Rupees per dollar: levels far under the ₹1 lakh series' smallest.
  getSeries: async () => new Map([["INR=X", { series: new Map(Array.from({ length: 40 }, (_, i) => [`${2023 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`, 80 + i])), asOf: "2026-04-30" }]]),
}));
vi.mock("@/components/ui/card", () => ({ Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

function rising(from: number, months: number) {
  return new Map(Array.from({ length: months }, (_, i) => [`${from + Math.floor((i + 11) / 12)}-${String(((i + 11) % 12) + 1).padStart(2, "0")}`, 100000 * 1.01 ** i]));
}

describe("the month by month block", () => {
  it("lists twelve months with their counts, and opens the grid from a button", () => {
    render(<MonthsBody table={monthByMonth(rising(2019, 85), "2026-12")!} name="Gold" source="From a source." />);
    expect(screen.getAllByRole("listitem")).toHaveLength(12);
    expect(screen.getAllByText("rose in 6 of 6 years,").length).toBeGreaterThan(0);
    expect(screen.getByText("December 2026 so far:")).toBeInTheDocument();
    const button = screen.getByRole("button", { name: "Show every month, year by year" });
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
  });

  it("shows only the grid when there are fewer than five full years", () => {
    render(<MonthsBody table={monthByMonth(rising(2023, 28), null)!} name="Nifty IT" source="From a source." />);
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText("Years it rose")).not.toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
  });
});

describe("the dollar's block", () => {
  it("shows the dollar's months although a dollar costs well under a thousand rupees", async () => {
    render(<QueryClientProvider client={new QueryClient()}><MonthByMonth symbol="INR=X" name="US dollar" stats={null} /></QueryClientProvider>);
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });
});
