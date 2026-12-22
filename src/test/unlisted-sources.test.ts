import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  COMPANY_ALIASES,
  canonicalKey,
  companyKey,
  extractEmbeddedArray,
  matchKey,
  parseSourceA,
  parseSourceB,
} from "../../supabase/functions/_shared/unlisted-sources";
import { requirePrivateSources } from "../../supabase/functions/_shared/private-sources";

const sources = requirePrivateSources();
const listHtml = readFileSync(
  "src/test/fixtures/unlisted/price-list-b.html",
  "utf-8",
);

/**
 * These exist because of a scheduled run that failed with
 * `{"upserted":23,"failures":["<source>: parsed 0 quotes (markup likely changed)"]}`.
 * The failure was reported correctly - the parser really had stopped working -
 * but nothing in the repository could have caught it before the cron did,
 * because the parsing was welded to a `fetch`. A fixture of the real page's
 * payload is the only thing that turns a dealer's redesign into a test failure.
 */
describe("parseSourceB", () => {
  const quotes = parseSourceB(listHtml, sources.b);

  it("parses the price list the old text regex went blind to", () => {
    // The regression was zero. Any number here beats the old behaviour, but the
    // bar is the real page's content, not merely "not empty".
    expect(quotes.length).toBeGreaterThan(60);
  });

  it("reads a known company's published price", () => {
    const avt = quotes.find((q) => q.match_key === "a-v-thomas-co");
    expect(avt).toBeDefined();
    // Rendered on the page as "₹27,300.00".
    expect(avt!.price).toBe(27300);
    expect(avt!.company_name).toBe("A V Thomas & Co. Limited Unlisted Shares");
  });

  it("merges the ticker array so coverage is not halved", () => {
    // NSE India is in `stocks` but not on the first page of `data`. Reading
    // only the richer array would silently drop 40-odd companies.
    const nse = quotes.find((q) => q.match_key === "nse-india");
    expect(nse).toBeDefined();
    expect(nse!.price).toBeGreaterThan(0);
  });

  it("unescapes ampersands rather than leaking the JSON escape", () => {
    const avt = quotes.find((q) => q.match_key === "a-v-thomas-co")!;
    expect(avt.company_name).toContain("&");
    expect(avt.company_name).not.toContain("\\u0026");
  });

  it("drops companies published at zero", () => {
    // Cultfit is listed with price 0 - published, but not yet rated. Zero is
    // not a price and must never reach the comparison table.
    expect(quotes.some((q) => q.match_key.startsWith("cultfit"))).toBe(false);
    expect(quotes.every((q) => q.price > 0)).toBe(true);
  });

  it("emits one row per company", () => {
    const keys = quotes.map((q) => q.match_key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("links each quote to the company's own page", () => {
    const avt = quotes.find((q) => q.match_key === "a-v-thomas-co")!;
    expect(avt.quote_url).toBe(
      "https://dealer-b.example/companies/a-v-thomas-and-company-ltd-unlisted-shares",
    );
  });

  // Each of these drives something a reader sees. A guessed lot size or a
  // borrowed timestamp is worse than an absent one - see the field comments.
  it("leaves fields the list does not publish null rather than guessing", () => {
    for (const q of quotes) {
      expect(q.lot_size).toBeNull();
      expect(q.as_of).toBeNull();
      expect(q.sector).toBeNull();
    }
  });

  it("stamps every row with the source it came from", () => {
    expect(quotes.every((q) => q.source === "DealerB")).toBe(true);
    expect(
      quotes.every((q) => q.source_url.startsWith("https://dealer-b.example/")),
    ).toBe(true);
  });

  // The sync turns an empty result into a loud structural failure. That
  // contract only holds if the parser really does return empty when the page
  // is not the page it expects, rather than throwing.
  it("returns empty, without throwing, when the payload is gone", () => {
    expect(parseSourceB("<html><body>nothing here</body></html>", sources.b)).toEqual([]);
  });
});

describe("parseSourceA", () => {
  // Built to the same flight-payload shape the live page uses, including the
  // escaping, so the shared extractor is exercised the way production hits it.
  const html = `<script>self.__next_f.push([1,"7:{\\"shares\\":[
    {\\"slug\\":\\"acme-ltd\\",\\"name\\":\\"Acme \\u0026 Sons Limited\\",\\"price\\":1234.5,\\"sector\\":\\"Manufacturing\\",\\"lot_size\\":100,\\"as_of\\":\\"2026-08-10T00:00:00Z\\"},
    {\\"slug\\":\\"zero-co\\",\\"name\\":\\"Zero Co\\",\\"price\\":0,\\"sector\\":\\"Finance\\",\\"lot_size\\":50,\\"as_of\\":\\"2026-08-10\\"},
    {\\"slug\\":\\"nodate-co\\",\\"name\\":\\"No Date Co\\",\\"price\\":10,\\"sector\\":null,\\"lot_size\\":0,\\"as_of\\":\\"whenever\\"}
  ]}"])</script>`;

  it("reads the published fields", () => {
    const [acme] = parseSourceA(html, sources.a);
    expect(acme.company_name).toBe("Acme & Sons Limited");
    expect(acme.price).toBe(1234.5);
    expect(acme.sector).toBe("Manufacturing");
    expect(acme.lot_size).toBe(100);
    expect(acme.as_of).toBe("2026-08-10");
    expect(acme.quote_url).toBe("https://dealer-a.example/shares/acme-ltd");
  });

  it("drops a company published at zero", () => {
    expect(parseSourceA(html, sources.a).some((q) => q.company_name === "Zero Co")).toBe(false);
  });

  it("refuses a malformed date rather than showing it as the quote's age", () => {
    const q = parseSourceA(html, sources.a).find((x) => x.company_name === "No Date Co")!;
    expect(q.as_of).toBeNull();
    // A zero lot size is a placeholder too, not a dealable minimum.
    expect(q.lot_size).toBeNull();
  });
});

describe("extractEmbeddedArray", () => {
  it("returns empty for a key that is not present", () => {
    expect(extractEmbeddedArray(listHtml, "nosuchkey")).toEqual([]);
  });

  // The bracket walk exists for this: a '[' inside a company name must not be
  // read as array structure and terminate the payload early.
  it("does not let a bracket inside a string terminate the array", () => {
    const html = `x\\"items\\":[{\\"name\\":\\"Weird ] Name [\\",\\"price\\":5},{\\"name\\":\\"Second\\",\\"price\\":6}]y`;
    const rows = extractEmbeddedArray(html, "items");
    expect(rows).toHaveLength(2);
    expect(rows[1].name).toBe("Second");
  });

  it("returns empty rather than throwing on an unterminated array", () => {
    expect(extractEmbeddedArray(`z\\"items\\":[{\\"a\\":1}`, "items")).toEqual([]);
  });
});

describe("matchKey", () => {
  it("collapses the ways dealers spell the same company", () => {
    expect(matchKey("NSE India Limited Unlisted Shares")).toBe("nse-india");
    expect(matchKey("NSE India Unlisted Shares")).toBe("nse-india");
    expect(matchKey("NSE India Ltd")).toBe("nse-india");
  });

  it("drops the 'Share Price' source B appends to some names", () => {
    expect(matchKey("Airtel Payments Bank Unlisted Share Price")).toBe("airtel-payments-bank");
  });

  it("survives the ampersand escape both sources use", () => {
    expect(matchKey("A V Thomas &amp; Co. Limited Unlisted Shares")).toBe(
      matchKey("A V Thomas & Co. Limited Unlisted Shares"),
    );
  });
});

describe("build-time unlisted slugs", () => {
  it("match the sync's company key for every spelling", async () => {
    const { unlistedSlug } = await import("../../scripts/lib/unlisted-routes.mjs");
    for (const name of [
      "NSE India Limited Unlisted Shares", "Airtel Payments Bank Unlisted Share Price", "Ani technologies (OLA) Unlisted Share",
      "A V Thomas &amp; Co. Limited Unlisted Shares", "Metropolitan Stock Exchange of India Ltd", "CHENNAI SUPER KINGS CRICKET LIMITED",
      "Chennai Super Kings (CSK) Unlisted Shares", "Religare Health Insurance Unlisted Shares", "GFCL EV Unlisted Shares",
    ]) expect(unlistedSlug(name)).toBe(companyKey(name));
  });

  it("keep the same alias list as the site", async () => {
    const { COMPANY_ALIASES: copy } = await import("../../scripts/lib/unlisted-routes.mjs");
    expect(copy).toEqual(COMPANY_ALIASES);
  });
});

describe("companyKey", () => {
  it("gives both feeds' spellings of one company the same page", () => {
    expect(companyKey("Chennai Super Kings (CSK) Unlisted Shares")).toBe(companyKey("CHENNAI SUPER KINGS CRICKET LIMITED"));
    expect(companyKey("Care Health Insurance Ltd  Religare Unlisted Shares")).toBe(companyKey("Religare Health Insurance Unlisted Shares"));
    expect(companyKey("Metropolitan Stock Exchange (MSEI) Unlisted Shares")).toBe(companyKey("Metropolitan Stock Exchange of India Ltd"));
    expect(companyKey("Orbis Financials Corporation Unlisted Shares")).toBe(companyKey("Orbis Financial Corporation Ltd Unlisted Shares"));
  });

  it("leaves different companies apart, and every alias points at a key no alias renames again", () => {
    expect(companyKey("Cochin International Airport Limited")).not.toBe(companyKey("Kannur International Airport Limited"));
    for (const target of Object.values(COMPANY_ALIASES)) expect(canonicalKey(target)).toBe(target);
  });
});
