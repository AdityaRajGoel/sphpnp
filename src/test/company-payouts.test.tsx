import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import CompanyPayouts from "@/components/world/CompanyPayouts";
import { nextDividend, type Company, type Profile } from "@/lib/world-instruments";

const company = { dividends: [["2026-10-05", 0.41]], splits: [], dividend_currency: "USD" } as unknown as Company;
const next = { ex: "2026-12-30", paid: "2027-01-20" };

describe("the next dividend", () => {
  it("counts until its ex-dividend day has passed, and is absent from a profile stored earlier", () => {
    const profile = { dividend: next } as Profile;
    expect(nextDividend(profile, "2026-12-30")).toEqual(next);
    expect(nextDividend(profile, "2026-12-31")).toBeNull();
    expect(nextDividend({} as Profile)).toBeNull();
    expect(nextDividend(null)).toBeNull();
  });
  it("stands above the past ones", () => {
    render(<CompanyPayouts company={company} next={next} />);
    expect(screen.getByText(/Next ex-dividend date/)).toHaveTextContent("paid on");
    expect(screen.getByText("Latest dividends")).toBeInTheDocument();
  });
  it("shows for a company that has never paid one", () => {
    render(<CompanyPayouts company={{ ...company, dividends: [], dividend_currency: null } as Company} next={next} />);
    expect(screen.getByText(/Next ex-dividend date/)).toBeInTheDocument();
  });
  it("is left out when none is set", () => {
    render(<CompanyPayouts company={company} />);
    expect(screen.queryByText(/Next ex-dividend date/)).toBeNull();
  });
});
