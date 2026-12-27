import type { ReactElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/use-company-profile", () => ({ useCompanyProfile: (symbol: string) => ({ data: symbol === "ACME" ? { directors: [{ name: "RAVI KUMAR", designation: "Managing Director" }] } : undefined }) }));

import IpoCompanyCard from "@/components/ipo/IpoCompanyCard";
import IpoLegalCard from "@/components/ipo/IpoLegalCard";
import IpoSummaryCard from "@/components/ipo/IpoSummaryCard";
import type { Ipo, IpoCompanyFacts, IpoPageSection } from "@/lib/ipo";
import { caseAmount, caseRows, companyContact, companyPromoters, companyStory, incorporated, issueSummary, withoutCompanySections } from "@/lib/ipo-company";

const SECTIONS: IpoPageSection[] = [
  { title: "About Acme Industries Ltd.", tables: [], lines: [
    "Incorporated on August 26, 2013, Acme Industries Ltd. makes widgets.", "Product Portfolio:", "Small widgets", "Large widgets",
    "As of June 30, 2026, the Company had 120 permanent employees.", "Competitive Strengths:", "Long customer relationships", "An experienced team",
  ] },
  { title: "Acme IPO Promoter Holding", tables: [], lines: ["Company Promoters: Asha Verma and Kiran Mehta.", "Holding figures below."] },
  { title: "Contact Details", tables: [], lines: ["Acme Industries Ltd. Address", "12, Lake View Road,", "Testpur,Gujarat, 400001", "+91 11 5555 0100", "cs@acme.example"] },
  { title: "IPO Timetable", tables: [], lines: ["Opens on 26 December."] },
];
const FACTS: IpoCompanyFacts = {
  cin: "U28990GJ2013PLC076543", auditors: ["Sample Mehta & Co."],
  directors: [{ name: "Asha Verma", designation: "Managing Director" }, { name: "Sunil Rao", designation: "Independent Director" }, { name: "Meera Nair", designation: "Independent Director" }],
  cases: [
    { party: "company", side: "by", criminal: 0, tax: null, regulatory: null, disciplinary: null, civil: 0, amount: 0 },
    { party: "company", side: "against", criminal: 0, tax: 4, regulatory: 0, disciplinary: null, civil: 1, amount: 29_280_000 },
    { party: "leaders", side: "against", criminal: 0, tax: 1, regulatory: 0, disciplinary: 0, civil: 0, amount: 7_000 },
  ],
  document_kind: "rhp", document_url: "https://nsearchives.nseindia.com/corporate/sample.pdf", document_date: "2026-12-18",
};
const ipo = (over: Partial<Ipo>): Ipo => ({
  slug: "acme", name: "Acme Industries", board: "mainboard", status: "upcoming", price_band_min: 252, price_band_max: 265, lot_size: 56, issue_size_crore: 429.07,
  open_date: "2026-12-28", close_date: "2026-12-30", listing_date: "2027-01-04", min_investment: 14840, min_investment_lots: 1, min_investment_shares: 56, min_investment_category: "Retail",
  fresh_issue_crore: 300, ofs_crore: 129.07, details: { sections: SECTIONS }, documents: [{ kind: "company", label: "Website", url: "https://www.acme.example/" }], company_facts: FACTS, ...over,
} as Ipo);
const show = (ui: ReactElement) => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>);

describe("the company's own story", () => {
  it("is laid out as paragraphs and lists, with its strengths apart", () => {
    const story = companyStory(SECTIONS);
    expect(story.blocks).toEqual([
      { kind: "text", text: "Incorporated on August 26, 2013, Acme Industries Ltd. makes widgets." },
      { kind: "list", heading: "Product Portfolio", items: ["Small widgets", "Large widgets"] },
      { kind: "text", text: "As of June 30, 2026, the Company had 120 permanent employees." },
    ]);
    expect(story.strengths).toEqual(["Long customer relationships", "An experienced team"]);
    expect(incorporated(story, 1999)).toBe("August 26, 2013");
    expect(incorporated({ blocks: [], strengths: [] }, 2013)).toBe("2013");
  });

  it("gives the contact details and promoters, once only on the page", () => {
    expect(companyContact(SECTIONS)).toEqual({ address: "12, Lake View Road, Testpur, Gujarat, 400001", phone: "+91 11 5555 0100", email: "cs@acme.example" });
    expect(companyPromoters(SECTIONS)).toBe("Asha Verma and Kiran Mehta");
    expect(withoutCompanySections(SECTIONS).map((s) => [s.title, s.lines])).toEqual([["Acme IPO Promoter Holding", ["Holding figures below."]], ["IPO Timetable", ["Opens on 26 December."]]]);
  });
});

describe("legal cases", () => {
  it("lists cases against each party, and those a party filed only when there are some", () => {
    expect(caseRows(FACTS.cases).map((r) => [r.label, r.total])).toEqual([["Against the company", 5], ["Against promoters and directors", 1]]);
  });

  it("writes small amounts so they never read as zero", () => {
    expect([29_280_000, 1_720_000, 8_500].map(caseAmount)).toEqual(["₹2.93 Cr", "₹17.2 lakh", "₹8,500"]);
  });

  it("shows only the types there are, and links the document", () => {
    show(<IpoLegalCard ipo={ipo({})} />);
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Cases", "Tax", "Civil", "Total", "Amount involved"]);
    expect(within(screen.getAllByRole("row")[1]).getAllByRole("cell").map((c) => c.textContent)).toEqual(["4", "1", "5", "₹2.93 Cr"]);
    expect(screen.getByRole("link", { name: "red herring prospectus" })).toHaveAttribute("href", FACTS.document_url);
  });

  it("says so when none are pending, and is left out when no count was read", () => {
    const none = show(<IpoLegalCard ipo={ipo({ company_facts: { ...FACTS, cases: [FACTS.cases[0], { ...FACTS.cases[1], tax: 0, civil: 0, amount: 0 }] } })} />);
    expect(none.container).toHaveTextContent("shows no pending cases");
    expect(screen.queryByRole("table")).toBeNull();
    none.unmount();
    expect(show(<IpoLegalCard ipo={ipo({ company_facts: null })} />).container).toHaveTextContent("");
  });
});

describe("About the IPO", () => {
  it("states the issue in plain sentences, in the right tense", () => {
    expect(issueSummary(ipo({}), "2026-12-27")).toEqual([
      "This mainboard IPO is for ₹429.07 crore: ₹300 crore in new shares, which goes to the company, and ₹129.07 crore in shares sold by existing shareholders, which goes to them.",
      "Bidding will run from 28 Dec 2026 to 30 Dec 2026, at ₹252 to ₹265 a share.", "The smallest application is ₹14,840, for 56 shares.", "The shares are due to list on 4 Jan 2027.",
    ]);
    expect(issueSummary(ipo({ status: "listed" }), "2027-01-10")).toEqual([expect.stringContaining("IPO was for"), expect.stringContaining("Bidding ran"), expect.stringContaining("was ₹14,840"), "The shares listed on 4 Jan 2027."]);
  });

  it("leaves the split out when the parts do not add up, and the card when there is little to say", () => {
    expect(issueSummary(ipo({ ofs_crore: 20 }), "2026-12-27")[0]).toBe("This mainboard IPO is for ₹429.07 crore.");
    expect(show(<IpoSummaryCard ipo={ipo({ issue_size_crore: null, open_date: null, min_investment: null, listing_date: "2027-01-04" })} today="2026-12-27" />).container).toHaveTextContent("");
  });
});

describe("About the company", () => {
  it("shows the site, registration, promoters, auditors and board", () => {
    show(<IpoCompanyCard ipo={ipo({})} />);
    expect(screen.getByRole("link", { name: "www.acme.example" })).toHaveAttribute("rel", "noopener noreferrer");
    for (const text of ["Gujarat", "U28990GJ2013PLC076543", "Sample Mehta & Co.", "Asha Verma and Kiran Mehta", "+91 11 5555 0100", "As named in the red herring prospectus of 18 Dec 2026."]) expect(screen.getByText(text)).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Board of directors" })).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.queryByRole("link", { name: /stock page/ })).toBeNull();
  });

  it("falls back to the exchange's board for a listed company, and links its stock page", () => {
    show(<IpoCompanyCard ipo={ipo({ status: "listed", nse_symbol: "ACME", company_facts: null })} />);
    expect(screen.getByText("Ravi Kumar")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ACME stock page/ })).toHaveAttribute("href", "/stock/ACME");
  });

  it("is left out when nothing is known", () => {
    expect(show(<IpoCompanyCard ipo={ipo({ details: null, documents: null, company_facts: null })} />).container).toHaveTextContent("");
  });
});
