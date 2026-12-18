import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { detailDocuments, factRowsFromLines, parseChittorgarhDetail, peerSummary, parseChittorgarhSubscription, parseIndianDate, parseCroreAmount, subscriptionUrl } from "../../supabase/functions/_shared/ipo-detail";
import { parseChittorgarh } from "../../supabase/functions/_shared/ipo-parse";

/*
 * Chittorgarh's per-issue page, captured 2026-09-10 for three issues: an
 * upcoming mainboard issue with an offer for sale (Jindal Supreme), a live
 * mainboard issue with anchor investors (Rentomojo) and an upcoming SME issue
 * (Axiom Gas Engineering).
 *
 * The list pages the IPO sync already reads carry a lot size and a price band
 * but no minimum investment - and lot x price is not the minimum: an SME
 * application must be at least two lots, so Axiom's minimum is Rs 2,12,000,
 * twice what one lot at the upper band would say. The rule under test is that
 * the minimum comes from the row the issue page publishes, never from
 * arithmetic.
 */

const page = (name: string) => readFileSync(`src/test/fixtures/ipo/chittorgarh-detail-${name}.html`, "utf-8");

describe("parseIndianDate", () => {
  it("reads Chittorgarh's weekday dates", () => {
    expect(parseIndianDate("Wed, Sep 16, 2026")).toBe("2026-09-16");
    expect(parseIndianDate("Fri, Sep 25, 2026 T")).toBe("2026-09-25");
    expect(parseIndianDate("not a date")).toBeNull();
  });
});

describe("parseCroreAmount", () => {
  it("reads the rupee-crore figure out of a share-count cell", () => {
    expect(parseCroreAmount("1,34,28,000 shares (agg. up to ₹ 125 Cr)")).toBe(125);
    expect(parseCroreAmount("3,10,80,978 shares (agg. up to ₹1,256 Cr)")).toBe(1256);
    expect(parseCroreAmount("4,02,82,620 shares")).toBeNull();
  });
});

describe("parseChittorgarhDetail - minimum investment", () => {
  it("takes a mainboard issue's retail minimum as published", () => {
    const d = parseChittorgarhDetail(page("jindal-supreme"));
    expect(d.facts.min_investment).toEqual({ category: "Retail", lots: 1, shares: 161, amount: 14973 });
  });

  it("takes an SME issue's two-lot minimum rather than one lot at the upper band", () => {
    const d = parseChittorgarhDetail(page("axiom-sme"));
    expect(d.facts.min_investment).toEqual({ category: "Individual investors (IND)", lots: 2, shares: 4000, amount: 212000 });
  });
});

describe("parseChittorgarhDetail - issue facts", () => {
  const d = parseChittorgarhDetail(page("jindal-supreme"));

  it("reads the issue structure", () => {
    expect(d.facts).toMatchObject({
      face_value: 10,
      lot_size: 161,
      price_band_min: 88,
      price_band_max: 93,
      issue_type: "Bookbuilding IPO",
      sale_type: "Fresh capital cum OFS",
      listing_exchanges: "BSE, NSE",
      issue_size_crore: 125,
      fresh_issue_crore: 100,
      ofs_crore: 25,
    });
  });

  it("reads the timetable", () => {
    expect(d.facts).toMatchObject({
      open_date: "2026-09-16",
      close_date: "2026-09-18",
      allotment_date: "2026-09-21",
      refund_date: "2026-09-22",
      credit_date: "2026-09-22",
      listing_date: "2026-09-23",
    });
  });

  it("reads the registrar and lead managers without the site's own links", () => {
    expect(d.facts.registrar).toBe("Bigshare Services Pvt.Ltd.");
    expect(d.facts.lead_managers).toEqual(["Sarthi Capital Advisors Pvt.Ltd."]);
  });

  it("lists every lead manager of a syndicated issue", () => {
    expect(parseChittorgarhDetail(page("rentomojo")).facts.lead_managers).toEqual([
      "Motilal Oswal Investment Advisors Ltd.", "Axis Capital Ltd.", "IIFL Capital Services Ltd.",
    ]);
  });

  it("reads promoter holding before and after the issue", () => {
    expect(d.facts).toMatchObject({ promoter_holding_pre: 100, promoter_holding_post: 73.68 });
  });
});

describe("parseChittorgarhDetail - every section", () => {
  it("keeps each section of the page with its tables and text", () => {
    const d = parseChittorgarhDetail(page("rentomojo"));
    const titles = d.sections.map((s) => s.title);
    for (const expected of [
      "IPO Details", "IPO Timetable (Tentative)", "Issue Reservation", "IPO Lot Size", "IPO Anchor Investors",
      "About Rentomojo Ltd.", "Company Financials (Restated)", "IPO Objects of the Issue",
      "Key Performance Indicator (KPI)", "IPO Valuation", "Shareholding Structure",
      "Offer For Sale - Selling Shareholders", "IPO Registrar", "IPO Lead Manager(s)",
    ]) expect(titles).toContain(expected);
    // The site's FAQ and message board are boilerplate, not facts about the issue.
    expect(titles.some((t) => /FAQ|Message Board/i.test(t))).toBe(false);
  });

  it("keeps a table's rows as the page prints them", () => {
    const fin = parseChittorgarhDetail(page("jindal-supreme")).sections.find((s) => s.title.startsWith("Company Financials"))!;
    expect(fin.tables[0][0]).toEqual(["Period Ended", "30 Jun 2026", "31 Mar 2026", "31 Mar 2025", "31 Mar 2024"]);
    expect(fin.tables[0].find((row) => row[0] === "Profit After Tax")).toEqual(["Profit After Tax", "8.28", "22.53", "24.27", "12.87"]);
  });

  it("folds the untitled continuation table into the section above it", () => {
    const details = parseChittorgarhDetail(page("jindal-supreme")).sections.find((s) => s.title === "IPO Details")!;
    const labels = details.tables.flat().map((row) => row[0]);
    expect(labels).toContain("Face Value");
    expect(labels).toContain("Fresh Issue");
  });

  it("ignores the site's menu headings that come before the issue's own sections", () => {
    const menu = "<h2>IPO Insights</h2><ul><li>Current IPOs</li></ul><h2>Stock Broker Reviews</h2><p>Zerodha</p><h2>About Chittorgarh City</h2><p>Fort</p>";
    const titles = parseChittorgarhDetail(menu + page("jindal-supreme")).sections.map((s) => s.title);
    expect(titles[0]).toBe("IPO Details");
    expect(titles).not.toContain("Stock Broker Reviews");
  });

  it("drops the site's navigation links from text sections", () => {
    const leads = parseChittorgarhDetail(page("rentomojo")).sections.find((s) => s.title === "IPO Lead Manager(s)")!;
    expect(leads.lines.some((l) => /Reports|Performance/.test(l))).toBe(false);
  });
});

describe("parseChittorgarh detail links", () => {
  it("keeps each list row's link to its issue page", () => {
    const html = readFileSync("src/test/fixtures/ipo/chittorgarh-mainboard.html", "utf-8");
    const jindal = parseChittorgarh(html, "mainboard").rows.find((r) => r.slug.startsWith("jindal-supreme"))!;
    expect(jindal.detail_url).toBe("https://www.chittorgarh.com/ipo/jindal-supreme-ipo/2803/");
  });
});

describe("parseChittorgarhSubscription", () => {
  const sub = (name: string) => readFileSync(`src/test/fixtures/ipo/chittorgarh-subscription-${name}.html`, "utf-8");

  it("reads each category's subscription multiple and the total", () => {
    // Rentomojo, captured mid-issue on Sep 10, 2026.
    expect(parseChittorgarhSubscription(sub("rentomojo"))).toEqual({
      total: 4.71,
      qib: 0.45,
      nii: 11.6,
      retail: 4.2,
      employee: 4.25,
      categories: [
        { category: "Qualified Institutional", times: 0.45 },
        { category: "Non Institutional", times: 11.6 },
        { category: "Retail Individual", times: 4.2 },
        { category: "Employee Reservations", times: 4.25 },
        { category: "Total Subscription", times: 4.71 },
      ],
      // "as of Sep 10, 2026 17:09" is Indian time.
      as_of: "2026-09-10T11:39:00.000Z",
    });
  });

  it("has nothing for an issue that has not opened, rather than zeros", () => {
    expect(parseChittorgarhSubscription(sub("jindal-supreme"))).toBeNull();
  });
});

describe("subscriptionUrl", () => {
  it("is the issue page's subscription counterpart", () => {
    expect(subscriptionUrl("https://www.chittorgarh.com/ipo/rentomojo-ipo/2971/"))
      .toBe("https://www.chittorgarh.com/ipo_subscription/rentomojo-ipo/2971/");
  });

  it("refuses anything that is not a Chittorgarh issue page", () => {
    expect(subscriptionUrl("https://evil.example/ipo/x/1/")).toBeNull();
  });
});

describe("detailDocuments", () => {
  it("finds the RHP wherever the issue hosts it", () => {
    // SEBI's filing page, a lead manager's site, the company's own site.
    expect(detailDocuments(page("rentomojo")).find((d) => d.kind === "rhp")?.url)
      .toBe("https://www.sebi.gov.in/filings/public-issues/sep-2026/rentomojo-limited-rhp_104269.html");
    expect(detailDocuments(page("jindal-supreme")).find((d) => d.kind === "rhp")?.url)
      .toBe("https://www.sarthi.in/wp-content/uploads/2026/09/Jindal-Supreme_RHP.pdf");
    expect(detailDocuments(page("axiom-sme")).find((d) => d.kind === "rhp")?.url)
      .toBe("https://axiomgas.com/uploads/investors/Red_Herring_Prospectus_AXIOM.pdf");
  });

  it("finds the registrar's allotment page and the company site", () => {
    const docs = detailDocuments(page("rentomojo"));
    // The anchor letter is hosted by the site the page comes from, whose name the site does not show.
    expect(docs.find((d) => d.kind === "anchor")).toBeUndefined();
    expect(docs.some((d) => /chittorgarh/i.test(d.url))).toBe(false);
    expect(docs.find((d) => d.kind === "allotment")?.url).toBe("https://ipostatus.kfintech.com/");
    expect(docs.find((d) => d.kind === "company")?.url).toBe("https://www.rentomojo.com/");
  });

  it("leaves out broker affiliate links and other sites' GMP pages", () => {
    const urls = detailDocuments(page("jindal-supreme")).map((d) => d.url);
    expect(urls.some((u) => /tinyurl|investorgain/.test(u))).toBe(false);
  });
});

describe("parseChittorgarhDetail, December 2026 facts layout (stats list and dt/dd groups)", () => {
  const html = readFileSync("src/test/fixtures/ipo/chittorgarh-facts-appl-containers.html", "utf-8");
  const parsed = parseChittorgarhDetail(html);
  const details = parsed.sections.find((s) => s.title === "IPO Details")!;

  it("reads the facts as label/value rows, not loose lines", () => {
    const rows = details.tables.flat();
    expect(rows).toContainEqual(["Price Band", "₹774 to ₹819"]);
    expect(rows).toContainEqual(["Min. Investment", "₹14,742 (1 lot at upper price ₹819)"]);
    expect(rows).toContainEqual(["Face Value", "₹10 per share"]);
    expect(rows).toContainEqual(["Issue Type", "Bookbuilding IPO"]);
    expect(rows).toContainEqual(["Fresh Issue", "12,30,000 shares (agg. up to ₹100.74 Cr)"]);
    expect(details.lines).toEqual([]);
  });

  it("fills the facts from the new layout", () => {
    expect(parsed.facts).toMatchObject({
      price_band_min: 774, price_band_max: 819, lot_size: 18, face_value: 10,
      issue_type: "Bookbuilding IPO", sale_type: "Fresh capital cum OFS", listing_exchanges: "BSE, NSE",
      issue_size_crore: 306.72, fresh_issue_crore: 100.74, ofs_crore: 205.98,
    });
  });

  it("never prints a space where the page had an empty React comment", () => {
    expect(JSON.stringify(parsed.sections)).not.toMatch(/₹ \d/);
  });
});

describe("parseChittorgarhDetail, the whole December 2026 page", () => {
  const parsed = parseChittorgarhDetail(page("appl-containers"));
  const section = (pattern: RegExp) => parsed.sections.find((s) => pattern.test(s.title))!;

  it("rebuilds the timeline as dated steps and fills the dates", () => {
    expect(section(/^IPO Timetable/).lines).toEqual([
      "IPO Open Thu, Dec 17, 2026", "IPO Close Mon, Dec 21, 2026", "Allotment Tue, Dec 22, 2026",
      "Refund Wed, Dec 23, 2026", "Credit of Shares Wed, Dec 23, 2026", "Listing Thu, Dec 24, 2026",
    ]);
    expect(parsed.facts).toMatchObject({ open_date: "2026-12-17", close_date: "2026-12-21", allotment_date: "2026-12-22", listing_date: "2026-12-24" });
  });

  it("keeps styles, link text, relative dates and the news feed out of the text", () => {
    const all = JSON.stringify(parsed.sections);
    expect(all).not.toMatch(/display:\s*none|nth-child|In \d+ days|Bidding is open|Check Day by Day|Reload|News Updates|Peer Comparison here|₹ \d| \./);
  });

  it("keeps the peer table and the widget's summary, figures, P/E and caveat, not its price-journey cards", () => {
    const peers = section(/^Recently Listed IPOs/);
    expect(peers.tables.length).toBeGreaterThan(0);
    const summary = peerSummary(peers);
    expect(summary.summary).toMatch(/^26 Industrial Products IPOs opened/);
    expect(summary.stats).toEqual([["IPOs compared", "26"], ["Median listing-day gain", "+16.63%"], ["Median return from issue price", "+41.33%"]]);
    expect(summary.pe).toBe("P/E at issue: Appl Containers Ltd. is at 71.47x, against a median of 13.11x for these companies.");
    expect(summary.note).toBe("Returns are not adjusted for splits or bonus issues. Past performance of other IPOs does not predict how Appl Containers Ltd. will list.");
    expect(peers.lines.join(" ")).not.toMatch(/Price journey|Listing day|Held or grew|Showing 8 of 26/);
    expect(summary.tables).toHaveLength(peers.tables.length - 1);
  });

  it("reads the same summary from a section stored before the parser trimmed it", () => {
    const old = ["26 Industrial Products IPOs opened in the year up to the X IPO and have since listed.", "IPOs compared", "26", "Median listing-day gain", "+16.63%",
      "Median return from issue price", "+41.33%", "P/E at issue: X is at 71.47 x, against a median of 13.11 x for these companies.", "Price journey: issue price to today",
      "Indo-MIM Ltd. +219.67%", "Issue", "₹485", "Show issue size, P/E and all figures in a table",
      "Returns are not adjusted for splits or bonus issues. Showing 8 of 26; the summary figures use all of them. Past performance of other IPOs does not predict how X will list. All Industrial Products IPOs"];
    const summary = peerSummary({ lines: old, tables: [] });
    expect(summary.stats).toHaveLength(3);
    expect(summary.pe).toBe("P/E at issue: X is at 71.47x, against a median of 13.11x for these companies.");
    expect(summary.note).toBe("Returns are not adjusted for splits or bonus issues. Past performance of other IPOs does not predict how X will list.");
  });
});

describe("factRowsFromLines, an IPO Details section stored before the parser read the new layout", () => {
  const stored = ["Price Band ₹774 to ₹819", "Lot Size 18 Shares", "Min. Investment ₹ 14,742 1 lot at upper price ₹819", "Issue Size ₹ 306.72 Cr 37,45,000 shares",
    "Market Cap ₹1,225.11 Cr on Upper Price", "Issue", "Face Value", "₹ 10 per share", "Sale Type", "Fresh capital cum OFS", "Issue Type", "Bookbuilding IPO",
    "Listing At", "BSE, NSE", "Size & structure", "Fresh Issue", "12,30,000 shares (agg. up to ₹ 100.74 Cr)", "Offer for Sale",
    "25,15,000 shares of ₹10 (agg. up to ₹ 205.98 Cr)", "Share Holding Pre Issue", "1,37,28,570 shares", "Share Holding Post Issue", "1,49,58,570 shares"];

  it("turns label lines, label/value pairs and group headings into label/value rows", () => {
    const { rows, rest } = factRowsFromLines(stored);
    expect(rows).toEqual([
      ["Price Band", "₹774 to ₹819"], ["Lot Size", "18 Shares"], ["Min. Investment", "₹14,742 (1 lot at upper price ₹819)"], ["Issue Size", "₹306.72 Cr (37,45,000 shares)"],
      ["Market Cap", "₹1,225.11 Cr (on upper price)"], ["Face Value", "₹10 per share"], ["Sale Type", "Fresh capital cum OFS"], ["Issue Type", "Bookbuilding IPO"],
      ["Listing At", "BSE, NSE"], ["Fresh Issue", "12,30,000 shares (agg. up to ₹100.74 Cr)"], ["Offer for Sale", "25,15,000 shares of ₹10 (agg. up to ₹205.98 Cr)"],
      ["Share Holding Pre Issue", "1,37,28,570 shares"], ["Share Holding Post Issue", "1,49,58,570 shares"],
    ]);
    expect(rest).toEqual([]);
  });

  it("leaves lines it does not recognise as text", () => {
    expect(factRowsFromLines(["Some note about the issue."])).toEqual({ rows: [], rest: ["Some note about the issue."] });
  });
});
