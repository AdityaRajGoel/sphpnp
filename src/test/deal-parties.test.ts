import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { normalizePartyName, partyDescription, partySlug, partyTitle, perMonth, perStock, slugToKey, summariseParty, type PartyDeal } from "@/lib/deal-parties";

// Spelling variants as NSE publishes them (taken from the live deal_history).
const GROUPS: Record<string, string[]> = {
  "SETU SECURITIES PRIVATE LIMITED": ["SETU SECURITIES PVT LTD", "Setu Securities Private Limited", "SETU SECURITIES PVT. LTD."],
  "SBI LIFE INSURANCE COMPANY LIMITED": ["SBI LIFE INSURANCE COMPANY LIMITED", "SBI LIFE INSURANCE COMPANY LTD."],
  "KOTAK MAHINDRA MUTUAL FUND": ["KOTAK MAHINDRA MUTUAL FUND", "KOTAK MAHINDRA MUTUAL FUND .", "KOTAK MAHINDRA MUTUAL FUND."],
  "MOTILAL OSWAL MUTUAL FUND": ["MOTILAL OSWAL MUTUAL FUND", "MOTILAL  OSWAL  MUTUAL  FUND"],
  "GOLDMAN SACHS SINGAPORE PTE ODI": ["GOLDMAN SACHS (SINGAPORE) PTE - ODI", "GOLDMAN SACHS (SINGAPORE) PTE.- ODI"],
  "NEOMILE GROWTH FUND SERIES I": ["NEOMILE GROWTH FUND - SERIES I", "NEOMILE GROWTH FUND-SERIES I"],
  "INTEGRATED CORE STRATEGIES ASIA PTE LIMITED": ["INTEGRATED CORE STRATEGIES (ASIA) PTE. LTD.", "INTEGRATED CORE STRATEGIES ASIA PTE LTD"],
};

describe("normalizePartyName", () => {
  it.each(Object.entries(GROUPS))("groups the variants of %s", (key, variants) => {
    for (const v of variants) expect(normalizePartyName(v)).toBe(key);
  });

  it("keeps LLP and does not rewrite words that merely contain PVT or LTD", () => {
    expect(normalizePartyName("Foo Capital LLP")).toBe("FOO CAPITAL LLP");
    expect(normalizePartyName("PVTECH LTDA")).toBe("PVTECH LTDA");
  });

  it("rewrites repeated and adjacent short forms", () => {
    expect(normalizePartyName("PVT PVT LTD LTD")).toBe("PRIVATE PRIVATE LIMITED LIMITED");
  });

  it("returns an empty key for blank or punctuation-only names", () => {
    expect(normalizePartyName(null)).toBe("");
    expect(normalizePartyName(" - . ")).toBe("");
  });

  it("matches the rules written into the SQL function", () => {
    const sql = readFileSync("supabase/migrations/20261212180000_deal_parties.sql", "utf-8");
    expect(sql).toContain("'[.''’]'");
    expect(sql).toContain("'[^A-Z0-9]+', ' '");
    expect(sql).toContain("when 'PVT' then 'PRIVATE' when 'LTD' then 'LIMITED'");
  });
});

describe("partySlug", () => {
  it("is the hyphenated lowercase key and reverses to it", () => {
    const slug = partySlug("Setu Securities Pvt. Ltd.");
    expect(slug).toBe("setu-securities-private-limited");
    expect(slugToKey(slug)).toBe("SETU SECURITIES PRIVATE LIMITED");
  });

  it("gives every variant of one party the same slug", () => {
    const slugs = new Set(GROUPS["KOTAK MAHINDRA MUTUAL FUND"].map(partySlug));
    expect(slugs.size).toBe(1);
  });
});

const deal = (o: Partial<PartyDeal>): PartyDeal => ({ party_key: "X", deal_key: "k", trade_date: "2026-01-05", kind: "bulk", symbol: "AAA", company: "Aaa Ltd", client: "X", side: "buy", quantity: 1_000_000, price: 100, ...o });

describe("party aggregates", () => {
  const deals = [
    deal({ deal_key: "1", trade_date: "2026-01-05", side: "buy", quantity: 1_000_000, price: 100 }),
    deal({ deal_key: "2", trade_date: "2026-02-10", side: "sell", quantity: 500_000, price: 100, client: "X LTD" }),
    deal({ deal_key: "3", trade_date: "2026-02-11", symbol: "BBB", side: "buy", quantity: 200_000, price: 50 }),
  ];

  it("totals value in rupees crore", () => {
    const s = summariseParty(deals);
    expect(s).toMatchObject({ deals: 3, stocks: 2, firstDate: "2026-01-05", lastDate: "2026-02-11" });
    expect(s.boughtCr).toBeCloseTo(11); expect(s.soldCr).toBeCloseTo(5); expect(s.netCr).toBeCloseTo(6);
    expect(s.variants).toEqual(["X", "X LTD"]);
  });

  it("summarises per stock and per month", () => {
    expect(perStock(deals).map((r) => [r.symbol, r.deals])).toEqual([["AAA", 2], ["BBB", 1]]);
    expect(perMonth(deals).map((m) => [m.month, +m.boughtCr.toFixed(2), +m.soldCr.toFixed(2)])).toEqual([["2026-01", 10, 0], ["2026-02", 1, 5]]);
  });
});

describe("partyTitle and partyDescription", () => {
  it("keeps a normal name whole, brand included", () => {
    expect(partyTitle("SBI Mutual Fund")).toBe("SBI Mutual Fund: Bulk and Block Deals | Rajat Finance");
  });

  it("gives up the brand, then a word, before it cuts the name", () => {
    expect(partyTitle("GRAVITON RESEARCH CAPITAL LLP")).toBe("GRAVITON RESEARCH CAPITAL LLP: Bulk and Block Deals");
    expect(partyTitle("GOLDMAN SACHS BANK EUROPE SE - ODI OFFSHORE")).toBe("GOLDMAN SACHS BANK EUROPE SE - ODI OFFSHORE: Bulk Deals");
  });

  it("cuts a very long name at a word, within 60 characters", () => {
    expect(partyTitle("CULLINAN OPPRTS FUND VCC CULLINAN OPPORTUNITIES INCORPORATED VCC SUB FUND 1")).toBe("CULLINAN OPPRTS FUND VCC CULLINAN…: Bulk Deals");
  });

  it("keeps the description in the 110-160 range for short and long names", () => {
    for (const n of ["A B", "SBI Mutual Fund", "CULLINAN OPPRTS FUND VCC CULLINAN OPPORTUNITIES INCORPORATED VCC SUB FUND 1"]) {
      expect(partyDescription(n).length).toBeGreaterThanOrEqual(110);
      expect(partyDescription(n).length).toBeLessThanOrEqual(160);
    }
  });
});
