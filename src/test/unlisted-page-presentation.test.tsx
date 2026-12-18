import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTerm } from "@/lib/glossary";
import { aboutBlocks, formatFounders, formatIndustry, realParagraphs } from "@/components/unlisted/unlisted-text";

const state = vi.hoisted(() => ({ company: null as unknown, details: null as unknown, profile: null as unknown }));

vi.mock("@/hooks/use-unlisted-companies", () => ({
  useUnlistedCompanies: () => ({ isLoading: false, data: [state.company] }),
  useUnlistedDetails: () => ({ data: state.details }),
  useUnlistedProfile: () => ({ data: state.profile }),
}));
vi.mock("@/lib/ipo", () => ({ getIpos: () => Promise.resolve([]) }));
vi.mock("@/components/Header", () => ({ default: () => null }));
vi.mock("@/components/Footer", () => ({ default: () => null }));
vi.mock("@/components/SEOHead", () => ({ default: () => null }));
vi.mock("@/components/WhatsAppButton", () => ({ default: () => null }));
vi.mock("@/components/VisibleBreadcrumbs", () => ({ default: () => null }));
vi.mock("@/components/PageTransition", () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("@/components/CompanyLogo", () => ({ CompanyLogo: () => null }));

import UnlistedCompanyPage from "@/pages/UnlistedCompanyPage";

const baseCompany = { slug: "acme", name: "Acme Ltd", sector: null, lotSize: 100, indicative: { price: 50, asOf: "2026-12-01" }, own: null };
const emptyFacts = {
  isin: null, cin: null, sector: null, industry: null, face_value: null, book_value: null, shares_outstanding: null, drhp_status: null,
  website: null, headquarters: null, founded_year: null, employees: null, roe: null, debt_to_equity: null, founders: null, parent: null,
};
const profile = (facts: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  summary: [], strengths: [], weaknesses: [], shareholding: [], board: [], management: [], valuation: null, statements: null, web_description: null,
  ...extra, facts: { ...emptyFacts, ...facts },
});

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/unlisted-space/acme"]}>
        <Routes><Route path="/unlisted-space/:slug" element={<UnlistedCompanyPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => { state.company = baseCompany; state.details = null; state.profile = null; });

describe("formatting helpers", () => {
  it("puts an industry list in sentence case, three items at most", () => {
    expect(formatIndustry("information technology, taxi service, aggregator, transport industry")).toBe("Information technology, Taxi service, Aggregator");
  });
  it("capitalises founder names and keeps already-cased text", () => {
    expect(formatFounders("ritesh agarwal, Ankit Jain")).toBe("Ritesh Agarwal, Ankit Jain");
  });
  it("drops token paragraphs", () => {
    expect(realParagraphs(["$16", "Acme", "Acme makes widgets for factories."])).toEqual(["Acme makes widgets for factories."]);
    // Page data that leaked into stored summaries (82 rows, Dec 2026) is never shown; the teaser ending goes too.
    expect(realParagraphs(['PharmEasy is an online pharmacy. ... Read moreb:["$","div",null,{"className":"x"}]'])).toEqual(["PharmEasy is an online pharmacy."]);
    // A dealer page's own heading run into the text is dropped.
    expect(realParagraphs(["Pharmeasy Share Price Full Details About the Company PharmEasy is India's leading digital healthcare platform."])).toEqual(["PharmEasy is India's leading digital healthcare platform."]);
    expect(realParagraphs(["About the Company Zepto runs quick commerce."])).toEqual(["Zepto runs quick commerce."]);
    // Stored text cut mid-word ends at its last sentence; a directory's app plug is dropped.
    expect(realParagraphs(["PharmEasy sells medicines online. These capabilities enable Pharm…"])).toEqual(["PharmEasy sells medicines online."]);
    expect(realParagraphs(["For updated Pharmeasy unlisted share price, please consider downloading and installing our Android App. PharmEasy was founded in 2015."])).toEqual(["PharmEasy was founded in 2015."]);
  });
});

describe("unlisted lot size term", () => {
  it("defines lot size for unlisted shares, not futures", () => {
    const t = getTerm("unlisted-lot-size");
    expect(t?.short).toMatch(/smallest number of shares a dealer usually sells/);
    expect(t?.short).not.toMatch(/futures|options/i);
  });
  it("is the term the price panel uses", () => {
    renderPage();
    const dt = screen.getByText("Lot size").closest("dt") as HTMLElement;
    expect(within(dt).getByRole("button")).toBeTruthy();
    expect(screen.queryByText(/futures or options contract/)).toBeNull();
  });
});

describe("UnlistedCompanyPage presentation", () => {
  it("renders no tile grid when no figure is known", () => {
    renderPage();
    for (const label of ["Sector", "Market cap", "P/E ratio", "52W High", "52W Low", "ISIN"]) expect(screen.queryByText(label)).toBeNull();
    expect(screen.queryByText("Not stated")).toBeNull();
  });

  it("renders only the tiles that have a value", () => {
    state.company = { ...baseCompany, sector: "Fintech" };
    renderPage();
    expect(screen.getByText("Sector")).toBeTruthy();
    expect(screen.queryByText("52W High")).toBeNull();
    expect(screen.queryByText("ISIN")).toBeNull();
  });

  it("shows industry in sentence case and a safe website link", () => {
    state.profile = profile({ industry: "information technology, taxi service, aggregator, transport industry", website: "https://www.acme.com/about" });
    renderPage();
    expect(screen.getByText("Information technology, Taxi service, Aggregator")).toBeTruthy();
    const link = screen.getByRole("link", { name: "acme.com" });
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("never renders token paragraphs and leaves no About heading without text", () => {
    state.details = { about: ["$16"], isin: null, shares_outstanding: null, price_series: [], financials: [], shareholding: null, news: [], fetched_at: null };
    state.profile = profile({ headquarters: "Mumbai" });
    renderPage();
    expect(screen.queryByText("$16")).toBeNull();
    expect(screen.queryByRole("heading", { name: "About the company" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Company facts" })).toBeTruthy();
  });

  it("keeps About with real text and leaves no empty section headings", () => {
    state.details = { about: ["Acme makes widgets for large factories across India."], isin: null, shares_outstanding: null, price_series: [], financials: [], shareholding: null, news: [], fetched_at: null };
    renderPage();
    expect(screen.getByRole("heading", { name: "About the company" })).toBeTruthy();
    for (const h of ["Company facts", "Financials", "In the news", "Strengths and risks", "Board and management"]) expect(screen.queryByRole("heading", { name: h })).toBeNull();
    for (const h of screen.getAllByRole("heading", { level: 2 })) {
      const section = h.closest("section");
      if (section) expect(section.textContent?.replace(h.textContent ?? "", "").trim().length, h.textContent ?? "").toBeGreaterThan(0);
    }
  });

  it("scrolls the financials table inside its card", () => {
    state.details = { about: [], isin: null, shares_outstanding: null, price_series: [], shareholding: null, news: [], fetched_at: null,
      financials: [{ year: 2025, revenue: 10, ebitda: 2, pat: 1, eps: 1, net_worth: 5, borrowings: 1, roe: 5, roce: 6 }] };
    renderPage();
    const table = screen.getByRole("table");
    expect(table.parentElement?.className).toContain("overflow-x-auto");
  });

  it("keeps the compliance wording", () => {
    renderPage();
    expect(screen.getByText("Estimated market price per share")).toBeTruthy();
    expect(screen.getByText("Contact for live price and availability")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/in stock|\bavailable\b/i);
  });
});

describe("aboutBlocks", () => {
  it("turns a short unpunctuated line before a paragraph into a subheading", () => {
    expect(aboutBlocks([
      "1. What It Does",
      "AirLife Gases is a Pune-headquartered supplier of helium and specialty gases.",
      "2. Business Model & Revenue Streams",
      "Direct molecule supply: long-term helium contracts.",
    ])).toEqual([
      { kind: "heading", text: "What It Does" },
      { kind: "text", text: "AirLife Gases is a Pune-headquartered supplier of helium and specialty gases." },
      { kind: "heading", text: "Business Model & Revenue Streams" },
      { kind: "text", text: "Direct molecule supply: long-term helium contracts." },
    ]);
  });

  it("drops a heading that only repeats the section title, and keeps a last short line as text", () => {
    expect(aboutBlocks(["About Cochin International Airport Limited (CIAL)", "CIAL runs the airport at Kochi.", "Founded 1994"])).toEqual([
      { kind: "text", text: "CIAL runs the airport at Kochi." },
      { kind: "text", text: "Founded 1994" },
    ]);
  });
});
