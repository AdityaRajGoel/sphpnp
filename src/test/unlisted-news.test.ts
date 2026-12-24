import { describe, expect, it } from "vitest";
import {
  classifyHeadline, companyArchiveQuery, companyDealsQuery, companyNewsQuery, companyStories, dedupeStories, filingStories, nameMatcher, selectStories, titleKey,
  type CompanyStory, type NewsTopic,
} from "../../supabase/functions/_shared/unlisted-news";
import { seedFor, UNLISTED_SEEDS } from "../../supabase/functions/_shared/unlisted-seeds";
import { findListed } from "../../supabase/functions/_shared/unlisted-listed";
import { rankProfileRows } from "../../supabase/functions/_shared/unlisted-profile";

const rss = (...items: Array<[title: string, source: string, date?: string]>) =>
  `<rss><channel>${items.map(([t, s, d], i) => `<item><title>${t} - ${s}</title><link>https://news.google.com/rss/articles/${i}</link><pubDate>${d ?? "Tue, 01 Dec 2026 08:00:00 GMT"}</pubDate><source url="https://x.in">${s}</source></item>`).join("")}</channel></rss>`;

const story = (title: string, published_at: string, topic: NewsTopic = "other"): CompanyStory =>
  ({ title, source: "Mint", url: "https://x.in/a", published_at, topic, kind: "news", title_key: titleKey(title) });

describe("classifyHeadline", () => {
  // Real headlines, December 2025 to December 2026.
  const cases: Array<[NewsTopic, string]> = [
    ["order", "DPA Kandla, GH2 Solar sign MoU to enable Liquid Green Hydrogen export"],
    ["order", "Spray Engineering Devices Secures Contract to Build India's First Boilerless Greenfield Sugar Refinery"],
    ["order", "Jyoti Structures Secures INR 272 Crore LOI from Sterlite Grid 5 for 400 kV Transmission Project"],
    ["deal", "Motilal Oswal Home Finance raises $100 mln from ADB to deepen women-centric lending"],
    ["deal", "Garuda Aerospace Raises $10 Million Pre-IPO Funding At $320 Million Valuation Ahead Of 2027 IPO"],
    ["deal", "KKR to acquire minority stake in BookMyShow"],
    ["deal", "GFCL EV bags $130M to boost India's battery materials ambitions"],
    ["deal", "CCI Approves Merger Of Hinduja Leyland Finance With NDL Ventures"],
    ["ipo", "Arohan Financial Services secures Sebi approval to launch IPO"],
    ["ipo", "Cult.fit gets SEBI nod for IPO plans"],
    ["results", "Airtel Payments Bank's Profit Zooms 139% YoY To ₹28 Cr In Q2"],
    ["results", "PharmEasy parent trims FY26 loss to Rs 520 crore on shift to high-margin businesses"],
    ["rating", "Ind-Ra upgrades ESDS Software's credit rating to 'A' with stable outlook"],
    ["people", "BigBasket appoints former Amazon executive Amit Nanda as CEO; Hari Menon to remain on board"],
    ["people", "Flipkart CEO Kalyan Krishnamurthy to exit Flipkart after a decade"],
    ["business", "Recyclekaro, Uzbekistan's TMK to set up e-waste, battery recycling facility"],
    ["business", "NCDEX launches India's first PRA-based steel scrap futures contract"],
    ["legal", "RBI imposes monetary penalty on Airtel Payments Bank"],
    ["legal", "Zostel seeks revival of 7% OYO stake claim, challenges Delhi HC order ahead of IPO"],
    ["legal", "Bira 91 Faces IBC Action Threat as HNGIL Writes to Investors over INR 11 Crore Dues Default"],
    ["other", "Pankaj Tripathi joins SBI General Insurance as brand ambassador; fronts new campaign"],
    ["other", "BharatPe taps former Bajaj Finance executive Moahit Mittal to lead investments"],
  ];
  it.each(cases)("%s: %s", (topic, title) => expect(classifyHeadline(title)).toBe(topic));
});

describe("companyStories", () => {
  it("keeps headlines that name the company as a whole word, plural or not", () => {
    const xml = rss(["OYO parent's profit jumps 17%", "Inc42"], ["Creative's WOZOYO wins an award", "Mint"], ["A budget hotel story", "Mint"]);
    expect(companyStories(xml, { names: ["OYO"] }).map((s) => s.title)).toEqual(["OYO parent's profit jumps 17%"]);
    expect(nameMatcher(["Onix Renewable"])?.test("work order from Onix Renewables Limited")).toBe(true);
    expect(nameMatcher([])).toBeNull();
  });
  it("drops GMP, advice, dealer, social and profile pages", () => {
    const xml = rss(
      ["Acme IPO GMP today signals 20% gain", "Mint"], ["Acme IPO: should you subscribe?", "Mint"], ["Acme FY26: revenue flat, profit collapsed", "UnlistedSharesHub"],
      ["Acme - 2026 Funding Rounds &amp; List of Investors", "Tracxn"], ["Acme wins an order worth Rs 10 crore", "LinkedIn"], ["Acme sees 34% upside in Tata Steel", "NDTV"],
      ["Acme wins an order worth Rs 10 crore", "Mint"]);
    expect(companyStories(xml, { names: ["Acme"] })).toEqual([expect.objectContaining({ source: "Mint", topic: "order", kind: "news" })]);
  });
  it("applies a company's own rules", () => {
    const xml = rss(["Acme opens a store", "Mint"], ["Tata Steel falls, says Acme", "Mint"], ["Acme profit doubles", "Mint"], ["Godfrey Acme profit doubles", "Mint"]);
    expect(companyStories(xml, { names: ["Acme"], businessOnly: true, subjectOnly: true, exclude: /godfrey/i }).map((s) => s.title)).toEqual(["Acme profit doubles"]);
    expect(companyStories(xml, { names: ["Acme"], require: /store/ }).map((s) => s.title)).toEqual(["Acme opens a store"]);
  });
});

describe("choosing stories", () => {
  it("shows one version of a story several papers ran, but not of two events months apart", () => {
    const kept = dedupeStories([
      story("Two killed after gas exposure at ESL Steel plant in Bokaro", "2026-10-11T08:00:00Z"),
      story("Two killed following gas exposure at ESL Steel plant in Jharkhand", "2026-10-11T04:00:00Z"),
      story("Two killed after gas exposure at ESL Steel plant in Bokaro again", "2026-03-01T08:00:00Z"),
    ]);
    expect(kept.map((s) => s.published_at)).toEqual(["2026-10-11T08:00:00Z", "2026-03-01T08:00:00Z"]);
  });
  it("keeps older orders and deals ahead of newer chatter when there is too much", () => {
    const picked = selectStories([
      story("Zepto riders gather in Pune", "2026-12-20T00:00:00Z"), story("Zepto starts a podcast", "2026-12-19T00:00:00Z"),
      story("Zepto acquires a warehouse firm", "2026-02-01T00:00:00Z", "deal"),
    ], 2);
    expect(picked.map((s) => s.topic)).toEqual(["other", "deal"]);
  });
  it("builds the searches", () => {
    expect(companyNewsQuery(["Hero FinCorp"])).toBe('"Hero FinCorp" when:1y');
    expect(companyDealsQuery(["Bira 91", "B9 Beverages"])).toMatch(/^\("Bira 91" OR "B9 Beverages"\) \(order OR .+\) when:1y$/);
    expect(companyArchiveQuery(["Elofic"], new Date("2026-12-24T10:00:00Z"))).toBe('"Elofic" after:2023-12-24');
  });
});

describe("filingStories", () => {
  const row = (symbol: string, subject: string, summary: string, attachment_url: string | null = "https://www.bseindia.com/x.pdf") => ({ symbol, subject, summary, attachment_url, published_at: "2025-12-23T12:00:00+00:00" });
  const listed = (s: string) => ({ VIKRAN: "Vikran Engineering", FLUOROCHEM: "Gujarat Fluorochemicals" })[s] ?? s;
  it("reads an order and an investment from listed companies' filings", () => {
    const [order] = filingStories([row("VIKRAN", "Announcement under Regulation 30 (LODR)-Award_of_Order_Receipt_of_Order", "We wish to announce that work order accepted on 23rd December 2025 from Onix Renewables Limited of INR 2035.06 Crores.")], ["Onix Renewable"], listed);
    expect(order).toMatchObject({ kind: "filing", topic: "order", source: "BSE filing by Vikran Engineering" });
    expect(order.title).toContain("INR 2035.06 Crores");
    const [deal] = filingStories([row("FLUOROCHEM", "Announcement under Regulation 30 (LODR)-Press Release / Media Release", "Press Release - IFC invests ~US$ 50 million in GFCL EV Products Limited, Subsidiary of the Company")], ["GFCL EV"], listed);
    expect(deal.topic).toBe("deal");
  });
  it("skips product launches on a marketplace, clarifications and filings without a document", () => {
    const rows = [
      row("HAVELLS", "Press Release", "Lloyd Kolors Refrigerator Goes Live on Flipkart"),
      row("SHADOWFAX", "Clarification sought from Shadowfax Technologies Ltd", "quoting Flipkart to acquire a stake"),
      row("X", "Acquisition", "X acquires a stake in Flipkart", null),
    ];
    expect(filingStories(rows, ["Flipkart"], listed)).toEqual([]);
  });
});

describe("hand-checked company list", () => {
  it("falls back to the listed name without its suffix", () => {
    expect(seedFor("new-company", "New Company Limited Unlisted Shares").names).toEqual(["New Company"]);
    expect(seedFor("oravel-stays", "Oravel Stays Limited").names[0]).toBe("OYO");
  });
  it("only holds https websites and searchable names", () => {
    for (const [slug, seed] of Object.entries(UNLISTED_SEEDS)) {
      expect(slug).toMatch(/^[a-z0-9-]+$/);
      expect(seed.names.length, slug).toBeGreaterThan(0);
      expect(seed.names.every((n) => n.length >= 3), slug).toBe(true);
      if (seed.website) expect(seed.website, slug).toMatch(/^https:\/\//);
    }
  });
});

describe("company matching fixes, 24 Dec 2026", () => {
  it("sees a listed company through a plural", () => {
    const nse = [{ symbol: "SBIFUNDS", name: "SBI Funds Management Limited", isin: null }, { symbol: "ESDS", name: "ESDS Software Solution Limited", isin: null }];
    expect(findListed([{ key: "sbi-fund-management", isin: null }, { key: "esds-software-solutions", isin: null }, { key: "sbi-general-insurance", isin: null }], nse).map((m) => m.symbol)).toEqual(["SBIFUNDS", "ESDS"]);
  });
  it("finds a profile stored under a former or split name", () => {
    const rows = [{ isin: null, name_key: "electrosteel-steels" }, { isin: null, name_key: "big-basket" }];
    expect(rankProfileRows("esl-steel", null, rows)).toEqual([rows[0]]);
    expect(rankProfileRows("bigbasket", null, rows)).toEqual([rows[1]]);
  });
});
