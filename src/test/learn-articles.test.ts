import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LEARN_ARTICLES, LEARN_SLUGS } from "@/data/learnContent";
import { readLearnArticles } from "../../scripts/lib/learn-articles.mjs";
import { worldMarketRoutes } from "../../scripts/lib/market-list-routes.mjs";

const articles = Object.entries(LEARN_ARTICLES);
const NEWER = ["figures-before-quarterly-results", "how-to-read-quarterly-results", "asm-and-gsm-stages", "invest-in-foreign-shares-from-india"];
const routes = [...readFileSync("src/App.tsx", "utf-8").matchAll(/path="([^"]+)"/g)].map((m) => m[1]);

describe("learning centre articles", () => {
  it("builds a page and a sitemap entry for every article the app serves, with its own date", () => {
    const built = readLearnArticles();
    expect([...built.keys()].sort()).toEqual([...LEARN_SLUGS].sort());
    for (const [slug, article] of articles) expect(built.get(slug), slug).toBe(article.updated);
  });
  it("files each article under its own address", () => {
    for (const [key, article] of articles) expect(article.slug).toBe(key);
  });
  it("links only to articles and pages that exist", () => {
    for (const [slug, article] of articles) {
      for (const other of article.related) expect(LEARN_SLUGS, `${slug} -> ${other}`).toContain(other);
      for (const [, href] of article.content.matchAll(/\]\((\/[^)#?]*)/g)) {
        const known = routes.includes(href) || worldMarketRoutes().includes(href) || LEARN_SLUGS.some((s) => href === `/learn/${s}`);
        expect(known, `${slug} -> ${href}`).toBe(true);
      }
    }
  });
  it.each(NEWER)("keeps %s within what search results show, with sources over https", (slug) => {
    const { title, metaDescription, sources } = LEARN_ARTICLES[slug];
    expect(title.length).toBeLessThanOrEqual(60);
    expect(metaDescription.length).toBeGreaterThanOrEqual(110);
    expect(metaDescription.length).toBeLessThanOrEqual(160);
    expect(sources.length).toBeGreaterThan(0);
    for (const s of sources) expect(new URL(s.url).protocol).toBe("https:");
  });
});
