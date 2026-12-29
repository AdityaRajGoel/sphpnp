import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findPages, pagesForQuestion, SITE_PAGES } from "../../supabase/functions/_shared/site-pages";
import { megaMenuItems, menuLinks } from "@/components/header/megaMenuData";
import { LEARN_SLUGS } from "@/data/learnContent";
import { marketBySlug } from "../../supabase/functions/_shared/market-catalog";
import { themeRoutes } from "../../scripts/lib/theme-routes.mjs";
import { MARKET_MOVER_ROUTES } from "../../scripts/lib/market-list-routes.mjs";

const paths = SITE_PAGES.map((p) => p.path);
const routes = [...readFileSync("src/App.tsx", "utf8").matchAll(/path="([^"]+)"/g)].map((m) => m[1]);

describe("the list of the site's pages", () => {
  it("has each page once, with a title and a line about it", () => {
    expect(new Set(paths).size).toBe(paths.length);
    expect(SITE_PAGES.filter((p) => !p.title || !p.about)).toEqual([]);
  });
  it("covers every page in the menu, apart from single countries and lists", () => {
    const menu = megaMenuItems.flatMap((m) => [m.href ?? "", ...menuLinks(m).filter((l) => !l.external).map((l) => l.href)]).map((h) => h.split("#")[0]).filter(Boolean);
    const missing = [...new Set(menu)].filter((h) => !paths.includes(h) && !h.startsWith("/global-markets/lists/") && !marketBySlug(h.replace("/global-markets/", "")));
    expect(missing).toEqual([]);
  });
  it("covers every guide", () => {
    expect(LEARN_SLUGS.filter((s) => !paths.includes(`/learn/${s}`))).toEqual([]);
  });
  it("only lists pages that exist", () => {
    const exists = (path: string) => routes.includes(path)
      || (path.startsWith("/learn/") && LEARN_SLUGS.includes(path.slice(7)))
      || (path.startsWith("/global-markets/") && !!marketBySlug(path.slice(16)))
      || (MARKET_MOVER_ROUTES as string[]).includes(path)
      || themeRoutes().includes(path);
    expect(paths.filter((p) => !exists(p))).toEqual([]);
  });
});

describe("finding a page", () => {
  const first = (typed: string) => findPages(typed)[0]?.path;
  it("finds pages by title, by the words people use and by a part of a word", () => {
    expect([first("sip"), first("f&o ban"), first("holiday"), first("repo rate"), first("sgb"), first("capital gains"), first("treas")])
      .toEqual(["/sip-calculator", "/fno", "/holidays", "/economy/rates", "/bonds/gold", "/capital-gains-tax-calculator", "/bonds/treasury-bills"]);
  });
  it("answers nothing for one letter or for letters that fit no page", () => {
    expect([findPages("s"), findPages("zzzz")]).toEqual([[], []]);
  });
});

describe("the pages a question is about", () => {
  const about = (q: string) => pagesForQuestion(q).map((p) => p.path);
  it("goes by the most exact words", () => {
    expect(about("What are sovereign gold bonds?")[0]).toBe("/bonds/gold");
    expect(about("How is LTCG taxed?")[0]).toBe("/capital-gains-tax-calculator");
    expect(about("When is the next trading holiday?")[0]).toBe("/holidays");
    expect(about("How does IPO allotment work?")[0]).toBe("/learn/ipo-guide");
  });
  it("needs whole words: 'shipping' is not SIP", () => {
    expect(about("Which shipping lines are listed?")).toEqual([]);
  });
});
