import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import MonthlyEconomy from "@/components/world/MonthlyEconomy";

vi.mock("@/lib/monthly-economy", async (original) => ({
  ...(await original<typeof import("@/lib/monthly-economy")>()),
  getMonthlyEconomy: async (code: string) => ({
    newest: {},
    points: code === "ARE" ? [] : [{ series: `OECDCPI:${code}`, period: "2025-11-01", value: 2.7, change_pct: null }, { series: `OECDCPI:${code}`, period: "2026-11-01", value: 3.677, change_pct: null }],
  }),
}));

// jsdom has no layout, which the charts ask for.
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

const show = (code: string) => render(<QueryClientProvider client={new QueryClient()}><MonthlyEconomy code={code} place="US" /></QueryClientProvider>);

describe("the monthly figures section", () => {
  it("shows each figure with the month it is for, and credits the OECD", async () => {
    show("USA");
    expect(await screen.findByText("3.7%")).toBeInTheDocument();
    expect(screen.getByText("Nov 2026")).toBeInTheDocument();
    expect(screen.getByText("Nov 2025")).toBeInTheDocument();
    expect(screen.getByText(/Figures from the OECD/)).toBeInTheDocument();
    expect(screen.queryByText("Unemployment")).not.toBeInTheDocument();
  });
  it("is left out for a country without figures", async () => {
    const { container } = show("ARE");
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(container).toBeEmptyDOMElement();
  });
});
