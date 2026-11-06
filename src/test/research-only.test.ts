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
      sentiment_score: 64,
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
