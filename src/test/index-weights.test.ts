import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isZip, parseIndexWeights, WEIGHT_FILES, weightUrls } from "../../supabase/functions/_shared/index-weights";
import { WEIGHTED_INDICES } from "@/lib/market-lists";

const csv = readFileSync("src/test/fixtures/nse-market/nifty50_mcwb.csv", "utf-8");

describe("index weights", () => {
  it("reads fifty weights that come to 100, and the day they are for", () => {
    const rows = parseIndexWeights(csv, "NIFTY 50");
    expect(rows).toHaveLength(50);
    expect(rows[0]).toEqual({ index_name: "NIFTY 50", symbol: "ADANIENT", as_of: "2026-11-30", weight: 0.74, beta: 1.45, volatility: 1.56 });
    expect(rows.reduce((sum, r) => sum + r.weight, 0)).toBeCloseTo(100, 1);
  });
  it("refuses a file with stocks missing, no date or other columns", () => {
    expect(() => parseIndexWeights(csv.replace(/^1,ADANIENT[^\n]*\n/m, "").replace(/^2,ADANIPORTS[^\n]*\n/m, ""), "NIFTY 50")).toThrow("48 stocks");
    expect(() => parseIndexWeights(csv.replace("Last day of trading was", ""), "NIFTY 50")).toThrow("date");
    expect(() => parseIndexWeights(csv.replace("Weightage (%)", "Share"), "NIFTY 50")).toThrow("columns");
  });
  it("asks for last month first, also in January", () => {
    expect(weightUrls("2026-12-31").map((u) => u.slice(-9))).toEqual(["nov26.zip", "oct26.zip", "sep26.zip"]);
    expect(weightUrls("2027-01-02")[0]).toMatch(/mcwb_dec26\.zip$/);
  });
  it("tells an archive from the web page given for a month not out yet", () => {
    expect(isZip(new TextEncoder().encode("PK\u0003\u0004"))).toBe(true);
    expect(isZip(new TextEncoder().encode("<!DOCTYPE html>"))).toBe(false);
  });
  it("shows weights for the indices it collects", () => {
    expect(WEIGHTED_INDICES).toEqual(Object.keys(WEIGHT_FILES));
  });
});
