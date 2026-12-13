import { describe, it, expect } from "vitest";
import { researchOnly, stripCallSections } from "../../supabase/functions/_shared/research-only";

const MD = [
  "### Executive Summary",
  "Price is near the 52-week high.",
  "### 📊 Trade Setup",
  "| Entry | ₹100 |",
  "#### Notes",
  "Stop below ₹90.",
  "### Risk Factors",
  "- Margin pressure",
  "### Verdict",
  "**BUY** with a 3-month view.",
].join("\n");

describe("stripCallSections", () => {
  it("drops Verdict and Trade Setup sections, with their subsections, and keeps the rest", () => {
    expect(stripCallSections(MD)).toBe(
      ["### Executive Summary", "Price is near the 52-week high.", "### Risk Factors", "- Margin pressure"].join("\n"),
    );
  });
});

describe("researchOnly", () => {
  const report = {
    markdown_report: MD,
    structured_data: {
      sentiment_score: 64,
      action_verdict: "BUY",
      rating_label: "ACCUMULATE",
      confidence: 70,
      price_targets: { support: 95, resistance: 120, target_1m: 110, target_3m: 125 },
      analyst_consensus: { rating: "strong_buy", target_mean: 140 },
      committee: { members: [], quant_verdict: "BUY", agreement: "Unanimous" },
      bullish_signals: ["Above 200-DMA"],
    },
  };

  it("removes every call, rating and target but keeps data and levels", () => {
    const out = researchOnly(report) as typeof report;
    expect(out.structured_data).toEqual({
      price_targets: { support: 95, resistance: 120 },
      bullish_signals: ["Above 200-DMA"],
    });
    expect(out.markdown_report).not.toMatch(/BUY|Trade Setup|Verdict/);
  });

  it("does not mutate the report it is given", () => {
    researchOnly(report);
    expect(report.structured_data.action_verdict).toBe("BUY");
  });

  it("passes a plain-text report through with its call sections removed", () => {
    expect(researchOnly("### Verdict\nSELL")).toBe("");
  });
});

describe("call wording guard", () => {
  it("drops bullets and sentences that make a call, keeps facts that use the same words", () => {
    const md = [
      "### Executive Summary",
      "Revenue rose 18% YoY. The stock looks undervalued at these levels. Support may hold at ₹2,100.",
      "- Board approved a share buyback of ₹500 Cr",
      "- Investors may consider buying on dips; a strong buy for the long term",
      "- Promoters bought 0.4% in the open market",
      "- Price target of ₹3,000 by brokers",
      "- Credit rating reaffirmed at AA+ by CRISIL",
    ].join("\n");
    expect(researchOnly(md)).toBe([
      "### Executive Summary",
      "Revenue rose 18% YoY. Support may hold at ₹2,100.",
      "- Board approved a share buyback of ₹500 Cr",
      "- Promoters bought 0.4% in the open market",
      "- Credit rating reaffirmed at AA+ by CRISIL",
    ].join("\n"));
  });

  it("filters the signal lists and drops score fields from old cached reports", () => {
    const out = researchOnly({
      markdown_report: "ok",
      structured_data: {
        sentiment_score: 70, momentum_score: 60, insights: { quality: 80 }, score_breakdown: { technical: 60 },
        bullish_signals: ["ROE 21% vs sector 14%", "Accumulate near ₹1,200"],
        bearish_signals: ["Overvalued vs peers", "Debt/equity 1.4"],
      },
    });
    expect(out.structured_data).toEqual({
      bullish_signals: ["ROE 21% vs sector 14%"],
      bearish_signals: ["Debt/equity 1.4"],
    });
  });
});
