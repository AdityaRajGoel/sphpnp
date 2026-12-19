import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import {
  parseDateRange,
  parseIpoWatch,
  parseGmp,
  toCatalogueRow,
} from "../../supabase/functions/_shared/ipo-parse";

/*
 * Guards for sync-ipos' parsing of the IPO Watch GMP table.
 *
 * Extracted from the edge function for the same reason screener-row.ts was:
 * the function calls Deno.serve() at module scope, so it cannot be imported
 * into a Node test runner. The parsing is where the bugs live, and it is pure.
 */

describe("parseDateRange", () => {
  it("reads a range inside one month", () => {
    expect(parseDateRange("10 - 14 Sep 2026")).toEqual(["2026-09-10", "2026-09-14"]);
  });

  it("reads a range that crosses a month boundary", () => {
    // IPO windows routinely straddle month ends. The original single-month
    // regex silently returned [null, null] for these, and because the upsert
    // wrote those nulls over stored values, a good open/close date collected
    // on an earlier run was destroyed by a later one.
    expect(parseDateRange("29 Sep - 3 Oct 2026")).toEqual(["2026-09-29", "2026-10-03"]);
  });

  it("reads a range that crosses a year boundary", () => {
    expect(parseDateRange("30 Dec 2026 - 2 Jan 2027")).toEqual(["2026-12-30", "2027-01-02"]);
  });

  it("returns nulls rather than guessing when there is no year", () => {
    expect(parseDateRange("10 - 14 Sep")).toEqual([null, null]);
  });

  it("returns nulls for an unparseable cell", () => {
    expect(parseDateRange("To be announced")).toEqual([null, null]);
    expect(parseDateRange("")).toEqual([null, null]);
  });
});

describe("parseGmp", () => {
  it("reads a plain premium", () => {
    expect(parseGmp("₹120")).toBe(120);
  });

  it("reads a discount as negative", () => {
    expect(parseGmp("-15")).toBe(-15);
  });

  it("does not invent a discount from a range separator", () => {
    // The original guard was `/-/.test(cell) && value > 0` which flipped the
    // sign of any cell merely containing a dash. A quoted range turned a ₹12
    // premium into a ₹12 discount.
    expect(parseGmp("12-15")).toBe(12);
  });

  it("returns null when there is no number", () => {
    expect(parseGmp("-")).toBeNull();
    expect(parseGmp("")).toBeNull();
  });
});

describe("toCatalogueRow", () => {
  const collected = {
    slug: "acme-industries",
    name: "Acme Industries",
    board: "mainboard" as const,
    status: "open" as const,
    price_band_min: null,
    price_band_max: null,
    open_date: null,
    close_date: null,
  };

  it("omits fields the source did not provide", () => {
    // The catalogue is upserted on slug, so a key present with a null value is
    // an UPDATE ... SET col = NULL: one run that fails to parse a price band
    // wipes the band a previous run collected correctly. Omitting the key
    // leaves the stored value alone. Same rule as buildStockRow in
    // screener-row.ts, for the same reason.
    const row = toCatalogueRow(collected, "ipowatch", "https://example.test", "2026-09-09T00:00:00.000Z");

    expect(row).not.toHaveProperty("price_band_min");
    expect(row).not.toHaveProperty("price_band_max");
    expect(row).not.toHaveProperty("open_date");
    expect(row).not.toHaveProperty("close_date");
  });

  it("keeps the identity and status fields that are always known", () => {
    const row = toCatalogueRow(collected, "ipowatch", "https://example.test", "2026-09-09T00:00:00.000Z");

    expect(row.slug).toBe("acme-industries");
    expect(row.name).toBe("Acme Industries");
    expect(row.board).toBe("mainboard");
    expect(row.status).toBe("open");
    expect(row.source).toBe("ipowatch");
  });

  it("writes values through when the source did provide them", () => {
    const row = toCatalogueRow(
      { ...collected, price_band_min: 100, price_band_max: 105, open_date: "2026-09-10" },
      "ipowatch",
      "https://example.test",
      "2026-09-09T00:00:00.000Z",
    );

    expect(row.price_band_min).toBe(100);
    expect(row.price_band_max).toBe(105);
    expect(row.open_date).toBe("2026-09-10");
    expect(row).not.toHaveProperty("close_date");
  });
});

describe("parseIpoWatch, single-table layout (2026-10)", () => {
  const html = readFileSync(join(__dirname, "fixtures/ipo/ipowatch-gmp-2026-10.html"), "utf8");
  const { rows, tablesMatched } = parseIpoWatch(html);
  const bySlug = new Map(rows.map((r) => [r.slug, r]));

  it("reads the table and every row", () => {
    expect(tablesMatched).toBe(1);
    expect(rows).toHaveLength(5);
  });
  it("takes board and status from the name tag, not a column", () => {
    expect(bySlug.get("tna-solutions")).toMatchObject({ name: "TNA Solutions", board: "sme", status: "open", gmp: 6, price_band_max: 70, est_listing_price: 76 });
    expect(bySlug.get("vishal-nirmiti")).toMatchObject({ board: "mainboard", status: "open", gmp: 20, est_listing_price: 240 });
    expect(bySlug.get("srit-india")).toMatchObject({ board: "mainboard", status: "closed" });
    expect(bySlug.get("jio-platform")).toMatchObject({ status: "upcoming", gmp: 125, price_band_min: null, est_listing_price: null });
  });
  it("leaves year-less dates null rather than guessing", () => {
    expect(bySlug.get("tna-solutions")).toMatchObject({ open_date: null, close_date: null });
  });
});

describe("parseIpoWatch, Next.js rebuild (2026-12)", () => {
  // The rebuilt page's table lost its GMP column; the figures now live only in the
  // Next.js flight data (self.__next_f.push chunks), one JSON object per IPO.
  const record = (over: Record<string, unknown>) => ({
    id: 1, slug: "x-ipo-details", name: "X", abbr: "", type: "Mainboard", issueStatus: "Open", sector: "",
    issuePrice: 0, estPrice: 0, premiumPct: 0, priceBand: "TBA", lotSize: "", issueSize: "",
    openDate: null, closeDate: null, allotmentDate: null, listingDate: null, applyUrl: null, dates: null,
    gmp: 0, gmpGL: 1, minLots: 1, gmpDisplay: "₹0.00", gmpClass: "", subscription: 0, subDisplay: "", subClass: "", listPrice: null,
    ...over,
  });
  const records = [
    record({ id: 2464, slug: "meta-tech-ventures-ipo-details", name: "Meta Tech Ventures  ", type: "BSE SME", issueStatus: "Closed",
      issuePrice: 77, estPrice: 85, priceBand: "₹77.00", openDate: "15 Dec 2026", closeDate: "17 Dec 2026", dates: "15 Dec 2026 – 17 Dec 2026", gmp: 8 }),
    record({ id: 2445, slug: "dasra-healthcare-ipo-details", name: "Dasra Healthcare ", type: "NSE Emerge", issueStatus: "Upcoming",
      issuePrice: 194, estPrice: 229, priceBand: "₹184.00 - ₹194.00", dates: "29 Dec 2026 – 2 Jan 2027", gmp: 35 }),
    record({ id: 2470, slug: "anjali-labtech-ipo-details", name: "Anjali Labtech", issuePrice: 539, estPrice: 842,
      priceBand: "₹512.00 - ₹539.00", dates: "18 Dec 2026 – 22 Dec 2026", gmp: 303 }),
    record({ id: 2600, slug: "tba-co-ipo-details", name: "TBA Co", issueStatus: "Upcoming", estPrice: 7, gmp: 7 }),
  ];
  const flight = `7:["$","div",null,{"ipos":${JSON.stringify(records)}}]\n`;
  const cut = flight.indexOf('"Dasra');
  const push = (text: string) => `<script>self.__next_f.push([1,${JSON.stringify(text)}])</script>`;
  // Next splits its flight data at arbitrary points, mid-object included.
  const html = `<html><body>${push(flight.slice(0, cut))}${push(flight.slice(cut))}
    <table><tr><th>IPO NAME</th><th>PRICE BAND</th><th>DATE</th><th>TYPE</th><th>STATUS</th><th>LAST UPDATED</th></tr>
      <tr><td>Anjali Labtech</td><td>₹539</td><td>18 Dec - 22 Dec</td><td>Mainboard</td><td>Open</td><td>17 Dec 2026</td></tr></table>
    <table><thead><tr><th>Company</th><th>List Date</th><th>Issue Price</th><th>List Price</th><th>List Gain</th><th>Returns</th></tr></thead>
      <tr><td data-label="Company"><div class="ipo-name"><img alt="Atomberg"/><a href="/ipo/atomberg/">Atomberg Technologies</a></div></td>
        <td>18 Dec 2026</td><td>₹127</td><td>₹166</td><td>+₹39</td><td>+30.71%</td></tr></table></body></html>`;
  const { rows, listings, tablesMatched } = parseIpoWatch(html);
  const bySlug = new Map(rows.map((r) => [r.slug, r]));

  it("reads every IPO from the flight data, even one split across chunks", () => {
    expect(tablesMatched).toBeGreaterThan(0);
    expect(rows.map((r) => r.slug).sort()).toEqual(["anjali-labtech", "dasra-healthcare", "meta-tech-ventures", "tba-co"]);
  });
  it("maps board, status, band, dates, GMP and estimate", () => {
    expect(bySlug.get("meta-tech-ventures")).toEqual({
      slug: "meta-tech-ventures", name: "Meta Tech Ventures", board: "sme", status: "closed",
      price_band_min: 77, price_band_max: 77, open_date: "2026-12-15", close_date: "2026-12-17", gmp: 8, est_listing_price: 85,
    });
    expect(bySlug.get("dasra-healthcare")).toMatchObject({ board: "sme", status: "upcoming", price_band_min: 184, open_date: "2026-12-29", close_date: "2027-01-02" });
    expect(bySlug.get("anjali-labtech")).toMatchObject({ board: "mainboard", status: "open", gmp: 303, est_listing_price: 842 });
  });
  it("gives no estimate or band before the price is set", () => {
    expect(bySlug.get("tba-co")).toMatchObject({ gmp: 7, price_band_min: null, price_band_max: null, est_listing_price: null, open_date: null });
  });
  it("reads listing prices from the new performance table", () => {
    expect(listings).toEqual([{ slug: "atomberg-technologies", name: "Atomberg Technologies", listing_price: 166 }]);
  });
});

describe("parseIpoWatch, status word under the name (2026-10-15)", () => {
  // The badge moved from a "(O)" tag to its own line: "Name<br><span>Open</span>".
  // Read as one cell it stored "HD Fire Protect Open" beside "HD Fire Protect Upcoming".
  const html = readFileSync(join(__dirname, "fixtures/ipo/ipowatch-gmp-2026-10-15.html"), "utf8");
  const { rows } = parseIpoWatch(html);

  it("keeps the status word out of the name, with or without a space before it", () => {
    expect(rows.map((r) => r.name)).toEqual(["Jio Platforms", "Paras Healthcare", "HD Fire Protect"]);
    expect(rows.map((r) => r.slug)).toEqual(["jio-platforms", "paras-healthcare", "hd-fire-protect"]);
  });
  it("reads the status from the word", () => {
    expect(rows.map((r) => r.status)).toEqual(["upcoming", "upcoming", "open"]);
    expect(rows[2]).toMatchObject({ gmp: 91, price_band_max: 271 });
  });
});

