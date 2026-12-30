import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fundingChange, groupLabel, type Holders } from "@/lib/stock-extras";
import HolderDetail from "@/components/stock/HolderDetail";
import ShareIssues from "@/components/stock/ShareIssues";

const holders: Holders = {
  quarter_end: "2026-09-30", shares: 1000, holders: 91340, public_holders: 91336, public_pct: 50, groups: null,
  named: [{ name: "Example Mutual Fund", group: "MutualFundsOrUTI", pct: 3 }],
  foreign: [{ date: "2026-09-30", held_pct: 37, limit_pct: 74 }],
};
vi.mock("@/lib/stock-extras", async (actual) => ({
  ...(await actual<typeof import("@/lib/stock-extras")>()),
  loadHolders: vi.fn(async () => holders),
  loadShareIssues: vi.fn(async () => [{ kind: "preferential", app_id: "1", allotted_on: "2026-11-04", listed_on: null, shares: 100000, price: 9.45, amount: null, buyers: null, filing_url: null }]),
}));

const show = (node: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>);

describe("fundingChange", () => {
  const days = [{ as_of: "2026-12-28", shares: 110, amount: 2 }, { as_of: "2026-12-21", shares: 100, amount: 1 }];
  it("compares the newest day with the one a week before it", () => {
    expect(fundingChange(days, 7)).toEqual({ since: "2026-12-21", pct: 10 });
  });
  it("says nothing until the history reaches back far enough, or across a long gap", () => {
    expect(fundingChange(days, 30)).toBeNull();
    expect(fundingChange([days[0], { as_of: "2026-11-01", shares: 100, amount: 1 }], 7)).toBeNull();
  });
  it("says nothing across a split or bonus, whose new share count would pass for new borrowing", () => {
    expect(fundingChange(days, 7, "2026-12-23")).toBeNull();
    expect(fundingChange(days, 7, "2026-12-21")).toEqual({ since: "2026-12-21", pct: 10 });
  });
});

describe("holder detail on the stock page", () => {
  it("shows the counts, the share of the limit used and the named holders, and no split it could not check", async () => {
    show(<HolderDetail symbol="AAA" />);
    expect(await screen.findByText(/91,340 shareholders in all/)).toBeInTheDocument();
    expect(screen.getByText(/50\.0% of the limit was used/)).toBeInTheDocument();
    expect(screen.getByText("Example Mutual Fund")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    expect(groupLabel("MutualFundsOrUTI")).toBe("Mutual funds");
  });

  it("leaves out an amount and a number of buyers the filing does not give", async () => {
    show(<ShareIssues symbol="AAA" />);
    expect(await screen.findByText("1,00,000 shares · ₹9.45 a share")).toBeInTheDocument();
  });
});
