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
  wikidataSearchNames,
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
