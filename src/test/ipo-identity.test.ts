import { describe, it, expect } from "vitest";
import { cleanIpoName, ipoMatchKey, parseChittorgarh } from "../../supabase/functions/_shared/ipo-parse";
import { reconcileIpos } from "../../supabase/functions/_shared/ipo-reconcile";
import { adoptStoredIdentity, planIpoMerges, preferFullName, resolveSlug, type StoredIpo } from "../../supabase/functions/_shared/ipo-identity";

/*
 * One IPO, one row.
 *
 * The three sources name the same issue differently, and every row was keyed
 * by a slug of whatever name its source printed. So one issue became two rows:
 * Chittorgarh's carried the dates and IPO Watch's carried the GMP and lot size,
 * and neither page was complete. Nine current issues were split this way in
 * production - the pairs below are those nine, verbatim.
 */

const PRODUCTION_PAIRS: [string, string][] = [
  ["Qualiance International P", "Qualiance International"],
  ["Apana Logistics P", "Apana Logistics"],
  ["Pranav Constructions P", "Pranav Constructions"],
  ["Kanohar Electricals CT", "Kanohar Electricals"],
  ["Glass Wall Systems (India) CT", "Glass Wall Systems"],
  ["Prasol Chemicals CT", "Prasol Chemicals"],
  ["Steamhouse India", "Steamhouse"],
  ["Maharaja & Speedex India", "Maharaja & Speedex"],
  ["Jindal Supreme (India)", "Jindal Supreme"],
  // Two rows on 2026-09-11: GMP on one, subscription on the other.
  ["Asset Reconstruction Co.(India)", "Asset Reconstruction"],
  ["Asset Reconstruction Company (India) Limited", "Asset Reconstruction"],
  // Plural on the last word: two rows on 2026-10-05 after the sources renamed it.
  ["Jio Platforms", "Jio Platform"],
  ["Glass Wall Systems", "Glass Wall System"],
  // LT (listing today), seen on NSE's own IPO on its listing day, 2026-09-24.
  ["National Stock Exchange of India (NSE) LT", "National Stock Exchange of India (NSE)"],
];

describe("ipoMatchKey", () => {
  it.each(PRODUCTION_PAIRS)("matches %s with %s", (a, b) => {
    expect(ipoMatchKey(a)).toBe(ipoMatchKey(b));
  });

  it("ignores legal suffixes, punctuation and & versus and", () => {
    expect(ipoMatchKey("Om Galaxy Ltd.")).toBe(ipoMatchKey("Om Galaxy Limited"));
    expect(ipoMatchKey("Q&T Foods")).toBe(ipoMatchKey("Q and T Foods"));
    expect(ipoMatchKey("G.V.Electricals (G.V. Electricals )")).toBe(ipoMatchKey("GV Electricals"));
  });

  it("keeps genuinely different companies apart", () => {
    expect(ipoMatchKey("Hero Motors")).not.toBe(ipoMatchKey("Hero MotoCorp"));
    expect(ipoMatchKey("India Glycols")).not.toBe(ipoMatchKey("Glycols"));
    expect(ipoMatchKey("Sham Foam")).not.toBe(ipoMatchKey("Shakti Polytarp"));
  });

  it("drops a plural s only on the last word, never from -ss words or short words", () => {
    expect(ipoMatchKey("Classic Glass")).toBe("classicglass");
    expect(ipoMatchKey("Blue Express")).toBe("blueexpress");
    expect(ipoMatchKey("Mahindra Logistics")).toBe("mahindralogistic");
    expect(ipoMatchKey("Platforms Builders")).toBe("platformsbuilder");
    expect(ipoMatchKey("Ras")).toBe("ras");
  });
});

describe("parseChittorgarh", () => {
  it("strips the CT and P status markers Chittorgarh glues to a name", () => {
    const cells = (name: string) =>
      `<tr><td>${name}</td><td>Book Built</td><td>Sep 8, 2026</td><td>Sep 10, 2026</td><td>Sep 15, 2026</td>` +
      `<td>100 to 105</td><td>50.00</td><td>50.00</td><td>0.00</td><td>50.00</td><td>NSE SME</td><td>X</td><td></td></tr>`;
    const html = `<table><tr><th>Company</th><th>Pricing Method</th><th>Opening Date</th><th>Closing Date</th>` +
      `<th>Listing Date</th><th>Issue Price (Rs.)</th><th>Total Issue Amount</th><th>Fresh</th><th>OFS</th>` +
      `<th>Issue Amount (Rs.cr.)</th><th>Listing at</th><th>Lead Manager</th><th>Compare</th></tr>` +
      cells("Kanohar Electricals Ltd. CT") + cells("Apana Logistics Ltd. P") +
      cells("National Stock Exchange of India (NSE) Ltd. LT") + `</table>`;
    expect(parseChittorgarh(html, "sme").rows.map((r) => r.name)).toEqual([
      "Kanohar Electricals", "Apana Logistics", "National Stock Exchange of India (NSE)",
    ]);
  });
});

describe("reconcileIpos", () => {
  it("merges differently-named rows for the same issue into one", () => {
    const merged = reconcileIpos({
      ipowatch: [{
        slug: "glass-wall-systems", name: "Glass Wall Systems", board: "sme", status: "open",
        price_band_min: null, price_band_max: null, open_date: null, close_date: null, gmp: 66, est_listing_price: null,
      }],
      investorgain: [],
      chittorgarh: [{
        slug: "glass-wall-systems-india", name: "Glass Wall Systems (India)", board: "sme",
        price_band_min: 100, price_band_max: 105, open_date: "2026-09-08", close_date: "2026-09-10",
        listing_date: "2026-09-15", issue_size_crore: 50, detail_url: null,
      }],
    });
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ open_date: "2026-09-08", gmp: 66, issue_size_crore: 50 });
  });
});

const stored = (over: Partial<StoredIpo> & Pick<StoredIpo, "id" | "slug" | "name">): StoredIpo => ({
  created_at: "2026-09-01T00:00:00Z",
  status: "upcoming",
  open_date: null, close_date: null, listing_date: null, allotment_date: null,
  price_band_min: null, price_band_max: null, lot_size: null, issue_size_crore: null,
  registrar: null, rhp_url: null, drhp_url: null,
  subscription_qib: null, subscription_nii: null, subscription_retail: null,
  listing_price: null, listing_gain_pct: null, detail_url: null,
  ...over,
});

describe("planIpoMerges", () => {
  it("folds rows minted from a status-polluted name into the clean one, keeping its slug", () => {
    // Production, 15 Oct 2026: IPO Watch's badge glued onto the name made each status change a new row.
    const plan = planIpoMerges([
      stored({ id: "u", slug: "hd-fire-protect-upcoming", name: "HD Fire Protect Upcoming", created_at: "2026-10-08T00:00:00Z" }),
      stored({ id: "o", slug: "hd-fire-protect-open", name: "HD Fire Protect Open", created_at: "2026-10-13T00:00:00Z" }),
      stored({ id: "c", slug: "dove-soft-closed", name: "Dove Soft Closed", created_at: "2026-09-20T00:00:00Z" }),
      stored({ id: "d", slug: "dove-soft", name: "Dove Soft", created_at: "2026-09-25T00:00:00Z" }),
      stored({ id: "p", slug: "paras-healthcareupcoming", name: "Paras HealthcareUpcoming", created_at: "2026-10-10T00:00:00Z" }),
      stored({ id: "q", slug: "paras-healthcare", name: "Paras Healthcare", created_at: "2026-10-12T00:00:00Z" }),
    ]);
    expect(plan.merges.map((m) => `${m.fromSlug}->${m.intoSlug}`).sort()).toEqual([
      "dove-soft-closed->dove-soft",
      "hd-fire-protect-open->hd-fire-protect-upcoming",
      "paras-healthcareupcoming->paras-healthcare",
    ]);
  });

  it("keeps the first-seen row and folds a later duplicate into it", () => {
    const plan = planIpoMerges([
      stored({ id: "b", slug: "pranav-constructions-p", name: "Pranav Constructions P", created_at: "2026-09-08T00:00:00Z", open_date: "2026-09-07", close_date: "2026-09-09" }),
      stored({ id: "a", slug: "pranav-constructions", name: "Pranav Constructions", created_at: "2026-09-05T00:00:00Z", lot_size: 120 }),
    ]);
    expect(plan.merges).toEqual([{
      fromId: "b", fromSlug: "pranav-constructions-p", intoId: "a", intoSlug: "pranav-constructions",
      // The duplicate's dates fill the keeper's gaps; the keeper's lot size is untouched.
      patch: { open_date: "2026-09-07", close_date: "2026-09-09" },
    }]);
  });

  it("folds an issue rescheduled by a day into its first row", () => {
    // Chittorgarh moved Ravita Engineering Services from 13 to 14 Oct 2026.
    const plan = planIpoMerges([
      stored({ id: "a", slug: "ravita-engineering-services", name: "Ravita Engineering Services", open_date: "2026-10-13", created_at: "2026-10-08T00:00:00Z" }),
      stored({ id: "b", slug: "ravita-engineering", name: "Ravita Engineering Services", open_date: "2026-10-14", created_at: "2026-10-13T00:00:00Z" }),
    ]);
    expect(plan.merges.map((m) => `${m.fromSlug}->${m.intoSlug}`)).toEqual(["ravita-engineering->ravita-engineering-services"]);
  });

  it("never merges two issues whose open dates disagree", () => {
    // Same name, different offerings - e.g. a company that returns to market.
    const plan = planIpoMerges([
      stored({ id: "a", slug: "acme", name: "Acme", open_date: "2025-01-10" }),
      stored({ id: "b", slug: "acme-india", name: "Acme India", open_date: "2026-09-10", created_at: "2026-09-09T00:00:00Z" }),
    ]);
    expect(plan.merges).toEqual([]);
  });

  it("leaves unrelated rows alone", () => {
    const plan = planIpoMerges([
      stored({ id: "a", slug: "hero-motors", name: "Hero Motors" }),
      stored({ id: "b", slug: "sham-foam", name: "Sham Foam" }),
    ]);
    expect(plan.merges).toEqual([]);
  });
});

describe("resolveSlug", () => {
  const survivors = [
    stored({ id: "a", slug: "glass-wall-systems", name: "Glass Wall Systems" }),
    stored({ id: "c", slug: "acme", name: "Acme", open_date: "2025-01-10" }),
  ];

  it("reuses the stored slug for an issue already on record, so its URL and GMP history carry on", () => {
    expect(resolveSlug({ slug: "glass-wall-systems-india", name: "Glass Wall Systems (India)", open_date: "2026-09-08" }, survivors))
      .toBe("glass-wall-systems");
  });

  it("does not attach a new offering to an old one with the same name", () => {
    expect(resolveSlug({ slug: "acme-2026", name: "Acme", open_date: "2026-09-10" }, survivors)).toBe("acme-2026");
  });

  it("keeps its own slug for an issue never seen before", () => {
    expect(resolveSlug({ slug: "new-co", name: "New Co", open_date: null }, survivors)).toBe("new-co");
  });
});

describe("issues known by an abbreviation", () => {
  // IPO Watch lists the exchange's own IPO as "NSE"; Chittorgarh as "National
  // Stock Exchange of India (NSE )". The bracketed abbreviation is the only
  // thing the two names share, and ignoring it listed the issue twice.
  it("merges a row named by the abbreviation with the row that spells it out", () => {
    const merged = reconcileIpos({
      ipowatch: [{
        slug: "nse", name: "NSE", board: "mainboard", status: "upcoming",
        price_band_min: null, price_band_max: null, open_date: null, close_date: null, gmp: 222, est_listing_price: null,
      }],
      investorgain: [],
      chittorgarh: [{
        slug: "national-stock-exchange-of-india-nse", name: "National Stock Exchange of India (NSE )", board: "mainboard",
        price_band_min: null, price_band_max: null, open_date: "2026-09-17", close_date: "2026-09-21",
        listing_date: null, issue_size_crore: null, detail_url: null,
      }],
    });
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ open_date: "2026-09-17", gmp: 222 });
  });

  it("folds the stored duplicate into the first-seen row", () => {
    const plan = planIpoMerges([
      stored({ id: "a", slug: "nse", name: "NSE", created_at: "2026-09-09T17:09:46Z" }),
      stored({ id: "b", slug: "national-stock-exchange-of-india-nse", name: "National Stock Exchange of India (NSE )", created_at: "2026-09-10T11:20:39Z", open_date: "2026-09-17" }),
    ]);
    expect(plan.merges).toEqual([expect.objectContaining({ fromSlug: "national-stock-exchange-of-india-nse", intoSlug: "nse" })]);
  });

  it("writes an incoming issue under the stored abbreviated slug", () => {
    const survivors = [stored({ id: "a", slug: "nse", name: "NSE" })];
    expect(resolveSlug({ slug: "national-stock-exchange-of-india-nse", name: "National Stock Exchange of India (NSE )", open_date: "2026-09-17" }, survivors)).toBe("nse");
  });

  it("does not treat a descriptive bracket as an abbreviation", () => {
    const merged = reconcileIpos({
      ipowatch: [{ slug: "india", name: "India", board: "mainboard", status: "upcoming", price_band_min: null, price_band_max: null, open_date: null, close_date: null, gmp: null, est_listing_price: null }],
      investorgain: [],
      chittorgarh: [{ slug: "glass-wall-systems-india", name: "Glass Wall Systems (India)", board: "sme", price_band_min: null, price_band_max: null, open_date: null, close_date: null, listing_date: null, issue_size_crore: null, detail_url: null }],
    });
    expect(merged).toHaveLength(2);
  });
});

describe("cleanIpoName", () => {
  it("tidies the stray space inside a bracket", () => {
    expect(cleanIpoName("National Stock Exchange of India (NSE )")).toBe("National Stock Exchange of India (NSE)");
  });

  // A source repeated the base name inside its own bracket (11 Dec 2026), which
  // hid the abbreviation and listed OYO twice.
  it("collapses a base name repeated inside its bracket", () => {
    expect(cleanIpoName("Oravel Stays (Oravel Stays (OYO))")).toBe("Oravel Stays (OYO)");
    expect(cleanIpoName("Oravel Stays (Oravel Stays)")).toBe("Oravel Stays");
  });

  it("keeps a descriptive bracket", () => {
    expect(cleanIpoName("Monomark Engineering (India)")).toBe("Monomark Engineering (India)");
  });
});

describe("OYO listed twice (11 Dec 2026)", () => {
  it("folds the abbreviation row into the doubled-name row", () => {
    const plan = planIpoMerges([
      stored({ id: "a", slug: "oravel-stays-oravel-stays-oyo", name: "Oravel Stays (Oravel Stays (OYO))", created_at: "2026-12-07T03:15:07Z", open_date: "2026-12-11" }),
      stored({ id: "b", slug: "oyo", name: "OYO", created_at: "2026-12-07T08:15:11Z", open_date: "2026-12-11" }),
    ]);
    expect(plan.merges).toEqual([expect.objectContaining({ fromSlug: "oyo", intoSlug: "oravel-stays-oravel-stays-oyo" })]);
  });
});

/*
 * IPO Watch's GMP table truncates long names: "Manipal Payment" for Manipal
 * Payment and Identity Solutions (2026-09-11). A prefix is only an identity
 * when the price band agrees and the dates do not disagree - "Tata Capital"
 * and "Tata Capital Housing Finance" are different issuers.
 */
describe("truncated names", () => {
  it("folds a truncated name into the one full name it starts, at the same price band", () => {
    const plan = planIpoMerges([
      stored({ id: "1", slug: "manipal-payment-identity-solutions", name: "Manipal Payment and Identity Solutions", open_date: "2026-09-09", price_band_max: 339, created_at: "2026-09-01T00:00:00Z" }),
      stored({ id: "2", slug: "manipal-payment", name: "Manipal Payment", open_date: null, price_band_max: 339, created_at: "2026-09-05T00:00:00Z" }),
      stored({ id: "3", slug: "manipal-health-enterprises", name: "Manipal Health Enterprises", open_date: "2026-07-29", price_band_max: 590, created_at: "2026-07-01T00:00:00Z" }),
    ]);
    expect(plan.merges.map((m) => `${m.fromSlug}->${m.intoSlug}`)).toEqual(["manipal-payment->manipal-payment-identity-solutions"]);
  });

  it("keeps a shorter name apart when the price band differs or is unknown", () => {
    expect(planIpoMerges([
      stored({ id: "1", slug: "tata-capital", name: "Tata Capital", price_band_max: 326 }),
      stored({ id: "2", slug: "tata-capital-housing-finance", name: "Tata Capital Housing Finance", price_band_max: 210 }),
    ]).merges).toEqual([]);
    expect(planIpoMerges([
      stored({ id: "1", slug: "tata-capital", name: "Tata Capital", price_band_max: null }),
      stored({ id: "2", slug: "tata-capital-housing-finance", name: "Tata Capital Housing Finance", price_band_max: 210 }),
    ]).merges).toEqual([]);
  });

  it("keeps a one-word name apart from every longer name", () => {
    expect(planIpoMerges([
      stored({ id: "1", slug: "manipal", name: "Manipal", price_band_max: 339 }),
      stored({ id: "2", slug: "manipal-payment", name: "Manipal Payment", price_band_max: 339 }),
    ]).merges).toEqual([]);
  });

  it("folds a one-word name into the longer one when price band and lot size both agree", () => {
    const plan = planIpoMerges([
      stored({ id: "1", slug: "zetwerk-manufacturing-business", name: "Zetwerk Manufacturing Business", open_date: "2026-10-15", price_band_max: 151, lot_size: 99, created_at: "2026-10-12T00:00:00Z" }),
      stored({ id: "2", slug: "zetwerk", name: "Zetwerk", price_band_max: 151, lot_size: 99, created_at: "2026-10-12T01:00:00Z" }),
    ]);
    expect(plan.merges.map((m) => `${m.fromSlug}->${m.intoSlug}`)).toEqual(["zetwerk->zetwerk-manufacturing-business"]);
    expect(planIpoMerges([
      stored({ id: "1", slug: "zetwerk-manufacturing-business", name: "Zetwerk Manufacturing Business", price_band_max: 151, lot_size: 99 }),
      stored({ id: "2", slug: "zetwerk", name: "Zetwerk", price_band_max: 151, lot_size: 50 }),
    ]).merges).toEqual([]);
  });

  // IPO Watch's GMP table lists "Zetwerk" with no dates and no lot size; the
  // lot-size rule alone let that stub return after every merge (19 Oct 2026).
  it("folds a dateless, lotless one-word stub into the one dated issue at its price band", () => {
    const plan = planIpoMerges([
      stored({ id: "1", slug: "zetwerk-manufacturing-business", name: "Zetwerk Manufacturing Business", open_date: "2026-10-15", price_band_max: 151, lot_size: 99, created_at: "2026-10-12T00:00:00Z" }),
      stored({ id: "2", slug: "zetwerk", name: "Zetwerk", price_band_max: 151, created_at: "2026-10-16T00:00:00Z" }),
    ]);
    expect(plan.merges.map((m) => `${m.fromSlug}->${m.intoSlug}`)).toEqual(["zetwerk->zetwerk-manufacturing-business"]);
    expect(resolveSlug({ slug: "zetwerk", name: "Zetwerk", open_date: null, price_band_max: 151, lot_size: null }, plan.survivors)).toBe("zetwerk-manufacturing-business");
  });

  it("keeps a dateless one-word stub apart when the longer issue is undated too, or two issues match", () => {
    expect(planIpoMerges([
      stored({ id: "1", slug: "zetwerk-manufacturing-business", name: "Zetwerk Manufacturing Business", price_band_max: 151 }),
      stored({ id: "2", slug: "zetwerk", name: "Zetwerk", price_band_max: 151 }),
    ]).merges).toEqual([]);
    expect(planIpoMerges([
      stored({ id: "1", slug: "tata-capital", name: "Tata Capital", open_date: "2026-10-06", price_band_max: 326 }),
      stored({ id: "2", slug: "tata-technologies", name: "Tata Technologies", open_date: "2026-10-07", price_band_max: 326 }),
      stored({ id: "3", slug: "tata", name: "Tata", price_band_max: 326 }),
    ]).merges).toEqual([]);
  });

  it("resolves an incoming truncated name to the stored full-name row", () => {
    const survivors = [stored({ id: "1", slug: "manipal-payment-identity-solutions", name: "Manipal Payment and Identity Solutions", open_date: "2026-09-09", price_band_max: 339 })];
    expect(resolveSlug({ slug: "manipal-payment", name: "Manipal Payment", open_date: null, price_band_max: 339 }, survivors)).toBe("manipal-payment-identity-solutions");
  });
});

describe("preferFullName", () => {
  it("keeps a stored full name over a truncated incoming one", () => {
    expect(preferFullName("Manipal Payment", "Manipal Payment and Identity Solutions")).toBe("Manipal Payment and Identity Solutions");
  });

  it("takes the incoming name otherwise", () => {
    expect(preferFullName("Manipal Payment and Identity Solutions", "Manipal Payment")).toBe("Manipal Payment and Identity Solutions");
    expect(preferFullName("Rentomojo", null)).toBe("Rentomojo");
    expect(preferFullName("Hero Motors", "Hero MotoCorp")).toBe("Hero Motors");
  });

  it("writes a doubled name back cleaned, whichever side it came from", () => {
    expect(preferFullName("Oravel Stays (Oravel Stays (OYO))", "Oravel Stays (Oravel Stays (OYO))")).toBe("Oravel Stays (OYO)");
    expect(preferFullName("OYO", "Oravel Stays (Oravel Stays (OYO))")).toBe("Oravel Stays (OYO)");
  });
});

describe("adoptStoredIdentity", () => {
  // Production data, 27 Oct 2026: InvestorGain's JSON calls it "Zetwerk", Chittorgarh's list
  // "Zetwerk Manufacturing Business" with no lot size. Reconciled apart, both resolved to the
  // stored slug and the upsert would have carried that slug twice.
  const survivors = [stored({
    id: "z", slug: "zetwerk-manufacturing-business", name: "Zetwerk Manufacturing Business",
    open_date: "2026-10-15", price_band_max: 151, lot_size: 99,
  })];
  const gain = {
    slug: "zetwerk", name: "Zetwerk", board: "mainboard" as const, status: "closed" as const,
    gmp: 3, lot_size: 99, issue_size_crore: 5012.33, price_band_max: 151, open_date: "2026-10-15", close_date: "2026-10-17",
  };
  const chittorgarh = {
    slug: "zetwerk-manufacturing-business", name: "Zetwerk Manufacturing Business", board: "mainboard" as const,
    price_band_min: 143, price_band_max: 151, open_date: "2026-10-15", close_date: "2026-10-17",
    listing_date: null, issue_size_crore: 5012.33, detail_url: null,
  };

  it("gives a source row the stored issue's name, so reconcile groups the sources as one issue", () => {
    const reconciled = reconcileIpos({
      ipowatch: [],
      investorgain: adoptStoredIdentity([gain], survivors),
      chittorgarh: adoptStoredIdentity([chittorgarh], survivors),
    });

    expect(reconciled).toHaveLength(1);
    expect(resolveSlug(reconciled[0], survivors)).toBe("zetwerk-manufacturing-business");
    expect(reconciled[0]).toMatchObject({ gmp: 3, lot_size: 99, price_band_min: 143 });
  });

  it("leaves a row that matches nothing on record untouched", () => {
    const fresh = { ...gain, slug: "new-co", name: "New Co", price_band_max: 90 };
    expect(adoptStoredIdentity([fresh], survivors)).toEqual([fresh]);
  });
});
