import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AnalystFundView from "@/components/stock/AnalystFundView";
import type { TickertapeProfile } from "@/lib/stock-disclosures";

const quarter = (date: string) => ({ date, promoter: 10, fii: 30, dii: 40, mutual_funds: 17, insurance: 13, other_dii: 10, retail: 15, others: 5 });
const profile = { holdings: [quarter("2026-06-30"), quarter("2026-09-30")], top_funds: [], analysts: null, sector: { pe: null, pb: null } } as unknown as TickertapeProfile;

describe("who holds the shares, quarter by quarter", () => {
  it("gives every group of holders a colour of its own, the same in the bar and the key", () => {
    render(<AnalystFundView tickertape={profile} pe={null} />);
    const labels = ["Promoters", "Foreign institutions", "Mutual funds", "Insurance", "Other domestic institutions", "Retail", "Others"];
    const key = labels.map((label) => screen.getAllByRole("listitem").find((li) => li.textContent?.startsWith(label))!.querySelector("[aria-hidden]")!);
    const colour = (el: Element) => [...el.classList].filter((c) => /^(dark:)?bg-/.test(c)).join(" ");
    expect(new Set(key.map(colour)).size).toBe(labels.length);
    const bar = [...screen.getAllByRole("img", { name: /Promoters 10\.0%/ })[0].children];
    expect(bar.map(colour)).toEqual(key.map(colour));
  });
});
