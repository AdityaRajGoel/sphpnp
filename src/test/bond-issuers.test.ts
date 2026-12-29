import { describe, expect, it } from "vitest";
import { bondsOf, issuerListings, latestRatings, listingsFor, tradedFirst } from "@/lib/bond-issuers";
import { bondSearchPath } from "../../supabase/functions/_shared/site-index";

const bond = (isin: string, issuer: string, matures_on: string | null = "2030-01-01") => ({ isin, issuer, matures_on });
const sec = (symbol: string, isin: string, updated_at = "2026-12-27") => ({ symbol, isin, updated_at });
const BONDS = [
  bond("INE002A08001", "Reliance Industries Limited", "2031-09-16"), bond("INE002A08002", "Reliance Industries Limited", "2028-01-01"),
  bond("INE155A08001", "Tata Motors Limited"), bond("INE1TAE08001", "Tata Motors Limited"),
  bond("INE726G08001", "ICICI Life Insurance Limited"),
  bond("INE219X07001", "IndiGrid Infrastructure Trust"),
  bond("INE976I08001", "Tata Capital Limited"), bond("INE306N08001", "Tata Capital Limited"),
  bond("INE557F08001", "National Housing Bank"),
];
const index = issuerListings(BONDS, {
  securities: [sec("RELIANCE", "INE002A01018"), sec("TMPV", "INE155A01022"), sec("TMCV", "INE1TAE01010"), sec("ICICIPRULI", "INE726G01019", "2026-10-18"), sec("ICICILIFE", "INE726G01019"), sec("TATACAP", "INE976I01016")],
  profiles: [sec("INDIGRID", "INE219X23014"), sec("RELIANCE", "INE002A01018")],
  trusts: [sec("INDIGRID", "INE219X23014")],
});
const symbols = (issuer: string) => listingsFor(index, issuer).map((l) => `${l.kind} ${l.symbol}`);

describe("who an issuer is on the exchange", () => {
  it("matches on the first seven characters of the ISIN", () => expect(symbols("Reliance Industries Limited")).toEqual(["stock RELIANCE"]));
  it("gives both companies when one name's bonds carry two", () => expect(symbols("Tata Motors Limited")).toEqual(["stock TMCV", "stock TMPV"]));
  it("takes the current symbol after a rename", () => expect(symbols("ICICI Life Insurance Limited")).toEqual(["stock ICICILIFE"]));
  it("sends a trust to its trust page", () => expect(listingsFor(index, "IndiGrid Infrastructure Trust")).toMatchObject([{ kind: "trust", symbol: "INDIGRID", path: "/reits/INDIGRID" }]));
  it("carries a match over to the same issuer's other ISIN codes, however Limited is written", () => {
    expect(symbols("Tata Capital Ltd.")).toEqual(["stock TATACAP"]);
  });
  it("leaves an unlisted issuer without a link", () => expect(symbols("National Housing Bank")).toEqual([]));
});

describe("a company's own bonds", () => {
  it("lists them latest maturity first and leaves out repaid ones", () => {
    const own = bondsOf([...BONDS, bond("INE002A08003", "Reliance Industries Limited", "2026-01-01")], index, "RELIANCE", "2026-12-30");
    expect(own.map((b) => b.isin)).toEqual(["INE002A08001", "INE002A08002"]);
  });
  it("shows a shared name's bonds to both companies", () => {
    expect(bondsOf(BONDS, index, "TMPV", "2026-12-30")).toHaveLength(2);
    expect(bondsOf(BONDS, index, "TMCV", "2026-12-30")).toHaveLength(2);
  });
});

it("puts bonds with a price first and leaves the rest in the order given", () => {
  const b = (isin: string, traded_on: string | null) => ({ isin, traded_on });
  expect(tradedFirst([b("A", null), b("B", "2026-12-01"), b("C", null), b("D", "2026-12-29")]).map((x) => x.isin)).toEqual(["D", "B", "A", "C"]);
});

it("keeps each agency's latest rating of each bond", () => {
  const r = (isin: string, agency: string | null, rating: string, rating_date: string | null) => ({ isin, agency, rating, rating_date, action: "reaffirmed" });
  const got = latestRatings([r("A", "ICRA Limited", "AA", "2026-01-01"), r("A", "ICRA Limited", "AA+", "2026-06-01"), r("A", "CRISIL Ratings Limited", "AAA", "2026-03-01"), r("B", null, "A", null)]);
  expect(got.get("A")!.map((x) => `${x.agency} ${x.rating}`)).toEqual(["ICRA Limited AA+", "CRISIL Ratings Limited AAA"]);
  expect(got.get("B")).toHaveLength(1);
});

it("links to a search the bond list can answer", () => {
  expect(bondSearchPath("L&T Finance Limited")).toBe("/bonds/company?q=L%26T%20Finance%20Limited");
  // The list drops brackets from what is searched for, so the link stops before them.
  expect(bondSearchPath("Nomura Capital (India) Private Limited")).toBe("/bonds/company?q=Nomura%20Capital");
});
