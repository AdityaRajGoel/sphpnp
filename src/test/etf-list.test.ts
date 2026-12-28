import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseEtfList } from "../../supabase/functions/_shared/nse-etf";

const rows = parseEtfList(readFileSync("src/test/fixtures/nse-filings/etf-list.csv", "utf8"));
const of = (symbol: string) => rows.find((r) => r.symbol === symbol)!;

describe("parseEtfList", () => {
  it("reads what a fund follows, when it was listed and its ISIN", () => {
    expect(of("NIFTYBEES")).toEqual({ symbol: "NIFTYBEES", isin: "INF204KB14I2", underlying: "Nifty 50", kind: "equity", tracks: "Nifty 50", listed_on: "2002-01-08", face_value: 1 });
    expect(of("HDFCNIFIT").face_value).toBe(299.92);
  });
  it("gives one name to an index that NSE spells three ways", () => {
    expect(new Set(["ITBEES", "IT", "IVZITETF", "HDFCNIFIT"].map((s) => of(s).tracks))).toEqual(new Set(["Nifty IT"]));
    expect(of("MNC").tracks).toBe("Nifty MNC");
    expect(of("MOMNC").tracks).toBe("Nifty MNC");
  });
  it("puts NSE's own groups in plain words", () => {
    expect([of("GOLDBEES").tracks, of("GSEC10ABSL").tracks, of("LIQUIDBEES").tracks, of("MON100").tracks]).toEqual(["Gold", "Government securities", "Overnight and liquid", "Overseas index"]);
    expect(of("MON100").kind).toBe("overseas");
  });
  it("returns nothing for a file it does not know", () => {
    expect(parseEtfList("a,b\n1,2")).toEqual([]);
  });
});
