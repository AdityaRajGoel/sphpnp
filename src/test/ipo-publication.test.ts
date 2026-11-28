import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { forPublication, gmpPublishable } from "../../supabase/functions/_shared/ipo-publication";
import { detailSections } from "../../supabase/functions/_shared/ipo-detail";
import { ipoInsights, issueSteps } from "@/lib/ipo-insights";
import type { Ipo } from "@/lib/ipo";

/*
 * SEBI PR 75/2026: no GMP for an issue that has not listed. Collection goes on;
 * publication waits for listing. Broker recommendation counts are never shown.
 */

const TODAY = "2026-11-28";
const row = (over: Record<string, unknown>) => ({
  status: "open" as const, listing_date: null as string | null, gmp: 18, est_listing_price: 118,
  gmp_history: [{ captured_at: "2026-11-27T10:00:00Z", gmp: 18, est_listing_price: 118, source: "x" }],
  details: { sections: [
    { title: "IPO Lot Size", tables: [], lines: ["Investors can bid for a minimum of 37 shares."] },
    { title: "Acme IPO Recommendations", tables: [[["Review By", "Subscribe", "Avoid"], ["Brokers", "6", "0"]]], lines: [] },
    { title: "About Acme", tables: [], lines: ["Acme makes widgets.", "Acme IPO GMP today is ₹18."] },
  ] },
  news: [{ title: "Acme IPO GMP jumps 20%", source: "S", url: "https://a", published_at: "" }, { title: "Acme IPO subscribed 4x", source: "S", url: "https://b", published_at: "" }],
  ...over,
});

describe("gmpPublishable", () => {
  it("allows GMP only for a listed issue, and not on listing day", () => {
    expect(gmpPublishable({ status: "upcoming", listing_date: null }, TODAY)).toBe(false);
    expect(gmpPublishable({ status: "open", listing_date: null }, TODAY)).toBe(false);
    expect(gmpPublishable({ status: "closed", listing_date: "2026-12-02" }, TODAY)).toBe(false);
    expect(gmpPublishable({ status: "listed", listing_date: TODAY }, TODAY)).toBe(false);
    expect(gmpPublishable({ status: "listed", listing_date: "2026-11-20" }, TODAY)).toBe(true);
  });
});

describe("forPublication", () => {
  it("strips GMP, the GMP estimate, GMP lines and headlines before listing, and always the recommendations", () => {
    const out = forPublication(row({}), TODAY);
    expect(out).toMatchObject({ gmp: null, est_listing_price: null, gmp_history: [], gmp_withheld: true });
    expect(out.details.sections.map((s) => s.title)).toEqual(["IPO Lot Size", "About Acme"]);
    expect(out.details.sections[1].lines).toEqual(["Acme makes widgets."]);
    expect(out.news.map((n) => n.title)).toEqual(["Acme IPO subscribed 4x"]);
  });

  it("keeps a listed issue's GMP as history but still drops the recommendations", () => {
    const out = forPublication(row({ status: "listed", listing_date: "2026-11-20" }), TODAY);
    expect(out).toMatchObject({ gmp: 18, est_listing_price: 118, gmp_withheld: false });
    expect(out.gmp_history).toHaveLength(1);
    expect(out.details.sections.map((s) => s.title)).toEqual(["IPO Lot Size", "About Acme"]);
    expect(out.news).toHaveLength(2);
  });
});

describe("ipoInsights", () => {
  const html = readFileSync("src/test/fixtures/ipo/chittorgarh-detail-rentomojo.html", "utf8");
  const ipo = {
    status: "listed", board: "mainboard", listing_date: "2026-09-17", fresh_issue_crore: 150, ofs_crore: 1106, sale_type: "Fresh capital cum OFS",
    promoter_holding_pre: 21.49, promoter_holding_post: 19.94, min_investment: 14948, min_investment_lots: 1, min_investment_shares: 37, min_investment_category: "Retail",
    details: { sections: detailSections(html) },
  } as unknown as Ipo;

  it("reads the financials, valuation and KPIs the issue page printed", () => {
    const { figures } = ipoInsights(ipo);
    const byLabel = Object.fromEntries(figures.map((f) => [f.label, f]));
    expect(byLabel["Revenue (total income)"]).toMatchObject({ value: "₹394.09 Cr", note: "+44.9% on the year before" });
    expect(byLabel["Profit after tax"]).toMatchObject({ value: "₹104.3 Cr", note: "+141.9% on the year before" });
    expect(byLabel["P/E after the issue"].value).toBe("40.73x");
    expect(byLabel["Debt to equity"]).toMatchObject({ value: "0.63", note: "Mar 31, 2026" });
  });

  it("lists neutral points: OFS share, promoter holding, dilution and the anchor lock-in", () => {
    const { points } = ipoInsights(ipo);
    expect(points).toContain("₹1,106 Cr of the issue (88%) is an offer for sale: that money goes to the selling shareholders, not the company. The ₹150 Cr fresh issue goes to the company.");
    expect(points).toContain("Promoter holding goes from 21.49% before the issue to 19.94% after it.");
    expect(points.some((p) => p.startsWith("The issue adds 37,15,449 new shares, 3.5%"))).toBe(true);
    expect(points.some((p) => p.startsWith("Anchor investors took ₹376.07 Cr"))).toBe(true);
    expect(points.join(" ")).not.toMatch(/subscribe|avoid|recommend|buy|sell\b/i);
  });

  it("compares full years when the newest column is a part period", () => {
    const stub = { ...ipo, details: { sections: detailSections(readFileSync("src/test/fixtures/ipo/chittorgarh-detail-jindal-supreme.html", "utf8")) } } as Ipo;
    const { figures, points } = ipoInsights(stub);
    expect(figures.find((f) => f.label === "Revenue (total income)")?.value).toBe("₹675.94 Cr");
    expect(points).toContain("The newest figures (30 Jun 2026) cover part of a year; the comparisons here use full years.");
  });
});

describe("ipoInsights valuation", () => {
  it("never prints a negative-earnings P/E as a multiple", () => {
    const ipo = { status: "open", board: "mainboard", listing_date: null, fresh_issue_crore: null, ofs_crore: null, sale_type: null, promoter_holding_pre: null, promoter_holding_post: null, min_investment: null, min_investment_lots: null, min_investment_shares: null, min_investment_category: null,
      details: { sections: [{ title: "IPO Valuation", lines: [], tables: [[["Valuation Metric", "Pre IPO", "Post IPO"], ["P/E (x)", "-ve", "-ve"], ["Market Cap at Offer Price", "₹900Cr.", "₹1,190.90 Cr"]]] }] } } as unknown as Ipo;
    const { figures, points } = ipoInsights(ipo);
    expect(figures.map((f) => f.label)).not.toContain("P/E after the issue");
    expect(points).toContain("At the upper band the issue values the company at ₹1,190.90 Cr; post-issue earnings per share are negative, so there is no P/E.");
  });
});

describe("issueSteps", () => {
  it("marks past steps done and the first step from today on as current", () => {
    const steps = issueSteps({ open_date: "2026-11-25", close_date: "2026-11-27", allotment_date: "2026-11-30", refund_date: null, credit_date: "2026-12-01", listing_date: "2026-12-02" } as Ipo, TODAY);
    expect(steps.map((s) => `${s.label}:${s.state}`)).toEqual(["Bidding opens:done", "Bidding closes:done", "Allotment:next", "Shares credited:later", "Listing:later"]);
  });
});
