import { describe, expect, it } from "vitest";
import { filingUrl, listingForms, newListings, parseListing, type ListingForm } from "../../supabase/functions/_shared/us-listings";

const form = (over: Partial<ListingForm>): ListingForm => ({ cik: 7, form: "424B4", name: "Acme Bio, Inc.", day: "2026-10-16", path: "edgar/data/7/0001-26-000001.txt", ...over });
const filing = (cover: string, industry = "PHARMACEUTICAL PREPARATIONS [2834]") => `<SEC-HEADER>\n\t\tSTANDARD INDUSTRIAL CLASSIFICATION:\t${industry}\n</SEC-HEADER>\n<TEXT>\n<html><style>.a{price:$1}</style>${cover}`;
const COMPANY = `<p>Filed Pursuant to Rule 424(b)(4)</p><p>This is an initial public offering. The initial public offering price per share is $18.00. Our stock has been approved for listing on the Nasdaq Global Market under the symbol &ldquo;CTY.&rdquo;</p><td>Initial public offering price</td><td>$</td><td>18.00</td><td>$</td><td>199,999,998</td><p>Prospectus dated October&nbsp;15, 2026</p>`;

describe("the day's list", () => {
  it("keeps final prospectuses and exchange certificates only", () => {
    const list = [
      "Form Type   Company Name                CIK         Date Filed  File Name",
      "424B4            Acme Bio, Inc.          7      20261016    edgar/data/7/0001-26-000001.txt     ",
      "424B3            Fund of Notes           8      20261016    edgar/data/8/0001-26-000002.txt     ",
      "CERT             Acme Bio, Inc.          7      20261015    edgar/data/7/0001-26-000003.txt     ",
      "1-A POS          Small Co                9      20261016    edgar/data/9/0001-26-000004.txt     ",
    ].join("\n");
    expect(listingForms(list)).toEqual([form({}), form({ form: "CERT", day: "2026-10-15", path: "edgar/data/7/0001-26-000003.txt" })]);
  });
});

describe("a new listing", () => {
  const cert = form({ form: "CERT", day: "2026-10-15" });
  it("needs a prospectus with a certificate beside it", () => {
    expect(newListings([form({}), cert])).toEqual([form({})]);
    expect(newListings([form({})])).toEqual([]);
    expect(newListings([cert])).toEqual([]);
    expect(newListings([form({}), { ...cert, cik: 8 }])).toEqual([]);
  });
  it("counts from 7 days before the certificate to 21 days after it", () => {
    const on = (day: string) => newListings([form({ day }), cert]).length;
    expect([on("2026-10-07"), on("2026-10-08"), on("2026-11-05"), on("2026-11-06")]).toEqual([0, 1, 1, 0]);
  });
  it("is the company's first prospectus, whatever the order they come in", () => {
    expect(newListings([form({ day: "2026-10-20" }), form({}), cert])).toEqual([form({})]);
  });
});

describe("the cover", () => {
  it("gives the price, size, ticker, exchange and date", () => {
    expect(parseListing(form({}), filing(COMPANY))).toEqual({
      cik: 7, name: "Acme Bio, Inc.", symbol: "CTY", exchange: "Nasdaq", price: 18, size: 199_999_998, date: "2026-10-15", shell: false,
      url: "https://www.sec.gov/Archives/edgar/data/7/0001-26-000001-index.htm",
    });
    expect(filingUrl(form({}).path)).toBe("https://www.sec.gov/Archives/edgar/data/7/0001-26-000001.txt");
  });
  it("marks a blank-cheque company and takes its size from the title", () => {
    const shell = parseListing(form({}), filing("PROSPECTUS $100,000,000 Acme Acquisition 10,000,000 Units. Each unit has an offering price of $10.00.", "BLANK CHECKS [6770]"));
    expect(shell).toMatchObject({ shell: true, price: 10, size: 100_000_000, symbol: null, exchange: null });
  });
  it("leaves out what is not stated, and dates it by the filing", () => {
    expect(parseListing(form({}), filing("This prospectus relates to the resale of shares."))).toMatchObject({ price: null, size: null, symbol: null, exchange: null, date: "2026-10-16", shell: false });
  });
  it("passes over a date that belongs to another paper", () => {
    expect(parseListing(form({}), filing("Prospectus dated March 3, 2024. Prospectus dated October 40x"))).toMatchObject({ date: "2026-10-16" });
  });
  it("reads the exchange named beside the ticker, not another on the page", () => {
    expect(parseListing(form({}), filing("Not on Nasdaq. Listed on the NYSE American LLC under the symbol “MDRN”."))).toMatchObject({ symbol: "MDRN", exchange: "NYSE American" });
  });
  it.each([
    ["at the initial public offering price, less the underwriting discount of $1.12 per share. Initial public offering price $ 16.00 $ 160,000,000", 16, 160_000_000],
    ["to buy at the public offering price less a discount of $1.12. The public offering price is $4.00", 4, null],
    ["differs from the offering price. On December 1 it was $0.85. The public offering price is $4.00", 4, null],
    ["Initial public offering price (1) $ 16.00 $ 150,000,000", 16, 150_000_000],
    ["Public offering price per share $18.00 $175,000,014.00", 18, 175_000_014],
    ["at an offering price of the Shares in this Offering of $4.25", 4.25, null],
    ["The initial public offering price of our ADSs will be US$5.60", 5.6, null],
  ])("reads the price in %s", (cover, price, size) => {
    expect(parseListing(form({}), filing(cover))).toMatchObject({ price, size });
  });
  it("takes the exchange nearest the ticker", () => {
    expect(parseListing(form({}), filing("Not on the New York Stock Exchange. Approved on the Nasdaq Capital Market under the symbol “ABC”"))).toMatchObject({ exchange: "Nasdaq" });
  });
  it("does not take an agreement's date for the paper's", () => {
    expect(parseListing(form({}), filing(`${"About the units. ".repeat(50)}under a warrant agreement dated October 12, 2026`))).toMatchObject({ date: "2026-10-16" });
    expect(parseListing(form({}), filing("OFFERING CIRCULAR UNDER THE SECURITIES ACT DATED OCTOBER 14, 2026"))).toMatchObject({ date: "2026-10-14" });
  });
  it("is quick on a broken page", () => {
    const start = performance.now();
    parseListing(form({}), filing("<".repeat(200_000)));
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
