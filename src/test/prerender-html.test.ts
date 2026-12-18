import { describe, it, expect } from "vitest";
import { addIllustrationPreload, cleanCapturedHtml, dedupeJsonLd, dropHeroPreload, dropRuntimePreloads, stripCaptureOrigin } from "../../scripts/lib/prerender-html.mjs";

describe("stripCaptureOrigin", () => {
  it("makes capture-server URLs root-relative and leaves real origins alone", () => {
    const html = '<link rel="modulepreload" href="http://localhost:43395/assets/card-CJ.js"><a href="https://www.sphpnp.com/about">';
    expect(stripCaptureOrigin(html, 43395)).toBe('<link rel="modulepreload" href="/assets/card-CJ.js"><a href="https://www.sphpnp.com/about">');
  });

  it("handles 127.0.0.1 and any port when none is given", () => {
    expect(stripCaptureOrigin('src="http://127.0.0.1:5173/x.js"')).toBe('src="/x.js"');
  });
});

describe("dropHeroPreload", () => {
  const preload = '<link rel="preload" as="image" type="image/webp" imagesrcset="/hero-bg-640.webp 640w, /hero-bg-1280.webp 1280w, /hero-bg.webp 2940w" imagesizes="100vw" fetchpriority="high">';

  it("removes the hero image preload from pages that have no hero", () => {
    expect(dropHeroPreload(`<head>${preload}<link rel="icon" href="/favicon.ico"></head>`, "/about")).toBe('<head><link rel="icon" href="/favicon.ico"></head>');
  });

  it("keeps it on the homepage, where the hero is the LCP image", () => {
    expect(dropHeroPreload(preload, "/")).toBe(preload);
  });
});

describe("cleanCapturedHtml", () => {
  it("applies both fixes", () => {
    const html = '<link rel="modulepreload" href="http://localhost:9/assets/a.js"><link rel="preload" imagesrcset="/hero-bg-640.webp 640w" as="image">';
    expect(cleanCapturedHtml(html, 9, "/ipo")).toBe('<link rel="modulepreload" href="/assets/a.js">');
  });
});

describe("dedupeJsonLd", () => {
  const ld = (o: object) => `<script type="application/ld+json" data-rh="true">${JSON.stringify(o)}</script>`;

  it("keeps only the last block of each type", () => {
    const stale = ld({ "@type": "BreadcrumbList", n: "TCS share price and financials" });
    const org = ld({ "@type": ["FinancialService", "LocalBusiness"] });
    const fresh = ld({ "@type": "BreadcrumbList", n: "Tata Consultancy Services (TCS)" });
    const faq = ld({ "@type": "FAQPage" });
    expect(dedupeJsonLd(`<head>${org}${stale}${fresh}${faq}</head>`)).toBe(`<head>${org}${fresh}${faq}</head>`);
  });

  it("leaves unparsable blocks alone", () => {
    const html = '<script type="application/ld+json">{broken</script>';
    expect(dedupeJsonLd(html)).toBe(html);
  });
});

describe("dropRuntimePreloads", () => {
  it("drops the chunks the capture recorded and keeps the build's entry preloads", () => {
    const entry = '<link rel="modulepreload" crossorigin="" href="/assets/react-vendor.js">';
    const lazy = '<link rel="modulepreload" as="script" crossorigin="" href="/assets/AdvancedChartDialog.js">';
    expect(dropRuntimePreloads(`${entry}${lazy}`)).toBe(entry);
  });
});

describe("addIllustrationPreload", () => {
  const picture = (priority: boolean, slug = "market-bridge") =>
    `<picture><source type="image/avif" srcset="/illustrations/${slug}-9f-640.avif 640w, /illustrations/${slug}-9f-1024.avif 1024w" sizes="(min-width: 1024px) 45vw, 92vw">` +
    `<source type="image/webp" srcset="/illustrations/${slug}-9f-640.webp 640w" sizes="92vw">` +
    `<img src="/illustrations/${slug}-9f-1024.webp" loading="${priority ? "eager" : "lazy"}"${priority ? ' fetchpriority="high"' : ""}></picture>`;
  const page = (body: string) => `<html><head><link rel="preload" as="font" href="/f.woff2"><link rel="stylesheet" href="/assets/index.css"></head><body>${body}</body></html>`;

  it("preloads the priority illustration's AVIF from the head, before the stylesheet", () => {
    const out = addIllustrationPreload(page(`<h1>Hi</h1>${picture(false, "lazy-one")}${picture(true)}`), "/unlisted-space");
    const head = out.slice(0, out.indexOf("</head>"));
    expect(head.match(/rel="preload" as="image"/g)).toHaveLength(1);
    expect(head).toContain('imagesrcset="/illustrations/market-bridge-9f-640.avif 640w, /illustrations/market-bridge-9f-1024.avif 1024w"');
    expect(head).toContain('imagesizes="(min-width: 1024px) 45vw, 92vw"');
    expect(head).toContain('type="image/avif"');
    expect(head.indexOf('as="image"')).toBeLessThan(head.indexOf('rel="stylesheet"'));
  });

  it("leaves the home page (its hero has its own preload) and pages without a priority illustration alone", () => {
    const withHero = page(picture(true));
    expect(addIllustrationPreload(withHero, "/")).toBe(withHero);
    const lazyOnly = page(picture(false));
    expect(addIllustrationPreload(lazyOnly, "/ipo")).toBe(lazyOnly);
  });

  it("adds it once even when run twice", () => {
    const once = addIllustrationPreload(page(picture(true)), "/unlisted-space");
    expect(addIllustrationPreload(once, "/unlisted-space")).toBe(once);
  });
});
