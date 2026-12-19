// Header logos through a real browser, for the companies the download pass could not serve: sites
// that refuse plain requests (403 bot shields) or draw their logo with JavaScript, inline SVG or a
// CSS background. One company at a time, it opens the homepage as a person would, finds the logo
// in the rendered header (scored: in <header>/<nav>, near the top left, "logo"/"brand" in its own
// or its parents' names, never a search/menu/arrow/banner/badge), and then either downloads the
// image file or captures the element itself. The result goes through the same checks as every
// other logo (scripts/lib/logo-image.mts) and is saved, or sent to review, the same way.
//
// Reads the download pass's state file for which companies to try (missed, or only a review
// candidate) and their websites. Env: LOGO_DIR, REVIEW_DIR, LOGO_STATE, MAX_COMPANIES, ONLY.

import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium, type Page } from "playwright";
import { MAX_IMAGE_BYTES, USER_AGENT, judgeImage, safeGet, type Judged } from "./lib/logo-image.mts";
import { isParkedDomain } from "./lib/logo-quality.mjs";

const OUT_DIR = process.env.LOGO_DIR ?? "/var/www/sphpnp-data/logos";
const REVIEW_DIR = process.env.REVIEW_DIR ?? "/var/www/sphpnp-data/logos-review";
const STATE_FILE = process.env.LOGO_STATE ?? "/var/www/sphpnp-data/logos-state.json";
const MAX_COMPANIES = Number(process.env.MAX_COMPANIES ?? 200);
const ONLY = new Set((process.env.ONLY ?? "").split(",").map((k) => k.trim()).filter(Boolean));
const SETTLE_MS = 3_500;
const GAP_MS = 1_500;
/** A header logo found in a real page is as trustworthy as the site's own header image. */
const BROWSER_WEIGHT = 15;

type StateEntry = { at: string; ok: boolean; src?: string; kind?: string; score?: number; website?: string; review?: boolean; dark?: boolean; error?: string; reviewed?: boolean };
type State = Record<string, StateEntry>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function writeAtomic(file: string, data: Buffer | string): Promise<void> {
  await writeFile(`${file}.tmp`, data);
  await rename(`${file}.tmp`, file);
}

/** Marks the best logo element in the page with data-sphpnp-logo and describes it; null if none. */
async function findHeaderLogo(page: Page): Promise<{ src: string | null } | null> {
  return page.evaluate(() => {
    const NOT = /search|magnif|arrow|chevron|caret|prev|next|close|menu|hamburger|toggle|banner|slide|carousel|hero|promo|offer|loan|whatsapp|facebook|twitter|linkedin|instagram|youtube|flag|lang|partner|award|badge|certif|gartner|forbes|play-?store|app-?store|rbi|reserve-?bank|beti|bachao|azadi|amrit|mahotsav|g20|swachh|emblem|years?-|anniversary|jubilee|store|shop|cart|locator|dealer|foundation|csr|caution|warning|alert|fraud|beware|nhai|grievance|portal|avatar|user|profile|account|login|sign-?in|mockup|ministry|govt|government|satyamev|ashoka|nabh|brcgs|utz|fssai|haccp|nabl|aatmanirbhar|atmanirbhar|bis-logo|isi-mark|isi-logo|recycl|made-from|eco-friendly|green-badge|exhibition|expo-|event|webinar|summit|conclave|carbon-neutral|co2|apeda|network-?solutions|godaddy|hostinger|bigrock|wordpress|wix|squarespace|shopify|responsible-?care|army|placeholder|no-image|default-image|dummy|rohs|\bce-mark|compliant|accredited|ecovadis|\bcii\b|ficci|assocham|chamber/i;
    const nameOf = (el: Element | null, depth: number): string => {
      let text = "";
      for (let e = el, d = 0; e && d <= depth; e = e.parentElement, d++) text += ` ${e.getAttribute("class") ?? ""} ${e.id ?? ""} ${e.getAttribute("alt") ?? ""} ${e.getAttribute("aria-label") ?? ""} ${e.getAttribute("src") ?? ""}`;
      return text.toLowerCase();
    };
    const els = Array.from(document.querySelectorAll("img, svg"));
    let best: { el: Element; score: number } | null = null;
    for (const el of els) {
      if (el instanceof SVGElement && el.closest("svg") !== el) continue; // the outer <svg> only
      const r = el.getBoundingClientRect();
      if (r.width < 40 || r.height < 16 || r.width > 600 || r.height > 220 || r.top > 260 || r.top < -5 || r.left > innerWidth * 0.6) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) < 0.5) continue;
      const hint = nameOf(el, 3);
      if (NOT.test(hint.replace(/logo/g, ""))) continue;
      let score = 0;
      if (/logo|brand/.test(hint)) score += 3;
      if (el.closest("header, nav, [role=banner]")) score += 2;
      if (el.closest('a[href="/"], a[href="./"], a[href="index.html"]') || (el.closest("a") as HTMLAnchorElement | null)?.pathname === "/") score += 2;
      score += 1 - Math.min(1, (r.left + r.top) / 800);
      if (score < 3) continue;
      if (!best || score > best.score) best = { el, score };
    }
    if (!best) return null;
    best.el.setAttribute("data-sphpnp-logo", "1");
    const src = best.el instanceof HTMLImageElement ? best.el.currentSrc || best.el.src : null;
    return { src: src && /^https?:/.test(src) && !/\.svg(\?|$)/i.test(src) ? src : null };
  });
}

/** The logo as an image file when the page names one, else the element captured as rendered. */
async function captureLogo(page: Page): Promise<{ judged: Judged; src: string; kind: string } | { reason: string }> {
  const found = await findHeaderLogo(page);
  if (!found) return { reason: "no header logo found" };
  if (found.src) {
    try {
      const img = await safeGet(found.src, MAX_IMAGE_BYTES, "image/*");
      const j = await judgeImage(img.body, img.type);
      if (!("reason" in j)) return { judged: j, src: found.src, kind: "browser-img" };
    } catch {
      /* the file would not download: capture the element instead */
    }
  }
  const shot = await page.locator("[data-sphpnp-logo]").first().screenshot({ omitBackground: true, timeout: 10_000 });
  const j = await judgeImage(shot, "image/png");
  return "reason" in j ? j : { judged: j, src: page.url(), kind: "browser-shot" };
}

const state: State = JSON.parse(await readFile(STATE_FILE, "utf8"));
const todo = Object.entries(state)
  // Not yet tried in a browser: a browser result (kept or refused) is never retried in the same run.
  .filter(([key, v]) => (ONLY.size ? ONLY.has(key) : !v.reviewed && (!v.ok || v.review) && v.website && !String(v.kind ?? "").startsWith("browser") && !String(v.error ?? "").startsWith("browser:")))
  .slice(0, MAX_COMPANIES);
console.log(`browser pass: ${todo.length} companies`);

const browser = await chromium.launch();
// deviceScaleFactor 3: a captured element comes out three times its CSS size, sharp enough to fit 116px.
const ctx = await browser.newContext({ userAgent: USER_AGENT, viewport: { width: 1366, height: 900 }, deviceScaleFactor: 3, locale: "en-IN" });
await ctx.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false }));
let saved = 0, reviewed = 0, missed = 0, done = 0;
for (const [key, entry] of todo) {
  const page = await ctx.newPage();
  const at = new Date().toISOString();
  try {
    await page.goto(entry.website as string, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.waitForTimeout(SETTLE_MS);
    // A parked domain shows the registrar's logo (one came back as "namecheap"): never the company's.
    if (isParkedDomain(await page.content())) throw new Error("parked domain");
    const r = await captureLogo(page);
    if ("reason" in r) throw new Error(r.reason);
    const score = r.judged.score + BROWSER_WEIGHT;
    // Only replace what we have when this is better: a published logo beats a review candidate.
    const keepOld = entry.ok && !entry.review && (r.judged.review || (entry.score ?? 0) >= score);
    if (keepOld) {
      missed++;
    } else if (!r.judged.review) {
      await writeAtomic(path.join(OUT_DIR, `${key}.webp`), r.judged.logo);
      state[key] = { at, ok: true, src: r.src, kind: r.kind, score, website: entry.website, dark: r.judged.dark };
      saved++;
    } else {
      await writeAtomic(path.join(REVIEW_DIR, `${key}.webp`), r.judged.logo);
      state[key] = { ...entry, at, src: r.src, kind: r.kind, score, review: true };
      reviewed++;
    }
  } catch (err) {
    state[key] = { ...entry, at, error: `browser: ${(err as Error).message.split("\n")[0].slice(0, 100)}` };
    missed++;
  } finally {
    await page.close();
  }
  done++;
  if (done % 10 === 0 || done === todo.length) {
    await writeAtomic(STATE_FILE, JSON.stringify(state));
    console.log(`progress ${done}/${todo.length}: saved ${saved}, review ${reviewed}, missed ${missed}`);
  }
  await sleep(GAP_MS);
}
await browser.close();
await writeAtomic(STATE_FILE, JSON.stringify(state));
console.log(`browser pass done: saved ${saved}, review ${reviewed}, missed ${missed}`);
