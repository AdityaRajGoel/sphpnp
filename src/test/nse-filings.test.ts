import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseAnnouncementsJson, parseCreditRatings, parseSast, ratingSymbolLookup, istTimestamp } from "../../supabase/functions/_shared/nse-filings";
import { parseEtfs } from "../../supabase/functions/_shared/nse-etf";

const fixture = (name: string) => JSON.parse(readFileSync(`src/test/fixtures/nse-filings/${name}`, "utf8"));

describe("istTimestamp", () => {
  it("reads NSE wall-clock stamps as IST", () => {
    expect(istTimestamp("10-Dec-2026 19:27")).toBe("2026-12-10T19:27:00+05:30");
    expect(istTimestamp("11-DEC-2026 18:32:03")).toBe("2026-12-11T18:32:03+05:30");
    expect(istTimestamp("garbage")).toBeNull();
  });
});

describe("parseSast", () => {
  const rows = parseSast(fixture("sast-reg29.json"));

  it("reads one row per acquirer with shares as shares and holdings as percent", () => {
    expect(rows).toHaveLength(6);
    expect(rows[0]).toMatchObject({
      application_no: "181453", symbol: "HINDCON", acquirer_name: "SANJAY GOENKA", side: "acquisition", reg_type: "Reg29(2)",
      mode: "Open Market", shares_acquired: 4000, shares_after: 9772321, pct_acquired: 0.01, pct_after: 19.09, promoter: true,
      txn_from: "2026-11-23", txn_to: "2026-11-23", disclosed_at: "2026-12-10T19:27:00+05:30",
    });
  });

  it("keeps sales apart, with no acquired quantity", () => {
    const sale = rows.find((r) => r.side === "sale")!;
    expect(sale.shares_sold).toBeGreaterThan(0);
    expect(sale.shares_acquired).toBeNull();
  });

  it("returns nothing for an unexpected payload", () => {
    expect(parseSast(null)).toEqual([]);
    expect(parseSast({ data: "x" })).toEqual([]);
  });
});

describe("parseCreditRatings", () => {
  const securities = [
    { symbol: "CANFINHOME", name: "Can Fin Homes Limited", isin: "INE477A01020" },
    { symbol: "AKME", name: "Akme Fintrade (India) Limited", isin: "INE916Y01027" },
    { symbol: "TATAMOTORS", name: "Tata Motors Limited", isin: "INE155A01022" },
  ];
  const rows = parseCreditRatings(fixture("credit-rating.json"), ratingSymbolLookup(securities));

  it("reads rating, agency, outlook and the action the filer chose", () => {
    const vertis = rows.find((r) => r.company === "Vertis Infrastructure Trust")!;
    expect(vertis).toMatchObject({ rating: "IND AAA", outlook: "Stable", action: "reaffirmed", rating_date: "2026-12-10", broadcast_at: "2026-12-11T18:32:03+05:30" });
    expect(rows.find((r) => r.company.startsWith("Akme"))!.action).toBe("withdrawn");
  });

  it("finds the listed issuer by its equity ISIN, else exact name, and leaves bond issuers unmatched", () => {
    expect(rows.find((r) => r.company.startsWith("Akme"))!.symbol).toBe("AKME");
    expect(rows.find((r) => r.company === "Punjab National Bank")!.symbol).toBeNull();
    const lookup = ratingSymbolLookup(securities);
    expect(lookup("Can Fin Homes Ltd", "INE477A07xxx")).toBe("CANFINHOME");
    // A subsidiary must not take its parent's symbol.
    expect(lookup("Tata Motors Passenger Vehicles Limited", "INE0000A0000")).toBeNull();
  });

  it("is idempotent on (filing, ISIN)", () => {
    const f = fixture("credit-rating.json");
    expect(parseCreditRatings([...f, ...f])).toHaveLength(parseCreditRatings(f).length);
  });
});

describe("parseAnnouncementsJson", () => {
  const rows = parseAnnouncementsJson(fixture("announcements.json"));

  it("carries the symbol and keys on the RSS feed's attachment host", () => {
    expect(rows).toHaveLength(6);
    expect(rows[0]).toMatchObject({ symbol: "TREL", company: "Transindia Real Estate Limited", subject: "Resignation", published_at: "2026-12-11T19:15:48.000Z" });
    expect(rows[0].attachment_url).toMatch(/^https:\/\/nsearchives\.nseindia\.com\/corporate\//);
  });
});

describe("parseEtfs", () => {
  const rows = parseEtfs(fixture("etf.json"));

  it("takes prices and NAV in rupees, volume in units and value in rupees", () => {
    const s = rows.find((r) => r.symbol === "SILVERBEES")!;
    expect(s).toMatchObject({ price: 144.66, nav: 148.9258, volume: 49750577, value: 7076522072.48, nav_date: "2026-12-10", as_of: "2026-12-11T16:00:00+05:30" });
  });

  it("computes the premium or discount to NAV, and none without a NAV", () => {
    expect(rows.find((r) => r.symbol === "SILVERBEES")!.premium_pct).toBe(-2.86);
    expect(rows.find((r) => r.symbol === "HDFCLIQUID")!.premium_pct).toBeNull();
  });
});
