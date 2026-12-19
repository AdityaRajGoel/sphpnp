// Logo candidates for review, not for publishing: for each company in a targets file, opens the
// homepage in a real Chrome on this machine and saves every plausible logo it finds, raw, so a
// person can pick the right one (or none). Candidates: the top header logo elements (captured as
// rendered), the logo the site declares in JSON-LD, its largest app icon and its share image.
//
// Usage: node --experimental-strip-types scripts/collect-logo-candidates.mts <targets.json> <out-dir> [max-prio]
// targets.json: [{ key, prio, website }]. Resumable: companies already in <out-dir>/candidates.json are skipped.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";
import { MAX_IMAGE_BYTES, USER_AGENT, safeGet } from "./lib/logo-image.mts";
import { isParkedDomain } from "./lib/logo-quality.mjs";

type Target = { key: string; prio: number; website: string };
type Found = { kind: string; src: string; file: string };
type Record_ = { website: string; at: string; error?: string; found: Found[] };

const [targetsFile, outDir, maxPrioArg] = process.argv.slice(2);
if (!targetsFile || !outDir) throw new Error("usage: collect-logo-candidates.mts <targets.json> <out-dir> [max-prio]");
const MAX_PRIO = Number(maxPrioArg ?? 99);
const SETTLE_MS = 4_000;
const GAP_MS = 1_500;
const HEADER_PICKS = 3;

mkdirSync(outDir, { recursive: true });
const recordFile = path.join(outDir, "candidates.json");
const records: Record<string, Record_> = existsSync(recordFile) ? JSON.parse(readFileSync(recordFile, "utf8")) : {};
const targets = (JSON.parse(readFileSync(targetsFile, "utf8")) as Target[]).filter((t) => t.prio <= MAX_PRIO && t.website && !records[t.key]);
console.log(`collecting: ${targets.length} companies`);

/** Marks up to `n` likely logo elements in the header (data-sphpnp-pick=0..n-1), best first. */
async function markHeaderLogos(page: Page, n: number): Promise<number> {
  return page.evaluate((n) => {
    const NOT = /search|magnif|arrow|chevron|caret|close|menu|hamburger|toggle|banner|slide|carousel|hero|promo|offer|whatsapp|facebook|twitter|linkedin|instagram|youtube|flag|lang|partner|award|badge|certif|play-?store|app-?store|emblem|anniversary|cart|avatar|user|profile|login|mockup|ministry|govt|government|placeholder|no-image|dummy/i;
    const nameOf = (el: Element | null, depth: number): string => {
      let text = "";
      for (let e = el, d = 0; e && d <= depth; e = e.parentElement, d++) text += ` ${e.getAttribute("class") ?? ""} ${e.id ?? ""} ${e.getAttribute("alt") ?? ""} ${e.getAttribute("aria-label") ?? ""} ${e.getAttribute("src") ?? ""}`;
      return text.toLowerCase();
    };
    const scored: { el: Element; score: number }[] = [];
    for (const el of Array.from(document.querySelectorAll("img, svg, a[class*=logo i], div[class*=logo i], span[class*=logo i]"))) {
      if (el instanceof SVGElement && el.closest("svg") !== el) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 30 || r.height < 14 || r.width > 650 || r.height > 240 || r.top > 300 || r.top < -5 || r.left > innerWidth * 0.7) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) < 0.5) continue;
      // A div/span/a counts only when it draws its logo as a CSS background.
      if (!(el instanceof HTMLImageElement) && !(el instanceof SVGElement) && style.backgroundImage === "none") continue;
      const hint = nameOf(el, 3);
      if (NOT.test(hint.replace(/logo/g, ""))) continue;
      let score = 0;
      if (/logo|brand/.test(hint)) score += 3;
      if (el.closest("header, nav, [role=banner]")) score += 2;
      if ((el.closest("a") as HTMLAnchorElement | null)?.pathname === "/") score += 2;
      score += 1 - Math.min(1, (r.left + r.top) / 800);
      if (score >= 2) scored.push({ el, score });
    }
    scored.sort((a, b) => b.score - a.score);
    const picks = scored.slice(0, n);
    picks.forEach((p, i) => p.el.setAttribute("data-sphpnp-pick", String(i)));
    return picks.length;
  }, n);
}

/** Image URLs the page declares: JSON-LD logo, largest icon link, og:image. */
async function declaredImages(page: Page): Promise<{ kind: string; src: string }[]> {
  return page.evaluate(() => {
    const out: { kind: string; src: string }[] = [];
    const abs = (u: string | null | undefined) => { try { return u ? new URL(u, location.href).href : null; } catch { return null; } };
    for (const s of Array.from(document.querySelectorAll('script[type="application/ld+json"]'))) {
      try {
        const walk = (v: unknown): void => {
          if (Array.isArray(v)) return v.forEach(walk);
          if (v && typeof v === "object") {
            const o = v as Record<string, unknown>;
            const logo = o.logo as unknown;
            const url = typeof logo === "string" ? logo : (logo as Record<string, unknown> | undefined)?.url;
            if (typeof url === "string") { const a = abs(url); if (a) out.push({ kind: "jsonld", src: a }); }
            Object.values(o).forEach(walk);
          }
        };
        walk(JSON.parse(s.textContent ?? ""));
      } catch { /* not JSON */ }
    }
    const icons = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"], link[rel~="apple-touch-icon"], link[rel="apple-touch-icon-precomposed"]'))
      .map((l) => ({ href: abs(l.getAttribute("href")), size: Number((l.getAttribute("sizes") ?? "").split("x")[0]) || (l.rel.includes("apple") ? 180 : 32) }))
      .filter((i) => i.href)
      .sort((a, b) => b.size - a.size);
    if (icons[0]?.href) out.push({ kind: `icon${icons[0].size}`, src: icons[0].href });
    const og = abs(document.querySelector('meta[property="og:image"]')?.getAttribute("content"));
    if (og) out.push({ kind: "og", src: og });
    return out.filter((v, i, a) => a.findIndex((w) => w.src === v.src) === i).slice(0, 4);
  });
}

const browser = await chromium.launch({ channel: "chrome" });
// Certificate errors are tolerated: only images are read from the page, never sent anything.
const ctx = await browser.newContext({ userAgent: USER_AGENT, viewport: { width: 1366, height: 900 }, deviceScaleFactor: 3, locale: "en-IN", ignoreHTTPSErrors: true });
await ctx.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false }));
let done = 0, next = 0;
const WORKERS = Number(process.env.WORKERS ?? 4);
async function worker(): Promise<void> {
  while (next < targets.length) {
    const t = targets[next++];
    const page = await ctx.newPage();
    const rec: Record_ = { website: t.website, at: new Date().toISOString(), found: [] };
    try {
      // Chrome refuses plain-http navigations: try the https address first.
      const https = t.website.replace(/^http:\/\//i, "https://");
      await page.goto(https, { waitUntil: "domcontentloaded", timeout: 45_000 }).catch(async (e: Error) => {
        if (https === t.website) throw e;
        await page.goto(t.website, { waitUntil: "domcontentloaded", timeout: 45_000 });
      });
      await page.waitForTimeout(SETTLE_MS);
      if (isParkedDomain(await page.content())) throw new Error("parked domain");
      const n = await markHeaderLogos(page, HEADER_PICKS);
      for (let i = 0; i < n; i++) {
        try {
          const file = `${t.key}__hdr${i}.png`;
          const shot = await page.locator(`[data-sphpnp-pick="${i}"]`).first().screenshot({ omitBackground: true, timeout: 8_000 });
          writeFileSync(path.join(outDir, file), shot);
          rec.found.push({ kind: `header${i}`, src: page.url(), file });
        } catch { /* element moved or vanished */ }
      }
      for (const [i, d] of (await declaredImages(page)).entries()) {
        try {
          const img = await safeGet(d.src, MAX_IMAGE_BYTES, "image/*");
          const ext = /svg/.test(img.type) ? "svg" : /icon/.test(img.type) ? "ico" : "img";
          const file = `${t.key}__${d.kind}${i}.${ext}`;
          writeFileSync(path.join(outDir, file), img.body);
          rec.found.push({ kind: d.kind, src: d.src, file });
        } catch { /* would not download */ }
      }
    } catch (err) {
      rec.error = (err as Error).message.split("\n")[0].slice(0, 120);
    } finally {
      await page.close();
    }
    records[t.key] = rec;
    done++;
    if (done % 5 === 0 || done === targets.length) {
      writeFileSync(recordFile, JSON.stringify(records));
      console.log(`progress ${done}/${targets.length}`);
    }
    await new Promise((r) => setTimeout(r, GAP_MS));
  }
}
await Promise.all(Array.from({ length: WORKERS }, worker));
await browser.close();
writeFileSync(recordFile, JSON.stringify(records));
console.log("collect done");
