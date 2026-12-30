import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { isCrawler } from "@/lib/crawler";

const read = (path: string) => readFileSync(path, "utf8");
const SHAPBOT = "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ShapBot/0.1.0";

describe("isCrawler", () => {
  it("knows the crawlers that open pages in a full browser", () => {
    expect(isCrawler(SHAPBOT)).toBe(true);
    expect(isCrawler("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).toBe(true);
    expect(isCrawler("Mozilla/5.0 (Windows NT 10.0) Chrome/159.0.0.0 Safari/537.36 (compatible; meta-webindexer/1.1)")).toBe(true);
  });

  it("leaves readers alone, whatever phone or browser they use", () => {
    expect(isCrawler("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36")).toBe(false);
    expect(isCrawler("Mozilla/5.0 (Linux; Android 14; CUBOT X70) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36")).toBe(false);
    expect(isCrawler(undefined)).toBe(false);
  });
});

describe("fund price history", () => {
  // OpenAI's and Exa's robots name themselves to the server and not to the page's own script, so the page asked for them.
  it("turns a robot away on the server before the outside source is asked, and still gives it a copy already held", () => {
    const source = read("supabase/functions/fetch-mf-history/index.ts");
    const [held, guard, asks] = ["return history(hit.body);", "if (isCrawler(req.headers.get(\"user-agent\")", "askAgain(`"].map((t) => source.indexOf(t));
    expect(held).toBeGreaterThan(0);
    expect(guard).toBeGreaterThan(held);
    expect(asks).toBeGreaterThan(guard);
  });
  it("knows the robots that came through", () => {
    expect(isCrawler("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0.0.0 Safari/537.36; compatible; OAI-SearchBot/1.4; +https://openai.com/searchbot")).toBe(true);
    expect(isCrawler("Mozilla/5.0 (compatible; ExaSearchBot/1.0)")).toBe(true);
  });
});

describe("the slow lane for ShapBot", () => {
  it("asks for a delay in robots.txt, in a group with the same rules as everyone else", () => {
    const group = read("public/robots.txt").split(/\n\s*\n/).find((g) => /^User-agent: ShapBot$/m.test(g)) ?? "";
    expect(group).toMatch(/^Crawl-delay: 5$/m);
    expect(group).toMatch(/^Disallow: \/api\/$/m);
    expect(group).not.toMatch(/^Disallow: \/$/m);
  });

  it("limits its pages in nginx, never the files a page needs or another visitor", () => {
    const source = /"~(\^[^"]+ShapBot)"/.exec(read("infra/vps/nginx/rate-limits.conf"))?.[1] ?? "(?!)";
    const limited = (uri: string, agent = SHAPBOT) => new RegExp(source).test(`${uri} ${agent}`);
    expect(["/", "/stock/RELIANCE", "/stock/M&M", "/screener?sector=IT&v=1.5"].map((u) => limited(u))).toEqual([true, true, true, true]);
    expect(["/assets/index-Chj1Yo2D.js", "/robots.txt", "/sitemap.xml", "/og/ipo-2026-11.jpg"].some((u) => limited(u))).toBe(false);
    expect(limited("/stock/RELIANCE", "Mozilla/5.0 (Macintosh) Chrome/150.0.0.0 Safari/537.36")).toBe(false);
  });

  it("slows a scraper that hides behind a proxy pool, and no reader in India or arriving from a link", () => {
    const LINUX = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";
    const limits = read("infra/vps/nginx/rate-limits.conf");
    const source = /"~(\^\(\?!IN[^"]+)"/.exec(limits)?.[1] ?? "(?!)";
    const limited = (country: string, from: string, uri: string, agent = LINUX) => new RegExp(source).test(`${country}|${from}|${uri} ${agent}`);
    // Its pages: any country but India, no page before it. A newer version of the same browser is still the same visitor.
    expect(["/directors/asha-rao", "/mutual-funds/hdfc-defence-fund", "/", "/screener?sector=IT"].every((u) => limited("US", "", u))).toBe(true);
    expect(limited("", "", "/nps/sbi")).toBe(true);
    expect(limited("US", "", "/stock/TCS", LINUX.replace("159", "160"))).toBe(true);
    // Readers: in India, from a search or a link on the site, or on another machine. The files of an allowed page always load.
    expect(limited("IN", "", "/directors/asha-rao")).toBe(false);
    expect(limited("US", "https://www.google.com/", "/directors/asha-rao")).toBe(false);
    expect(limited("US", "", "/assets/index-Chj1Yo2D.js")).toBe(false);
    expect(limited("US", "", "/stock/TCS", LINUX.replace("X11; Linux x86_64", "Windows NT 10.0; Win64; x64"))).toBe(false);
    expect(limited("US", "", "/stock/TCS", `${LINUX} (compatible; Googlebot/2.1)`)).toBe(false);
    // Both crawlers share the zone, each with its own count.
    expect(limits).toMatch(/default\s+\$sphpnp_hidden_crawler_key;/);
  });

  it("keeps share images out of the offline cache every first visit downloads", () => {
    expect(read("vite.config.ts")).toMatch(/globIgnores: \[[^\]]*'og\/\*\*'/);
  });
});
