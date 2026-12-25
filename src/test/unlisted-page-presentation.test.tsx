import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTerm } from "@/lib/glossary";
import { aboutBlocks, formatFounders, formatIndustry, realParagraphs } from "@/components/unlisted/unlisted-text";

const state = vi.hoisted(() => ({ company: null as unknown, details: null as unknown, profile: null as unknown, news: [] as unknown[], filings: null as unknown, registers: null as unknown, ipos: [] as unknown[], history: [] as unknown[], links: null as unknown, figures: [] as unknown[] }));

vi.mock("@/hooks/use-unlisted-companies", () => ({
  useUnlistedCompanies: () => ({ isLoading: false, data: [state.company] }),
  useUnlistedDetails: () => ({ data: state.details }),
  useUnlistedProfile: () => ({ data: state.profile }),
  useUnlistedNews: () => ({ data: state.news }),
  useUnlistedRegisters: () => ({ data: state.registers }),
  useUnlistedIpoFilings: () => ({ data: state.filings }),
  useUnlistedPriceHistory: () => ({ data: state.history }),
}));
vi.mock("@/hooks/useCompanyLinks", () => ({ useCompanyLinks: () => state.links }));
vi.mock("@/lib/business-peers", () => ({ loadFigures: () => Promise.resolve(state.figures) }));
vi.mock("@/lib/ipo", () => ({ getIpos: () => Promise.resolve(state.ipos) }));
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

beforeEach(() => { state.company = baseCompany; state.details = null; state.profile = null; state.news = []; state.filings = null; state.registers = null; state.ipos = []; state.history = []; state.links = null; state.figures = []; });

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
    // The sector is in the header, so no "Key figures" card is left holding only that.
    expect(screen.getByText("Unlisted share · Fintech")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Key figures" })).toBeNull();
    expect(screen.queryByText("52W High")).toBeNull();
    expect(screen.queryByText("ISIN")).toBeNull();
  });

  it("shows the ISIN once, in Company facts when there is a profile", () => {
    state.details = { about: [], isin: "INE000A01001", shares_outstanding: null, price_series: [], financials: [], shareholding: null, news: [], fetched_at: null };
    state.profile = profile({ isin: "INE000A01001", headquarters: "Mumbai" });
    renderPage();
    expect(screen.getAllByText("INE000A01001")).toHaveLength(1);
  });

  it("does not repeat a directory's \"Not Filed\" beside an offer document filed with SEBI", () => {
    state.profile = profile({ drhp_status: "Not Filed", headquarters: "Mumbai" });
    const { unmount } = renderPage();
    expect(screen.getByText("Not Filed")).toBeTruthy();
    unmount();
    state.filings = { name: "Acme Ltd", filings: [{ kind: "drhp", filed_on: "2025-11-28", url: "https://www.sebi.gov.in/filings/acme.html" }] };
    renderPage();
    expect(screen.queryByText("Not Filed")).toBeNull();
  });

  it("offers no unlisted deal for a company whose IPO has listed", async () => {
    state.ipos = [{ slug: "acme-ltd", name: "Acme Ltd", status: "listed", listing_date: "2026-08-11", listing_exchanges: "BSE SME" }];
    renderPage();
    expect(await screen.findByText("Already listed")).toBeTruthy();
    expect(screen.getByText(/Acme Ltd listed on BSE SME on 11 Aug 2026/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Open the IPO page/ }).getAttribute("href")).toBe("/ipo/acme-ltd");
    expect(screen.queryByRole("link", { name: /Contact for live price/ })).toBeNull();
    expect(screen.queryByText("Estimated market price per share")).toBeNull();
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

const story = (topic: string, title: string, extra: Record<string, unknown> = {}) => ({ topic, title, kind: "news", source: "Mint", url: `https://news.example/${encodeURIComponent(title)}`, published_at: "2026-11-02T04:00:00Z", ...extra });

describe("news, orders and deals", () => {
  it("opens on the stories with a subject, and filters by it", () => {
    state.news = [
      story("order", "Acme wins Rs 200 crore order"),
      story("deal", "Acme raises $20 million", { kind: "filing", source: "BSE filing by Big Parent Ltd" }),
      story("other", "Acme at the trade fair"),
    ];
    renderPage();
    expect(screen.getByText("Acme wins Rs 200 crore order")).toBeTruthy();
    expect(screen.getByText(/^BSE filing by Big Parent Ltd/)).toBeTruthy();
    expect(screen.queryByText("Acme at the trade fair")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Orders and contracts/ }));
    expect(screen.queryByText("Acme raises $20 million")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^All/ }));
    expect(screen.getByText("Acme at the trade fair")).toBeTruthy();
  });

  it("shows eight at first and the rest on request", () => {
    state.news = Array.from({ length: 12 }, (_, i) => story("order", `Acme wins order number ${i}`));
    renderPage();
    expect(screen.getAllByText(/Acme wins order number/)).toHaveLength(8);
    fireEvent.click(screen.getByRole("button", { name: "Show all 12" }));
    expect(screen.getAllByText(/Acme wins order number/)).toHaveLength(12);
  });

  it("says so when nothing names the company", () => {
    renderPage();
    expect(screen.getByText(/no news or exchange filings naming Acme Ltd/)).toBeTruthy();
  });
});

describe("what the company says and files", () => {
  it("quotes the company's own page with a link, and links its annual reports", () => {
    state.profile = profile({}, { site_about: { paragraphs: ["Acme makes widgets in Pune."], url: "https://www.acme.com/about-us" }, investor_page: "https://www.acme.com/investors" });
    renderPage();
    expect(screen.getByRole("heading", { name: "About the company" })).toBeTruthy();
    expect(screen.getByText("Acme makes widgets in Pune.").closest("blockquote")).toBeTruthy();
    expect(screen.getByRole("link", { name: /acme\.com/ }).getAttribute("href")).toBe("https://www.acme.com/about-us");
    expect(screen.getByRole("link", { name: "Investor page" }).getAttribute("href")).toBe("https://www.acme.com/investors");
    expect(screen.queryByText("Little is published about this company")).toBeNull();
  });

  it("says when little is published, and where the accounts are filed", () => {
    renderPage();
    expect(screen.getByText("Little is published about this company")).toBeTruthy();
    expect(screen.getByRole("link", { name: "MCA portal" })).toBeTruthy();
  });

  it("lists SEBI offer documents newest first and drops links to other sites", () => {
    const filing = (kind: string, filed_on: string, url: string) => ({ kind, detail: "", filed_on, url, extra_links: [] });
    state.filings = { key: "acme", name: "Acme Ltd", stage: "udrhp_filed", first_filed_on: "2026-01-02", latest_filed_on: "2026-09-02", ipo_slug: null, filings: [
      filing("drhp", "2026-01-02", "https://www.sebi.gov.in/a.html"), filing("udrhp", "2026-09-02", "https://www.sebi.gov.in/b.html"), filing("other", "2026-09-03", "https://evil.example/c"),
    ] };
    renderPage();
    const section = screen.getByRole("region", { name: "IPO documents filed with SEBI" });
    const links = within(section).getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(links).toEqual(["https://www.sebi.gov.in/b.html", "https://www.sebi.gov.in/a.html", "/ipo"]);
    // An offer document is the fullest account of a company there is.
    expect(screen.queryByText("Little is published about this company")).toBeNull();
  });
});

describe("company registration", () => {
  const lei = {
    lei: "335800TESTTESTTEST01", name: "ACME HOLDINGS LIMITED", cin: "U74899DL1991PLC046774", address: "PLOT 5,SECTOR 9,DELHI", registered: "1991-12-16", status: "ACTIVE",
    direct_parent: { name: "BIG PARENT LIMITED", country: "IN" }, ultimate_parent: { name: "BIG PARENT LIMITED", country: "IN" },
  };
  const section = () => screen.getByRole("heading", { name: "Company registration" }).closest("section") as HTMLElement;

  it("shows the registered name, age, owner and office, once each, with the index credited", () => {
    state.registers = { lei, leiUrl: "https://search.gleif.org/#/record/335800TESTTESTTEST01", mca: null, mcaUrl: null };
    renderPage();
    const s = within(section());
    for (const text of ["Acme Holdings Limited", "16 Dec 1991", "Public limited company", "Delhi", "Plot 5, Sector 9, Delhi"]) expect(s.getByText(text)).toBeTruthy();
    expect(s.getAllByText("Big Parent Limited")).toHaveLength(1);
    expect(s.getByRole("link", { name: "Global LEI Index" }).getAttribute("rel")).toBe("noopener noreferrer");
    expect(s.queryByText("Paid-up capital")).toBeNull();
  });

  it("credits the Ministry, the dataset and the licence when its figures are shown", () => {
    const mca = { cin: "U74899DL1991PLC046774", name: "ACME HOLDINGS LIMITED", status: "ACTIVE", company_class: "Public", category: null, registered: "1991-12-16", authorised_capital: 2.5e9, paid_up_capital: 1.273e9, roc: null, address: null, activity: null };
    state.registers = { lei: null, leiUrl: null, mca, mcaUrl: "https://www.data.gov.in/catalog/company-master-data" };
    renderPage();
    const s = within(section());
    expect(s.getByText("Paid-up capital").nextSibling?.textContent).toContain("127");
    expect(s.getByRole("link", { name: "Government Open Data License - India" })).toBeTruthy();
    expect(s.getByRole("link", { name: "Company Master Data" })).toBeTruthy();
    expect(section().textContent).toContain("Ministry of Corporate Affairs");
  });

  it("is absent when no register holds the company", () => {
    state.registers = { lei: null, leiUrl: null, mca: null, mcaUrl: null };
    renderPage();
    expect(screen.queryByRole("heading", { name: "Company registration" })).toBeNull();
  });
});

describe("what the page adds beside the company's own figures", () => {
  const year = (y: number, revenue: number | null, pat: number) => ({ year: y, revenue, ebitda: null, pat, eps: null, net_worth: null, borrowings: null, roe: null, roce: null });
  const details = (over: object) => ({ about: [], isin: null, shares_outstanding: null, price_series: [], financials: [], shareholding: null, fetched_at: null, ...over });

  it("works out growth and margin, and drops a row no year has a figure for", () => {
    state.details = details({ financials: [year(2026, 200, 20), year(2025, 100, -5)] });
    renderPage();
    const table = screen.getByRole("heading", { name: "Financials" }).closest("section")!;
    const row = (name: RegExp) => within(table).getByRole("rowheader", { name }).closest("tr")!;
    expect(within(row(/^Revenue growth/)).getAllByRole("cell").map((c) => c.textContent)).toEqual(["100.0%", "–"]);
    expect(within(row(/^Net margin/)).getAllByRole("cell").map((c) => c.textContent)).toEqual(["10.0%", "-5.0%"]);
    expect(within(table).queryByRole("rowheader", { name: /^EBITDA/ })).toBeNull();
  });

  it("names the listed companies that report business with it", () => {
    const link = { filer: "FLUOROCHEM", filer_name: "Gujarat Fluorochemicals Limited", target_kind: "unlisted", target: "acme", target_name: "Acme Ltd", relationship: "Fellow subsidiary", deals: [{ type: "Sale of goods", amount: 5e7 }], by_subsidiary: false, period_end: "2026-09-30", source_url: null };
    state.links = { named: [], namedBy: [link] };
    renderPage();
    expect(screen.getByRole("link", { name: "Gujarat Fluorochemicals" })).toHaveAttribute("href", "/stock/FLUOROCHEM");
  });

  it("shows listed and unlisted companies in the same business", async () => {
    state.company = { ...baseCompany, slug: "zepto", name: "Zepto" };
    state.figures = [{ symbol: "SWIGGY", name: "Swiggy Limited", sub_industry: null, close: 400, change_pct: 1, market_cap_cr: 90000, pe: null, high_52: 500, low_52: 300, trade_date: "2026-12-24" }];
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={["/unlisted-space/zepto"]}>
          <Routes><Route path="/unlisted-space/:slug" element={<UnlistedCompanyPage />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("heading", { name: "Others in quick commerce and online retail" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Swiggy" })).toHaveAttribute("href", "/stock/SWIGGY");
  });
});
