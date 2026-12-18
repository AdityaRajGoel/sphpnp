import { describe, expect, it } from "vitest";
import tataSearch from "./fixtures/unlisted-web/search-tata-capital.json";
import biraSearch from "./fixtures/unlisted-web/search-bira-91.json";
import nseSearch from "./fixtures/unlisted-web/search-national-stock-exchange-of-india.json";
import tataEntity from "./fixtures/unlisted-web/entity-Q48989425.json";
import nseEntity from "./fixtures/unlisted-web/entity-Q638740.json";
import biraEntity from "./fixtures/unlisted-web/entity-Q55605497.json";
import labelsJson from "./fixtures/unlisted-web/labels.json";
import tataHome from "./fixtures/unlisted-web/homepage-tata-capital.html?raw";
import {
  buildWebProfile, homepageInfo, isPublicHttpsUrl, pickWikidataEntity, usableDescription, wikidataFacts, wikidataLabelIds, wikidataLabels,
  wikidataSearchNames, wikipediaSummary, wikipediaTitle,
} from "../../supabase/functions/_shared/unlisted-web";
import { mergeProfiles } from "../../supabase/functions/_shared/unlisted-profile";

const entity = (claims: Record<string, unknown>, description = "") => ({ entities: { Q1: { id: "Q1", descriptions: description ? { en: { value: description } } : {}, claims } } });
const item = (id: string) => ({ mainsnak: { datavalue: { value: { id } } }, rank: "normal" });

describe("pickWikidataEntity", () => {
  it("takes the hit whose label is the company, ignoring filler words", () => {
    expect(pickWikidataEntity(tataSearch, "Tata Capital Limited")?.id).toBe("Q48989425");
    expect(pickWikidataEntity(biraSearch, "Bira91")?.id).toBe("Q55605497");
    expect(pickWikidataEntity(nseSearch, "National Stock Exchange of India Ltd")?.id).toBe("Q638740");
  });
  it("takes a hit through an alias", () => {
    const hits = { search: [{ id: "Q9", label: "Something Else", aliases: ["Acme Foods"], description: "Indian food company" }] };
    expect(pickWikidataEntity(hits, "Acme Foods Pvt Ltd")?.id).toBe("Q9");
  });
  it("never guesses: a near name or no hit gives null", () => {
    expect(pickWikidataEntity(tataSearch, "Tata Capital Housing Finance")).toBeNull();
    expect(pickWikidataEntity({ search: [] }, "Anything Ltd")).toBeNull();
    expect(pickWikidataEntity(null, "Anything Ltd")).toBeNull();
  });
  it("skips a person or place with the same name", () => {
    const hits = { search: [{ id: "Q1", label: "Mahindra", description: "Indian cricketer, born 1980" }, { id: "Q2", label: "Mahindra", description: "village in Rajasthan" }] };
    expect(pickWikidataEntity(hits, "Mahindra")).toBeNull();
  });
});

describe("wikidataFacts", () => {
  it("reads a company: class, industry label and description", () => {
    const labels = wikidataLabels(labelsJson);
    expect(wikidataLabelIds(tataEntity)).toEqual(["Q837171"]);
    const r = wikidataFacts(tataEntity, labels);
    expect(r?.facts.industry).toBe("financial services");
    expect(r?.description).toBe("Indian financial services company");
  });
  it("reads an exchange through its website and headquarters", () => {
    const r = wikidataFacts(nseEntity, wikidataLabels(labelsJson), 2026);
    expect(r?.facts.website).toBe("https://www.nseindia.com/");
    expect(r?.facts.founded_year).toBe(1992);
    expect(r?.facts.headquarters).toBe("Mumbai");
  });
  it("rejects an entity that is neither a company class nor carries company properties", () => {
    expect(wikidataFacts(biraEntity)).toBeNull();
  });
  it("rejects a person, even one with a website", () => {
    expect(wikidataFacts(entity({ P31: [item("Q5")], P856: [{ mainsnak: { datavalue: { value: "https://example.com" } }, rank: "normal" }] }))).toBeNull();
  });
  it("rejects a place that has an official website", () => {
    expect(wikidataFacts(entity({ P31: [item("Q515")], P856: [{ mainsnak: { datavalue: { value: "https://city.example.org" } }, rank: "normal" }] }))).toBeNull();
  });
  it("reads founders, employees (latest), parent, ISIN and https-only websites", () => {
    const amount = (n: number, at?: string) => ({
      mainsnak: { datavalue: { value: { amount: `+${n}` } } }, rank: "normal",
      qualifiers: at ? { P585: [{ datavalue: { value: { time: at } } }] } : undefined,
    });
    const r = wikidataFacts(
      entity({
        P31: [item("Q4830453")], P112: [item("Q10"), item("Q11")], P749: [item("Q20")],
        P1128: [amount(900, "+2019-00-00T00:00:00Z"), amount(1500, "+2023-00-00T00:00:00Z"), amount(10)],
        P946: [{ mainsnak: { datavalue: { value: "INE123A01012" } }, rank: "normal" }],
        P856: [{ mainsnak: { datavalue: { value: "http://plain.example.com" } }, rank: "normal" }],
      }, "company"),
      { Q10: "Asha Rao", Q11: "Dev Rao", Q20: "Rao Group" },
    );
    expect(r?.facts).toMatchObject({ founders: "Asha Rao, Dev Rao", parent: "Rao Group", employees: 1500, isin: "INE123A01012", website: null });
  });
});

describe("homepageInfo", () => {
  it("reads the Organization block and meta description", () => {
    const h = homepageInfo(tataHome, "https://www.tatacapital.com");
    expect(h.description).toMatch(/^Tata Capital is a trusted NBFC/);
    expect(h.headquarters).toBe("Lower Parel, Mumbai, Maharashtra, India");
    expect(h.same_as.length).toBeGreaterThan(3);
  });
  it("rejects a cookie-banner meta description", () => {
    const html = '<head><meta name="description" content="We use cookies to improve your experience on our website. By continuing to browse you agree to our use of cookies and our privacy policy."></head>';
    expect(homepageInfo(html, "https://x.example.com").description).toBeNull();
  });
  it("rejects a description naming a dealer", () => {
    const html = '<head><meta name="description" content="Buy Acme Industries pre-IPO shares at the best price through Stockify, the most trusted unlisted shares platform in India."></head>';
    expect(homepageInfo(html, "https://x.example.com").description).toBeNull();
  });
  it("decodes entities and collapses whitespace in a good description", () => {
    const html = '<head><meta property="og:description" content="Acme   builds  pumps &amp; valves for water utilities across India, and serves  industrial customers since 1980."></head>';
    expect(homepageInfo(html, "https://x.example.com").description).toBe("Acme builds pumps & valves for water utilities across India, and serves industrial customers since 1980.");
  });
  it("rejects too short, too long, shouting and coming-soon text", () => {
    expect(usableDescription("A short line.")).toBe(false);
    expect(usableDescription("word ".repeat(150))).toBe(false);
    expect(usableDescription("WELCOME TO THE OFFICIAL WEBSITE OF ACME INDUSTRIES LIMITED AND ITS GROUP COMPANIES")).toBe(false);
    expect(usableDescription("Our new website is coming soon. Please check back later for updates on our products and services.")).toBe(false);
  });
  it("reads JSON-LD inside @graph with numeric facts", () => {
    const ld = { "@graph": [{ "@type": "Organization", foundingDate: "1998-04-01", numberOfEmployees: { value: 2500 }, founder: [{ name: "Asha Rao" }] }] };
    const h = homepageInfo(`<script type="application/ld+json">${JSON.stringify(ld)}</script>`, "https://x.example.com");
    expect(h).toMatchObject({ founded_year: 1998, employees: 2500, founders: ["Asha Rao"] });
  });
});

describe("buildWebProfile", () => {
  const wiki = wikidataFacts(tataEntity, wikidataLabels(labelsJson));
  it("ranks below both directories, which win a conflict", () => {
    const web = buildWebProfile(wiki, homepageInfo(tataHome, "https://www.tatacapital.com"), "https://www.tatacapital.com/");
    expect(web?.rank).toBe(3);
    expect(web?.web_description).toMatch(/NBFC/);
    const directory = { ...web!, rank: 2, web_description: null, facts: { ...web!.facts, industry: "NBFC" } };
    expect(mergeProfiles([web!, directory]).facts.industry).toBe("NBFC");
    expect(mergeProfiles([web!, directory]).facts.website).toBe("https://www.tatacapital.com/");
  });
  it("is null when nothing was found", () => {
    expect(buildWebProfile(null, null, null)).toBeNull();
  });
});

describe("isPublicHttpsUrl", () => {
  it("accepts a named https host only", () => {
    expect(isPublicHttpsUrl("https://www.tatacapital.com/")).toBe(true);
    for (const bad of ["http://example.com", "https://localhost/", "https://127.0.0.1/", "https://intranet/", "https://a.internal/", "https://u:p@example.com/", "https://example.com:8443/"]) {
      expect(isPublicHttpsUrl(bad)).toBe(false);
    }
  });
});

describe("wikidataSearchNames", () => {
  it("searches the bare name first, then the name as written", () => {
    expect(wikidataSearchNames("ANI Technologies Pvt Ltd")).toEqual(["ANI Technologies", "ANI Technologies Pvt Ltd"]);
    expect(wikidataSearchNames("Airtel Payments Bank Limited")).toEqual(["Airtel Payments Bank", "Airtel Payments Bank Limited"]);
    expect(wikidataSearchNames("Bira91 (B9 Beverages Pvt Ltd)")).toEqual(["Bira91", "Bira91 (B9 Beverages Pvt Ltd)"]);
    expect(wikidataSearchNames("Flipkart India Private Limited")).toEqual(["Flipkart India", "Flipkart India Private Limited"]);
    expect(wikidataSearchNames("NSE India")).toEqual(["NSE India"]);
  });

  it("drops the page-title words the dealer names carry", () => {
    expect(wikidataSearchNames("Airtel Payments Bank Unlisted Share Price")[0]).toBe("Airtel Payments Bank");
    expect(wikidataSearchNames("Ani technologies (OLA) Unlisted Share")[0]).toBe("Ani technologies");
    expect(wikidataSearchNames("Amrut Dredging And Shipping Limited")[0]).toBe("Amrut Dredging And Shipping");
    expect(wikidataSearchNames("HDB Financial Services Pre-IPO Shares")[0]).toBe("HDB Financial Services");
  });
});


describe("Wikipedia summary", () => {
  const sitelinks = { entities: { Q19059388: { id: "Q19059388", sitelinks: { enwiki: { site: "enwiki", title: "Ola Consumer" } } } } };
  const summary = {
    type: "standard", title: "Ola Consumer",
    extract: "Ola Consumer, formerly Ola Cabs, is an Indian transportation company that provides ride-hailing services. It is headquartered in Bangalore and operates in 250+ Indian cities.",
    content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Ola_Consumer" } },
  };

  it("reads the English article title from the entity's sitelinks", () => {
    expect(wikipediaTitle(sitelinks)).toBe("Ola Consumer");
    expect(wikipediaTitle({ entities: { Q1: { id: "Q1", sitelinks: {} } } })).toBeNull();
  });

  it("keeps a standard article's extract and its page address", () => {
    expect(wikipediaSummary(summary)).toEqual({ text: summary.extract, url: "https://en.wikipedia.org/wiki/Ola_Consumer" });
  });

  it("skips disambiguation pages, empty extracts and addresses off Wikipedia", () => {
    expect(wikipediaSummary({ ...summary, type: "disambiguation" })).toBeNull();
    expect(wikipediaSummary({ ...summary, extract: "" })).toBeNull();
    expect(wikipediaSummary({ ...summary, content_urls: { desktop: { page: "https://evil.example/x" } } })).toBeNull();
  });

  it("cuts a long extract at a sentence end", () => {
    const long = { ...summary, extract: `${"A sentence that goes on. ".repeat(60)}` };
    const text = wikipediaSummary(long)!.text;
    expect(text.length).toBeLessThanOrEqual(900);
    expect(text.endsWith(".")).toBe(true);
  });

  it("puts the extract in the web profile with its attribution, and the merge keeps it", () => {
    const profile = buildWebProfile(null, null, null, wikipediaSummary(summary))!;
    expect(profile.summary).toEqual([summary.extract]);
    expect(profile.about_source).toEqual({ name: "Wikipedia", url: "https://en.wikipedia.org/wiki/Ola_Consumer", licence: "CC BY-SA 4.0" });
    expect(mergeProfiles([profile]).about_source?.name).toBe("Wikipedia");
  });
});

describe("legal facts from Wikidata", () => {
  const claim = (prop: string, value: unknown) => ({ mainsnak: { property: prop, datavalue: { value } } });
  const entity = (claims: Record<string, unknown[]>) => ({ entities: { Q1: { id: "Q1", claims: { P31: [claim("P31", { id: "Q4830453" })], ...claims } } } });

  it("reads a well-formed CIN and ignores a malformed one", () => {
    expect(wikidataFacts(entity({ P10183: [claim("P10183", "U72900KA2010PTC086596")] }))?.facts.cin).toBe("U72900KA2010PTC086596");
    expect(wikidataFacts(entity({ P10183: [claim("P10183", "not-a-cin")] }))?.facts.cin).toBeNull();
  });

  it("names the chief executive and chairperson, and asks for their labels", () => {
    const e = entity({ P169: [claim("P169", { id: "Q10" })], P488: [claim("P488", { id: "Q11" })] });
    expect(wikidataLabelIds(e)).toEqual(expect.arrayContaining(["Q10", "Q11"]));
    const r = wikidataFacts(e, { Q10: "Bhavish Aggarwal", Q11: "A. Chair" })!;
    expect(r.people).toEqual({ management: [{ name: "Bhavish Aggarwal", role: "Chief executive" }], board: [{ name: "A. Chair", role: "Chairperson" }] });
    const profile = buildWebProfile(r, null, null)!;
    expect(profile.management).toEqual([{ name: "Bhavish Aggarwal", role: "Chief executive" }]);
    expect(profile.board).toEqual([{ name: "A. Chair", role: "Chairperson" }]);
  });
});

describe("Wikipedia and leader accuracy", () => {
  it("rejects a summary that came back for a different article (the title redirected)", () => {
    const hdfcBank = { type: "standard", title: "HDFC Bank", extract: "HDFC Bank Limited is an Indian banking and financial services company headquartered in Mumbai.", content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/HDFC_Bank" } } };
    expect(wikipediaSummary(hdfcBank, "HDFC securities")).toBeNull();
    expect(wikipediaSummary(hdfcBank, "HDFC_Bank")).not.toBeNull();
  });

  it("names only the current chief executive: former ones carry an end date", () => {
    const claim = (id: string, extra: Record<string, unknown> = {}) => ({ mainsnak: { property: "P169", datavalue: { value: { id } } }, rank: "normal", ...extra });
    const e = { entities: { Q1: { id: "Q1", claims: {
      P31: [{ mainsnak: { property: "P31", datavalue: { value: { id: "Q4830453" } } } }],
      P169: [claim("Q10", { qualifiers: { P582: [{ datavalue: { value: { time: "+2017-01-01T00:00:00Z" } } }] } }), claim("Q11")],
    } } } };
    expect(wikidataFacts(e, { Q10: "Former Boss", Q11: "Current Boss" })!.people.management).toEqual([{ name: "Current Boss", role: "Chief executive" }]);
  });
});
