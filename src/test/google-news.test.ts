import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { isQuotePage, parseGoogleNewsRss, ipoNewsQuery, parseStockNewsRss, stockNewsQuery } from "../../supabase/functions/_shared/google-news";

/*
 * Per-IPO news from Google News' RSS search, captured 2026-09-11 for
 * "Rentomojo" IPO. Free and keyless; the IPO detail page used to filter the
 * general market-news feed for words from the company's name instead, which
 * found nothing for most issues.
 */

const xml = readFileSync("src/test/fixtures/news/google-news-rentomojo.xml", "utf-8");

describe("parseGoogleNewsRss", () => {
  const items = parseGoogleNewsRss(xml, "Rentomojo");

  it("reads each story's headline, publisher, link and time", () => {
    expect(items.find((i) => i.source === "Reuters")).toEqual({
      title: "Furniture rental firm Rentomojo's $133 million India IPO fully subscribed on first day",
      source: "Reuters",
      url: expect.stringMatching(/^https:\/\/news\.google\.com\/rss\/articles\//),
      published_at: "2026-09-09T13:08:08.000Z",
    });
  });

  it("drops the ' - Publisher' suffix Google appends to headlines", () => {
    expect(items.every((i) => !i.title.endsWith(` - ${i.source}`))).toBe(true);
  });

  it("keeps only stories that name the company", () => {
    expect(parseGoogleNewsRss(xml, "Jindal Supreme")).toEqual([]);
  });

  it("newest first, capped", () => {
    const capped = parseGoogleNewsRss(xml, "Rentomojo", 5);
    expect(capped).toHaveLength(5);
    const times = capped.map((i) => i.published_at);
    expect([...times].sort().reverse()).toEqual(times);
  });
});

describe("ipoNewsQuery", () => {
  it("searches the company's name as a phrase with IPO, recent stories only", () => {
    expect(ipoNewsQuery("Rentomojo")).toBe('"Rentomojo" IPO when:60d');
  });

  it("drops the parenthetical a catalogue name carries", () => {
    expect(ipoNewsQuery("National Stock Exchange of India (NSE )")).toBe('"National Stock Exchange of India" IPO when:60d');
  });
});

/*
 * The same feed per listed stock, captured 2026-09-11 for "Tata Motors".
 * A stock's news must name the company in full or by ticker: the first word
 * alone ("Tata") heads a dozen listed companies.
 */
describe("parseStockNewsRss", () => {
  const stockXml = readFileSync("src/test/fixtures/news/google-news-tata-motors.xml", "utf-8");
  const items = parseStockNewsRss(stockXml, "Tata Motors Limited", "TATAMOTORS");

  it("keeps stories naming the company, newest first, up to the limit", () => {
    expect(items.length).toBeGreaterThan(3);
    expect(items.length).toBeLessThanOrEqual(10);
    expect(items.every((i) => /tata motors|tatamotors/i.test(i.title))).toBe(true);
    const times = items.map((i) => i.published_at);
    expect([...times].sort().reverse()).toEqual(times);
  });

  it("refuses a headline that only shares the group name", () => {
    const xml = `<rss><channel>
      <item><title>Tata Steel shares rally - Mint</title><link>https://news.google.com/a</link><pubDate>Thu, 10 Sep 2026 10:00:00 GMT</pubDate><source url="x">Mint</source></item>
      <item><title>Tata Motors shares rally - Mint</title><link>https://news.google.com/b</link><pubDate>Thu, 10 Sep 2026 11:00:00 GMT</pubDate><source url="x">Mint</source></item>
      <item><title>Tata Motors shares rally - Mint</title><link>https://news.google.com/c</link><pubDate>Thu, 10 Sep 2026 09:00:00 GMT</pubDate><source url="x">Mint</source></item>
    </channel></rss>`;
    expect(parseStockNewsRss(xml, "Tata Motors", "TATAMOTORS").map((i) => i.url)).toEqual(["https://news.google.com/b"]);
  });

  it("matches a short ticker only as a whole word", () => {
    const xml = `<rss><channel>
      <item><title>ITC shares hit record - ET</title><link>https://news.google.com/a</link><pubDate>Thu, 10 Sep 2026 10:00:00 GMT</pubDate><source url="x">ET</source></item>
      <item><title>Switch to EV accelerates - ET</title><link>https://news.google.com/b</link><pubDate>Thu, 10 Sep 2026 10:00:00 GMT</pubDate><source url="x">ET</source></item>
    </channel></rss>`;
    expect(parseStockNewsRss(xml, "ITC Ltd", "ITC").map((i) => i.url)).toEqual(["https://news.google.com/a"]);
  });

  it("leaves out stories about a listed company whose name begins with this one's", () => {
    const story = (title: string, url: string) =>
      `<item><title>${title} - Mint</title><link>https://news.google.com/${url}</link><pubDate>Wed, 23 Dec 2026 06:00:00 GMT</pubDate><source url="https://livemint.com">Mint</source></item>`;
    const xml = story("ITC Hotels acquires Zuri stake for Rs 205 cr", "hotels") + story("ITC trims its holding in ITC Hotels", "both") + story("ITC Q2 results: profit up 4%", "own");
    expect(parseStockNewsRss(xml, "ITC Ltd", "ITC", ["ITC Hotels Limited"]).map((i) => i.url)).toEqual(["https://news.google.com/both", "https://news.google.com/own"]);
  });
});

describe("parseStockNewsRss: names others share", () => {
  const titles = (list: string[], company: string, symbol: string, siblings: string[] = []) =>
    parseStockNewsRss(list.map((title, i) => `<item><title>${title} - Mint</title><link>https://news.google.com/${i}</link><pubDate>Wed, 23 Dec 2026 06:00:00 GMT</pubDate><source url="https://livemint.com">Mint</source></item>`).join(""), company, symbol, siblings)
      .map((i) => i.title);

  // Headlines stored on the companies' pages on 25 Dec 2026.
  it("leaves out people and other things called by a company's one-word name", () => {
    expect(titles([
      "ET Awards for Corporate Excellence: IBM CEO Arvind Krishna named Global Indian of the Year",
      "Arvind Kejriwal gets interim bail for 21 days",
      "Form 4 Rubrik Inc: Arvind Nithrakashyap (Director, CTO) For: 15 December",
      "Arvind Limited ARVIND Trading Window Closure December 2026",
      "Arvind Q2 results: profit rises 12%",
    ], "Arvind Limited", "ARVIND")).toEqual(["Arvind Limited ARVIND Trading Window Closure December 2026", "Arvind Q2 results: profit rises 12%"]);
    expect(titles(["'He can play until he's 60' – Cesc Fabregas hails AC Milan 'phenomenon' Luka Modric", "CESC completes ₹250 crore NCD allotment to Axis Bank"], "CESC Limited", "CESC"))
      .toEqual(["CESC completes ₹250 crore NCD allotment to Axis Bank"]);
    expect(titles(["Trent Pheifer Cooks 1,353 Recipes, Shares Top 50 List", "Severn Trent shares slide 1.12% as London gains", "Trent’s Q2 profit rises 23%"], "Trent Limited", "TRENT").at(-1)).toBe("Trent’s Q2 profit rises 23%");
    expect(titles(["Australian skipper Pat Cummins good to go", "Skipper NSE:SKIPPER Board Meeting Set for 28 December 2026"], "Skipper Limited", "SKIPPER"))
      .toEqual(["Skipper NSE:SKIPPER Board Meeting Set for 28 December 2026"]);
  });

  it("leaves out a foreign company under the same letters", () => {
    expect(titles(["NCC Group (LSE:NCC) Enters The New Year With Fresh Leadership", "Merafe Resources Limited Market Cap – JSE:MRF", "Trishakti Electronics wins Rs 6 crore order from NCC Limited"], "NCC Limited", "NCC"))
      .toEqual(["Trishakti Electronics wins Rs 6 crore order from NCC Limited"]);
  });

  it("knows a sister company by the short form of its name", () => {
    expect(titles(["Vedanta Aluminium clears ₹34bn buyback", "Vedanta approves second interim dividend"], "Vedanta Limited", "VEDL", ["Vedanta Aluminium Metal Limited"]))
      .toEqual(["Vedanta approves second interim dividend"]);
  });

  it("keeps ordinary stories for a name nobody shares", () => {
    expect(titles(["Delhivery opens 4,580 centres for walk-in bookings"], "Delhivery Limited", "DELHIVERY")).toHaveLength(1);
  });
});

describe("isQuotePage", () => {
  // Titles as stored on 25 Dec 2026.
  it.each([
    "A J PACKAGING LIMITED Share Price",
    "Shreyas Fabtech Ltd. Share Price Today - Shreyas Fabtech Ltd. Stock Price Live NSE/BSE",
    "A J Packaging Ltd Share Price Today,, AJPACK Share Price NSE, BSE",
    "Ultratech Cement Share Price - Live NSE: ULTRACEMCO Stock Price & Chart",
    "LTIMindtree Ltd Share/Stock Price Live Today | The HinduBusinessLine",
    "National Fertilizers Limited (NFL.NS) Stock Price, News, Quote & History",
    "Aster DM Quality Care Ltd – Share Price, Fundamentals & Ratios",
    "Upl Stock Price Forecast. Should You Buy UPL.NS?",
    "SML Mahindra Limited Stock Price Today | SMLMAH/INR Live Chart & News",
    "Total common shares outstanding of Shreyas Fabtech Limited – NSE:SFABTECH",
    "A J Packaging Limited (AJPACK) Company Information",
    "Shreyas FabTech Ltd (NSE:SFABTECH) Stock PDF (Updated: 2026/12/23)",
    "Sobha Q2 Results 2026 - Find Sobha Q2 Earnings Result | SOBHA Q2 results",
  ])("drops the data page %s", (title) => expect(isQuotePage(title)).toBe(true));

  it.each([
    "Nykaa 82 East Acquisition: 55% Stake, Share Price",
    "PVR INOX Share Price Today: Beyond the Box Office Recovery, Q2 Results, Valuation and Key Risks",
    "Adani Power Stock Price Rises as Company Awards ₹199.20 Crore Order for Seven Upcoming Power Projects",
    "Thermax soars 11% in subdued market; what's driving stock price?",
    "ICICI Bank Q3 Results Date: When will the board meet? Check key details on dividend, earnings, share price history",
    "Krishna Defence (NSE:KRISHNADEF) Issues Postal Ballot Notice and Launches Remote E-Voting",
  ])("keeps the story %s", (title) => expect(isQuotePage(title)).toBe(false));
});

describe("stockNewsQuery", () => {
  it("searches the name without its legal suffix, about its shares, in the last fortnight", () => {
    expect(stockNewsQuery("Tata Motors Limited")).toBe('"Tata Motors" (share OR shares OR stock OR results) when:14d');
  });
});

describe("rssItems - collection sources", () => {
  it("leaves out stories published by the sites IPO data is collected from", () => {
    const xml = `<rss><channel>
      <item><title>X IPO GMP today - IPO Watch</title><link>https://news.google.com/a</link><pubDate>Thu, 10 Sep 2026 10:00:00 GMT</pubDate><source url="x">IPO Watch</source></item>
      <item><title>X IPO opens - Mint</title><link>https://news.google.com/b</link><pubDate>Thu, 10 Sep 2026 10:00:00 GMT</pubDate><source url="x">Mint</source></item>
    </channel></rss>`;
    expect(parseGoogleNewsRss(xml, "X").map((i) => i.source)).toEqual(["Mint"]);
  });

  it("leaves out GMP headlines, whoever publishes them", () => {
    const item = (title: string, link: string) => `<item><title>${title} - Mint</title><link>https://news.google.com/${link}</link><pubDate>Thu, 10 Sep 2026 10:00:00 GMT</pubDate><source url="x">Mint</source></item>`;
    const xml = `<rss><channel>${item("X IPO GMP hints at 20% gain", "a")}${item("X IPO grey market premium rises", "b")}${item("X IPO subscribed 4x", "c")}</channel></rss>`;
    expect(parseGoogleNewsRss(xml, "X").map((i) => i.title)).toEqual(["X IPO subscribed 4x"]);
  });
});

describe("rssItems drops pages that are not news stories", () => {
  const rss = (items: [string, string][]) =>
    `<rss><channel>${items.map(([title, source], i) => `<item><title>${title} - ${source}</title><link>https://news.google.com/rss/articles/x${i}</link><pubDate>Thu, 17 Dec 2026 10:00:00 GMT</pubDate><source url="https://x">${source}</source></item>`).join("")}</channel></rss>`;

  it("drops a site's topic page, whose title is just the lowercase search term", () => {
    const items = parseGoogleNewsRss(rss([["chennai super kings", "Cricbuzz"], ["Chennai Super Kings post record revenue in FY26", "Mint"]]), "Chennai Super Kings Cricket Ltd");
    expect(items.map((i) => i.title)).toEqual(["Chennai Super Kings post record revenue in FY26"]);
  });

  it("drops unlisted-share dealers' price and listing pages", () => {
    const items = parseGoogleNewsRss(rss([
      ["Polymatech Electronics - 2026 Latest Shareholding & Valuation", "Planify"],
      ["Polymatech Electronics Unlisted Share Price Today", "Unlisted Arena"],
      ["Buy Polymatech Electronics Pre-IPO Shares", "Precize"],
      ["Polymatech Electronics files DRHP with SEBI", "Business Standard"],
    ]), "Polymatech Electronics");
    expect(items.map((i) => i.title)).toEqual(["Polymatech Electronics files DRHP with SEBI"]);
  });
});

describe("publisher names", () => {
  it("shows a publisher that sends its address as its name without the https://", () => {
    const xml = `<item><title>Acme IPO opens Monday - https://www.acmenews.in/</title><link>https://news.google.com/a</link><pubDate>Mon, 21 Dec 2026 04:00:00 GMT</pubDate><source url="https://www.acmenews.in/">https://www.acmenews.in/</source></item>`;
    expect(parseGoogleNewsRss(xml, "Acme")).toMatchObject([{ title: "Acme IPO opens Monday", source: "acmenews.in" }]);
  });
});
