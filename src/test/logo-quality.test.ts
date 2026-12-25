import { describe, expect, it } from "vitest";
import {
  assessLogo, headerLogoCandidates, isGenericIcon, isParkedDomain, isRefusedSource, jsonLdLogos, manifestHref, manifestIcons, nameTokens, screenerWebsite,
} from "../../scripts/lib/logo-quality.mjs";

const BASE = "https://www.acme.com/";

describe("finding the website", () => {
  it("reads the company's own link from a screener.in company page", () => {
    const html = `<div class="flex"><a href="http://www.tcs.com" target="_blank" rel="noopener noreferrer"><i class="icon-link"></i><span>tcs.com</span></a>
      <a href="https://www.bseindia.com/x" target="_blank"><i class="icon-link"></i>BSE</a></div>`;
    expect(screenerWebsite(html)).toBe("http://www.tcs.com/");
  });

  it("ignores exchange and screener links, and pages without a link", () => {
    expect(screenerWebsite(`<a href="https://www.nseindia.com/get-quotes/equity?symbol=X"><i class="icon-link"></i></a>`)).toBeNull();
    expect(screenerWebsite("<p>nothing</p>")).toBeNull();
  });

  it("spots a parked or for-sale domain", () => {
    expect(isParkedDomain(`<title>acme.com</title><p>This domain is for sale</p>`)).toBe(true);
    expect(isParkedDomain(`<img src="https://img.namecheap.com/parking.png"><p>Parked free, courtesy of namecheap.com</p>`)).toBe(true);
    expect(isParkedDomain(`<title>Acme Ltd</title><p>We make pumps.</p>`)).toBe(false);
    // A lapsed domain taken over by a betting site is no company's page either.
    expect(isParkedDomain(`<title>SUPERTOGEL - Situs Togel Online Terpercaya</title>`)).toBe(true);
    expect(isParkedDomain(`<p>Daftar slot gacor hari ini</p>`)).toBe(true);
    expect(isParkedDomain(`<header><img alt="Namecheap" src="/nc.svg"></header><h1>lakpre.com</h1>`)).toBe(true);
  });
});

describe("logo candidates", () => {
  it("reads the organisation logo from JSON-LD, as a string or an ImageObject, inside a graph", () => {
    const html = `<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebSite"},{"@type":"Organization","logo":{"@type":"ImageObject","url":"/img/acme-logo.svg"}}]}</script>
      <script type="application/ld+json">{"@type":"Corporation","logo":"https://cdn.acme.com/logo.png"}</script>`;
    expect(jsonLdLogos(html, BASE)).toEqual(["https://www.acme.com/img/acme-logo.svg", "https://cdn.acme.com/logo.png"]);
  });

  it("skips broken JSON-LD without failing", () => {
    expect(jsonLdLogos(`<script type="application/ld+json">{not json</script>`, BASE)).toEqual([]);
  });

  it("takes a header logo, or one named after the company, but not partner badges further down", () => {
    const tokens = nameTokens("Acme Industries Ltd", BASE);
    const html = `<header><a href="/"><img class="site-logo" src="/assets/brand.svg" alt="Home"></a></header>
      <section><img class="partner-logo" src="/partners/gartner-logo.png" alt="Gartner Peer Insights"></section>
      <footer><img src="/f/acme-logo-white.png" alt="Acme"></footer>`;
    expect(headerLogoCandidates(html, BASE, tokens)).toEqual(["https://www.acme.com/assets/brand.svg", "https://www.acme.com/f/acme-logo-white.png"]);
  });

  it("skips government emblems, campaign marks and anniversary badges that PSU and bank headers carry", () => {
    const html = `<header><img src="/img/rbi-logo.png" alt="Reserve Bank of India logo"><img src="/img/beti-bachao-logo.png" alt="logo">
      <img src="/img/20-years-logo.png" alt="20 Years logo"><img src="/img/azadi-ka-amrit-mahotsav-logo.png"><img src="/img/store-locator-logo.svg">
      <img src="/img/centralbank-logo.svg" alt="Central Bank of India logo"></header>`;
    expect(headerLogoCandidates(html, BASE, ["centralbank"])).toEqual(["https://www.acme.com/img/centralbank-logo.svg"]);
  });

  it("skips a partner's or supplier's mark, but keeps a company named after that brand", () => {
    const html = `<header><img src="/img/microsoft-partner-logo.png" alt="Microsoft logo"><img src="/img/canarys-logo.svg" alt="Canarys logo"></header>`;
    expect(headerLogoCandidates(html, BASE, nameTokens("Canarys Automations Limited", "https://www.ecanarys.com/"))).toEqual(["https://www.acme.com/img/canarys-logo.svg"]);
    const oracle = `<header><img src="/img/oracle-logo.svg" alt="Oracle logo"></header>`;
    expect(headerLogoCandidates(oracle, BASE, nameTokens("Oracle Financial Services Software Limited", "https://www.oracle.com/financial-services/"))).toEqual(["https://www.acme.com/img/oracle-logo.svg"]);
  });

  it("skips an exchange's logo on a listed company's site, but NSE keeps its own", () => {
    const html = `<header><img src="/img/nse-logo.png" alt="NSE logo"><img src="/img/digikore-logo.png" alt="Digikore logo"></header>`;
    expect(headerLogoCandidates(html, BASE, nameTokens("Digikore Studios Limited", "https://www.digikore.com/"))).toEqual(["https://www.acme.com/img/digikore-logo.png"]);
    const nse = `<header><img src="/img/nse-logo.svg" alt="NSE logo"></header>`;
    expect(headerLogoCandidates(nse, BASE, nameTokens("National Stock Exchange of India", "https://www.nseindia.com/"))).toEqual(["https://www.acme.com/img/nse-logo.svg"]);
  });

  it("does not refuse a company whose own name contains a refused word", () => {
    const html = `<header><img src="/img/eco-recycling-logo.png" alt="Eco Recycling logo"></header>`;
    expect(headerLogoCandidates(html, BASE, nameTokens("Eco Recycling Limited", "https://www.ecoreco.com/"))).toEqual(["https://www.acme.com/img/eco-recycling-logo.png"]);
  });

  it("skips award badges such as Forbes lists", () => {
    const html = `<header><img src="/img/forbes-worlds-best-employers-logo.png" alt="Forbes World's Best Employers logo"><img src="/img/hcl-logo.svg" alt="HCLTech logo"></header>`;
    expect(headerLogoCandidates(html, BASE, ["hcltech"])).toEqual(["https://www.acme.com/img/hcl-logo.svg"]);
  });

  it("never takes search icons, arrows or banners from the header, even when their path names the company", () => {
    const tokens = nameTokens("Infosys Limited", "https://www.infosys.com/");
    const html = `<header>
      <img src="/content/dam/infosys-web/en/global-resource/search.svg" alt="Search">
      <img src="/content/dam/axis/banner/personal-loan-banner.jpg" alt="Infosys offers" class="hero">
      <img src="/assets/infosys/icons/arrow-left.svg" class="slick-prev">
      <img src="/content/dam/infosys-web/en/global-resource/infosys-logo.svg" alt="Infosys logo"></header>`;
    expect(headerLogoCandidates(html, "https://www.infosys.com/", tokens)).toEqual(["https://www.infosys.com/content/dam/infosys-web/en/global-resource/infosys-logo.svg"]);
  });

  it("finds the manifest and its large icons, biggest first", () => {
    expect(manifestHref(`<link rel="manifest" href="/site.webmanifest">`, BASE)).toBe("https://www.acme.com/site.webmanifest");
    const json = { icons: [{ src: "/i/48.png", sizes: "48x48" }, { src: "/i/512.png", sizes: "512x512" }, { src: "/i/192.png", sizes: "192x192" }] };
    expect(manifestIcons(json, "https://www.acme.com/site.webmanifest")).toEqual(["https://www.acme.com/i/512.png", "https://www.acme.com/i/192.png"]);
  });

  it("builds name tokens from the company name and its domain", () => {
    expect(nameTokens("The Acme Industries (India) Limited", "https://www.acmeind.co.in/")).toEqual(expect.arrayContaining(["acme", "industries", "acmeind"]));
  });
});

describe("assessLogo", () => {
  const good = { vector: false, width: 256, height: 256, contentW: 120, contentH: 110, darkShare: 0.3, lightShare: 0.0, top8: 0.85 };

  it("accepts a clean square logo with a high score", () => {
    const r = assessLogo(good);
    expect(r.ok).toBe(true);
    expect(r.needsDark).toBe(false);
    expect(r.score).toBeGreaterThan(70);
  });

  it("rejects small rasters instead of enlarging them, but accepts small vectors", () => {
    expect(assessLogo({ ...good, width: 64, height: 64 })).toMatchObject({ ok: false, reason: "too small" });
    expect(assessLogo({ ...good, vector: true, width: 64, height: 64 }).ok).toBe(true);
  });

  it("rejects photos and blank images", () => {
    expect(assessLogo({ ...good, top8: 0.22 })).toMatchObject({ ok: false, reason: "photo" });
    expect(assessLogo({ ...good, darkShare: 0.005, lightShare: 0.004 })).toMatchObject({ ok: false, reason: "blank" });
  });

  it("keeps a white logo on a transparent background, to be drawn on a dark tile", () => {
    const r = assessLogo({ ...good, darkShare: 0.0, lightShare: 0.25 });
    expect(r).toMatchObject({ ok: true, needsDark: true });
  });

  it("puts a pale grey mark on the dark tile too: it is barely visible on white", () => {
    expect(assessLogo({ ...good, darkShare: 0.2, lightShare: 0.01, meanLum: 222 })).toMatchObject({ ok: true, needsDark: true });
    expect(assessLogo({ ...good, meanLum: 120 }).needsDark).toBe(false);
  });

  it("sends a busy middle-ground image to review rather than publishing it", () => {
    expect(assessLogo({ ...good, top8: 0.38 })).toMatchObject({ ok: true, review: true });
  });

  it("scores a long thin wordmark lower than a square mark", () => {
    const wide = assessLogo({ ...good, width: 600, height: 140, contentW: 500, contentH: 110 });
    expect(wide.ok).toBe(true);
    expect(wide.score).toBeLessThan(assessLogo(good).score);
  });

  it("sends a cut-off image (touching one to three edges) to review, but not a tight crop or a padded mark", () => {
    expect(assessLogo({ ...good, edges: 2 })).toMatchObject({ ok: true, review: true });
    expect(assessLogo({ ...good, edges: 4 }).review).toBe(false);
    expect(assessLogo({ ...good, edges: 0 }).review).toBe(false);
  });

  it("will not enlarge a small mark inside a bigger image", () => {
    expect(assessLogo({ ...good, width: 200, height: 200, contentW: 40, contentH: 38 })).toMatchObject({ ok: false, reason: "mark too small" });
  });

  it("recognises framework and placeholder icons by fingerprint, and nothing else", () => {
    expect(isGenericIcon("f0e88ed496b2f870")).toBe(true); // Angular's default favicon
    expect(isGenericIcon("f0e88ed496b2f871")).toBe(true); // one bit off still matches
    expect(isGenericIcon("0101010101010101")).toBe(true); // an empty square frame
    expect(isGenericIcon("e08c969696968ee0")).toBe(true); // Bootstrap's "B" icon
    expect(isGenericIcon("e8f0d4be9a8acce8", [226, 33, 45])).toBe(true); // a web host's rooster
    expect(isGenericIcon("123456789abcdef0")).toBe(false);
    // With a colour, the colour must match too: a white "A" on navy is not Angular's red shield.
    expect(isGenericIcon("f0e88ed496b2f872", [71, 65, 101])).toBe(false);
    expect(isGenericIcon("f0e88ed496b2f870", [205, 20, 60])).toBe(true);
    expect(isGenericIcon("e08c969696968ee0", [58, 31, 68])).toBe(true); // Bootstrap purple, darker gradient
  });

  it("rejects a mark too thin to read once fitted into the tile", () => {
    expect(assessLogo({ ...good, width: 1200, height: 100, contentW: 1190, contentH: 60 })).toMatchObject({ ok: false, reason: "too thin" });
  });
});

describe("sources refused on review", () => {
  it("never takes again an image a person refused for that company", () => {
    const entry = { rejected: ["https://www.acme.com/img/award-2024.png"] };
    expect(isRefusedSource("https://www.acme.com/img/award-2024.png", entry)).toBe(true);
    // The same file behind a cache-busting query is the same image.
    expect(isRefusedSource("https://www.acme.com/img/award-2024.png?v=3", entry)).toBe(true);
    expect(isRefusedSource("https://www.acme.com/img/logo.svg", entry)).toBe(false);
    expect(isRefusedSource("https://www.acme.com/img/logo.svg", undefined)).toBe(false);
  });
});
