import { describe, expect, it } from "vitest";
import { businessPeers, type PeerFigures } from "@/lib/business-peers";
import { groupOf, pageFinder, shortCompanyName } from "@/lib/company-links";
import { resultReactions } from "@/lib/result-reactions";
import { riskFromBars } from "@/lib/risk-from-bars";
import type { EodBar } from "@/lib/lite-stock";
import type { RelatedPartyLink } from "../../supabase/functions/_shared/filing-links";

const figure = (symbol: string, market_cap_cr: number | null, sub_industry: string | null = "Tyres"): PeerFigures => ({
  symbol, name: `${symbol} Limited`, sub_industry, close: 100, change_pct: 1, market_cap_cr, pe: 20, high_52: 120, low_52: 80, trade_date: "2026-12-24",
});

describe("companies in the same line of business", () => {
  it("lists the largest first and says where this one stands", () => {
    const peers = businessPeers([figure("SMALL", 10), figure("BIG", 1000), figure("MID", 100)], "MID");
    expect(peers?.rows.map((r) => r.symbol)).toEqual(["BIG", "MID", "SMALL"]);
    expect(peers).toMatchObject({ business: "Tyres", total: 3, rank: 2 });
  });

  it("keeps a small company in its own table when eight larger ones fill it", () => {
    const large = Array.from({ length: 12 }, (_, i) => figure(`L${i}`, 1000 - i));
    const peers = businessPeers([...large, figure("ME", 1)], "ME");
    expect(peers?.rows).toHaveLength(8);
    expect(peers?.rows.at(-1)?.symbol).toBe("ME");
    expect(peers?.rank).toBe(13);
  });

  it("gives no rank without a market value, and nothing at all for a company alone in its line", () => {
    expect(businessPeers([figure("BIG", 1000), figure("ME", null)], "ME")?.rank).toBeNull();
    expect(businessPeers([figure("ME", 10)], "ME")).toBeNull();
    expect(businessPeers([figure("BIG", 1000), figure("OTHER", 10)], "ME")).toBeNull();
  });
});

const bar = (trade_date: string, close: number) => ({ trade_date, open: close, high: close, low: close, close, volume: 1000 }) as unknown as EodBar;

describe("the price around results", () => {
  const bars = [bar("2026-11-05", 100), bar("2026-11-06", 104), bar("2026-11-09", 110)];

  it("runs from the close before the filing day to the close of the session after it", () => {
    // 19:30 in India on Friday the 6th.
    const [r] = resultReactions([{ symbol: "X", period_end: "2026-09-30", filed_at: "2026-11-06T14:00:00Z" }], bars);
    expect(r).toMatchObject({ filed_on: "2026-11-06", before: { date: "2026-11-05", close: 100 }, after: { date: "2026-11-09", close: 110 } });
    expect(r.changePct).toBeCloseTo(10);
  });

  it("dates a filing made after midnight in India to the new day", () => {
    const [r] = resultReactions([{ symbol: "X", period_end: "2026-09-30", filed_at: "2026-11-05T19:00:00Z" }], bars);
    expect(r.filed_on).toBe("2026-11-06");
  });

  it("leaves out a quarter whose next session has not closed, one filed months late, and one with bars missing", () => {
    expect(resultReactions([{ symbol: "X", period_end: "2026-09-30", filed_at: "2026-11-09T10:00:00Z" }], bars)).toEqual([]);
    expect(resultReactions([{ symbol: "X", period_end: "2026-03-31", filed_at: "2026-11-06T10:00:00Z" }], bars)).toEqual([]);
    expect(resultReactions([{ symbol: "X", period_end: "2026-09-30", filed_at: "2026-11-06T10:00:00Z" }], [bar("2026-10-01", 90), bar("2026-11-09", 110)])).toEqual([]);
  });
});

describe("risk worked out from the daily prices", () => {
  const series = (n: number) => Array.from({ length: n }, (_, i) => bar(new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), 100 + Math.sin(i / 3) * 5 + i * 0.1));

  it("says nothing on a short history", () => {
    expect(riskFromBars(series(30), [], [])).toBeNull();
  });

  it("gives volatility and names its benchmark on a year of prices", () => {
    const bars = series(260);
    const risk = riskFromBars(bars, bars as never, []);
    expect(risk?.benchmark).toBe("Nifty 50");
    expect(risk?.volatility_1y).toBeGreaterThan(0);
  });
});

describe("links from a company's name to its page here", () => {
  const link = (target_kind: "stock" | "unlisted", target: string, target_name: string): RelatedPartyLink => ({
    filer: "TATAPOWER", filer_name: "Tata Power Company Limited", target_kind, target, target_name,
    relationship: null, deals: [], by_subsidiary: false, period_end: "2026-09-30", source_url: null,
  });
  const find = pageFinder([link("stock", "TCS", "Tata Consultancy Services Limited"), link("unlisted", "nayara-energy", "Nayara Energy Limited Unlisted Shares")]);

  it("finds the page however the filing wrote the name", () => {
    expect(find("M/s. Tata Consultancy Services Ltd")).toBe("/stock/TCS");
    expect(find("Nayara Energy Limited")).toBe("/unlisted-space/nayara-energy");
    expect(find("Some Trust")).toBeNull();
  });

  it("takes the stored group list, or works it out for a row stored before there was one", () => {
    const deal = { entity: null, party: "Acme Finance Limited", relationship: "Wholly owned subsidiary", type: "Loan", amount: 1 };
    const filing = (data: object) => ({ period_end: "2026-09-30", source_url: null, data: { transactions: [deal], ...data } }) as never;
    expect(groupOf(filing({}))).toEqual([{ name: "Acme Finance Limited", role: "subsidiary" }]);
    expect(groupOf(filing({ group: [{ name: "Acme Holdings", role: "parent" }] }))).toEqual([{ name: "Acme Holdings", role: "parent" }]);
    expect(groupOf(null)).toEqual([]);
  });
});

describe("company names in tables", () => {
  it("drops the legal suffix and keeps initials in capitals", () => {
    expect(shortCompanyName("KRBL Limited")).toBe("KRBL");
    expect(shortCompanyName("CEAT LIMITED")).toBe("CEAT");
    expect(shortCompanyName("Krbl")).toBe("KRBL");
    expect(shortCompanyName("Ceat Ltd")).toBe("CEAT");
    expect(shortCompanyName("Dr Agarwals Eye Hospital")).toBe("Dr Agarwals Eye Hospital");
    expect(shortCompanyName("Mrs Bectors Food")).toBe("Mrs Bectors Food");
    expect(shortCompanyName("Titan Company")).toBe("Titan Company");
    expect(shortCompanyName("TATA POWER COMPANY PRIVATE LIMITED")).toBe("Tata Power Company");
    expect(shortCompanyName("Gujarat Ambuja Exports Ltd.")).toBe("Gujarat Ambuja Exports");
  });
});
