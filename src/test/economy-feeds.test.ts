import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  isMonetaryPolicyStatement, parseFbilMibor, parseFbilTbill, parseFeedInstant, parseNseCirculars, parseRbiRss, parseReferenceRates, parseSebiRss,
} from "../../supabase/functions/_shared/economy-feeds.ts";

const sample = (name: string) => readFileSync(`src/test/fixtures/economy/${name}`, "utf8");

describe("parseFeedInstant", () => {
  it("reads RBI's zone-less stamp as India time", () => {
    expect(parseFeedInstant("Fri, 11 Dec 2026 19:10:00")).toBe("2026-12-11T19:10:00+05:30");
  });
  it("reads SEBI's date-only stamp as midnight India time", () => {
    expect(parseFeedInstant("11 Dec, 2026 +0530")).toBe("2026-12-11T00:00:00+05:30");
  });
  it("returns null for text that is not a date", () => {
    expect(parseFeedInstant("yesterday")).toBeNull();
  });
});

describe("parseRbiRss", () => {
  it("reads every press release with its link and time", () => {
    const rows = parseRbiRss(sample("pressreleases_rss.xml"), "press");
    expect(rows).toHaveLength(10);
    expect(rows[0]).toMatchObject({ source: "rbi", url: "https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=64189", published_at: "2026-12-11T19:10:00+05:30" });
    expect(rows[0].title).toContain("Variable Rate Repo");
  });
  it("labels notifications, and decodes the & in their links", () => {
    const rows = parseRbiRss(sample("notifications_rss.xml"), "notification");
    expect(rows.every((r) => r.category === "Notification")).toBe(true);
    expect(rows[0].url).toBe("https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13785&Mode=0");
  });
  it("drops the markup RBI escapes into a title", () => {
    const xml = `<rss><channel><item><title>171&lt;sup&gt;st&lt;/sup&gt; Special SLBC Meeting for the State of Rajasthan</title><link>https://www.rbi.org.in/x?prid=2</link><pubDate>Sat, 19 Dec 2026 10:00:00</pubDate></item></channel></rss>`;
    expect(parseRbiRss(xml, "press")[0].title).toBe("171st Special SLBC Meeting for the State of Rajasthan");
  });
  it("recognises the release of a monetary policy decision", () => {
    const xml = `<rss><channel><item><title><![CDATA[Monetary Policy Statement, 2026-27 Resolution of the Monetary Policy Committee December 2 to 4, 2026]]></title><link>https://www.rbi.org.in/x?prid=1</link><pubDate>Fri, 04 Dec 2026 10:00:00</pubDate></item></channel></rss>`;
    const [row] = parseRbiRss(xml, "press");
    expect(row.category).toBe("Monetary policy");
    expect(isMonetaryPolicyStatement(row)).toBe(true);
    expect(isMonetaryPolicyStatement({ title: "Auction of State Government Securities" })).toBe(false);
  });
  it("drops items with no usable link or date", () => {
    expect(parseRbiRss(`<item><title>A</title><link></link><pubDate>Fri, 11 Dec 2026 19:10:00</pubDate></item><item><title>B</title><link>https://x.test/b</link><pubDate>soon</pubDate></item>`, "press")).toEqual([]);
  });
});

describe("parseSebiRss", () => {
  const rows = parseSebiRss(sample("sebirss.xml"));
  it("reads every item", () => {
    expect(rows).toHaveLength(30);
    expect(rows[0]).toMatchObject({ source: "sebi", category: "Orders", published_at: "2026-12-11T00:00:00+05:30" });
  });
  it("takes the section from the URL path", () => {
    const categories = new Set(rows.map((r) => r.category));
    expect(categories.has("Recovery proceedings")).toBe(true);
    expect(categories.has("Press releases")).toBe(true);
    expect(categories.has("Reports and data")).toBe(true);
  });
});

describe("parseNseCirculars", () => {
  const rows = parseNseCirculars(JSON.parse(sample("nse-circulars.json")));
  it("reads the circulars with the category NSE gives them", () => {
    expect(rows).toHaveLength(12);
    expect(rows[0]).toMatchObject({ source: "nse", category: "Compliance", published_at: "2026-12-11T00:00:00+05:30" });
    expect(rows[0].title).toBe("Applicability of Additional Surveillance Measure (ASM) (NSE/SURV/77932)");
    expect(rows[0].url).toMatch(/^https:\/\/nsearchives\.nseindia\.in\//);
  });
  it("returns nothing for a body that is not the circulars list", () => {
    expect(parseNseCirculars({ error: "blocked" })).toEqual([]);
    expect(parseNseCirculars(null)).toEqual([]);
  });
});

describe("parseReferenceRates", () => {
  const rows = parseReferenceRates(sample("refrate-archive.html"));
  it("reads USD, GBP, EUR and JPY for each day, and skips the other currencies", () => {
    expect(rows).toHaveLength(9 * 4);
    expect(new Set(rows.map((r) => r.currency))).toEqual(new Set(["USD", "GBP", "EUR", "JPY"]));
  });
  it("keeps the figure as published, with the units it is quoted per", () => {
    expect(rows.find((r) => r.rate_date === "2026-12-01" && r.currency === "USD")).toEqual({ rate_date: "2026-12-01", currency: "USD", per_units: 1, rate: 92.0456 });
    expect(rows.find((r) => r.rate_date === "2026-12-01" && r.currency === "JPY")).toMatchObject({ per_units: 100, rate: 57.57 });
  });
  it("returns nothing when the table is missing", () => {
    expect(parseReferenceRates("<html>maintenance</html>")).toEqual([]);
  });
});

describe("parseFbilTbill", () => {
  const rows = parseFbilTbill(JSON.parse(sample("fbil-tbill.json")));
  it("reads a rate per tenor for each publication day", () => {
    expect(rows).toHaveLength(28);
    expect(rows[0]).toEqual({ as_of: "2026-12-04", tenor: "7 Days", tenor_days: 7, rate: 5.7 });
    expect(rows.find((r) => r.tenor === "12 Months")).toMatchObject({ tenor_days: 360, rate: 6.7 });
  });
  it("returns nothing for an error body", () => {
    expect(parseFbilTbill({ message: "denied" })).toEqual([]);
  });
});

describe("parseFbilMibor", () => {
  it("reads the overnight route's single product", () => {
    const rows = parseFbilMibor(JSON.parse(sample("fbil-mibor-overnight.json")));
    expect(rows).toHaveLength(10);
    expect(rows[0]).toEqual({ benchmark: "overnight", rate_date: "2026-12-03", rate: 5.66 });
  });
  it("reads the term route's list of products", () => {
    const rows = parseFbilMibor(JSON.parse(sample("fbil-mibor-term.json")));
    expect(new Set(rows.map((r) => r.benchmark))).toEqual(new Set(["1m", "3m"]));
  });
});
