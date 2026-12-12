// Captures the live site and renders the annotated feature images (light + dark WebP) for the README.
// Run from the repo root:  node docs/diagrams/shots/render-shots.mjs [name ...]
// Marker boxes come from getBoundingClientRect() on the live page, so they sit on the real elements.
import sharp from "sharp";
import { chromium } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { dirname, join, resolve } from "node:path";
import fs from "node:fs";
import os from "node:os";
import { openSite, load } from "./lib.mjs";

const here = dirname(new URL(import.meta.url).pathname);
const outDir = resolve(here, "../../images/readme");
const VW = 1400;

// In-page helpers. $t: smallest visible element whose own text matches; up climbs parents.
// $both: smallest ancestor of $t(a) whose text also matches b. $col: a table column, header to table bottom.
const HELPERS = () => {
  const direct = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").replace(/\s+/g, " ").trim();
  const full = (e) => (e.textContent.length < 200 && e.children.length < 4 ? e.textContent.replace(/\s+/g, " ").trim() : "");
  const hit = (re, e) => re.test(direct(e)) || re.test(full(e));
  const R = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
  window.$t = (re, up = 0, sel = "body *") => {
    const c = [...document.querySelectorAll(sel)].filter((e) => hit(re, e) && e.getBoundingClientRect().width > 0);
    if (!c.length) throw new Error("no element for " + re);
    let e = c.sort((a, b) => a.getBoundingClientRect().width * a.getBoundingClientRect().height - b.getBoundingClientRect().width * b.getBoundingClientRect().height)[0];
    for (let i = 0; i < up; i++) e = e.parentElement;
    return e;
  };
  window.$both = (a, b) => { let e = $t(a); while (e && !b.test(e.textContent)) e = e.parentElement; return e; };
  window.$box = R;
  window.$card = (re, sel) => { let e = $t(re, 0, sel); while (e.parentElement && !(parseFloat(getComputedStyle(e).borderTopLeftRadius) >= 8 && e.getBoundingClientRect().width > 180 && e.getBoundingClientRect().height > 60)) e = e.parentElement; return e; };
  window.$price = () => [...document.querySelectorAll("body *")].filter((e) => e.children.length < 3 && /^₹[\d,]+\.\d\d$/.test(e.textContent.trim())).sort((a, b) => parseFloat(getComputedStyle(b).fontSize) - parseFloat(getComputedStyle(a).fontSize))[0];
  window.$union = (...es) => { const rs = es.map((e) => (e.getBoundingClientRect ? e.getBoundingClientRect() : { left: e.x, top: e.y, right: e.x + e.w, bottom: e.y + e.h })); const l = Math.min(...rs.map((r) => r.left)), t = Math.min(...rs.map((r) => r.top)), rr = Math.max(...rs.map((r) => r.right)), b = Math.max(...rs.map((r) => r.bottom)); return { x: l, y: t, w: rr - l, h: b - t }; };
  window.$col = (re, rows = 8) => { const th = $t(re); const cell = th.closest("th,td,[role=columnheader]") || th; const tb = cell.closest("table"); const hr = cell.getBoundingClientRect(); const trs = tb.querySelectorAll("tbody tr"); const last = trs[Math.min(rows, trs.length) - 1].getBoundingClientRect(); return { x: hr.left, y: hr.top, w: hr.width, h: last.bottom - hr.top }; };
};

const SHOTS = {
  "stock-page": { path: "/stock/RELIANCE", height: 900, scroll: "() => 0", marks: [
    { n: 1, label: "Price and today's change", side: "top", box: () => $union($price(), $t(/^today$/)) },
    { n: 2, label: "Market cap and P/E, each explained in plain words", side: "top", box: () => $box($both(/^Market cap/, /P\/E/)) },
    { n: 3, label: "Jump to peers, filings, news and key metrics", side: "bottom", box: () => $union($t(/^Price history$/, 0).closest("nav,div[role=tablist]") || $t(/^Checklist$/).parentElement) },
    { n: 4, label: "Where today's price sits in its range", side: "bottom", box: () => $box($card(/^Where the price sits$/, "h1,h2,h3,h4")) },
  ] },
  screener: { path: "/screener", height: 920, scroll: "() => $t(/^Screen [\\d,]+ stocks$/).getBoundingClientRect().top + scrollY - 156", marks: [
    { n: 1, label: "Filter by sector, P/E, market cap and index", side: "top", box: () => $box($both(/^Filters$/, /All Sectors/)) },
    { n: 2, label: "More filters, scanners and custom rules", side: "top", box: () => $box($t(/^More filters/).closest("button, [role=button]") || $t(/^More filters/).parentElement) },
    { n: 3, label: "52-week range bar for every stock", side: "bottom", box: () => $col(/^52W Range$/, 5) },
    { n: 4, label: "Switch the columns: fundamentals, technicals, risk", side: "bottom", box: () => $box($both(/^Heatmap$/, /Fundamentals/)) },
  ] },
  ipo: { path: "/ipo", height: 920, scroll: "() => $t(/^IPO market this year$/).getBoundingClientRect().top + scrollY - 156", marks: [
    { n: 1, label: "Open issues, average subscription and listing gain", side: "top", box: () => $union($card(/upcoming . \d+ closing within/), $card(/^Average subscription, live issues$/), $card(/^Raised by this year/)) },
    { n: 2, label: "Closing soon, subscription multiples and past listing gains", side: "top", box: () => $union($card(/^Closing soon$/), $card(/^Best and worst listings$/)) },
    { n: 3, label: "Filter by board, listing date and unofficial GMP", side: "bottom", box: () => $union($t(/^Filters$/), $t(/^Any listing date$/)) },
    { n: 4, label: "Price band, lot size and dates; GMP flagged as unofficial", side: "bottom", box: () => $box($card(/^Price band$/)) },
  ] },
  derivatives: { path: "/fno", height: 920, scroll: "() => $t(/^Put-Call Ratio/).getBoundingClientRect().top + scrollY - 300", marks: [
    { n: 1, label: "Pick the index and expiry; spot price at a glance", side: "top", box: () => $union($t(/^Spot:/), $t(/^NIFTY 50$/, 0, "button,[role=combobox]"), $t(/^Export CSV$/)) },
    { n: 2, label: "Put-call ratio and max pain, with definitions", side: "top", box: () => $union($card(/^Put-Call Ratio/), $card(/^Max Pain/)) },
    { n: 3, label: "Total call and put open interest", side: "top", box: () => $union($card(/^Total Call OI/), $card(/^Total Put OI/)) },
    { n: 4, label: "Options chain by strike: OI, change, LTP, IV", side: "bottom", box: () => $box($t(/^CALLS$/, 0).closest("table")) },
  ] },
  "bulk-block-deals": { path: "/bulk-block-deals/investors", height: 920, scroll: "() => $t(/^Period$/).getBoundingClientRect().top + scrollY - 170", marks: [
    { n: 1, label: "Pick a period or search an investor by name", side: "top", box: () => $union($t(/^Period$/), $t(/^All time$/), $t(/^Search an investor$/).parentElement) },
    { n: 2, label: "Investors ranked by value traded", side: "bottom", box: () => $col(/^Investor$/) },
    { n: 3, label: "How many deals and stocks", side: "bottom", box: () => $union($col(/^Deals$/ ), $col(/^Stocks$/)) },
    { n: 4, label: "Value traded and net, in rupees crore", side: "bottom", box: () => $union($col(/^Traded/), $col(/^Net/)) },
  ] },
  economy: { path: "/economy", height: 1000, scroll: "() => $t(/^Inflation$/).getBoundingClientRect().top + scrollY - 156", marks: [
    { n: 1, label: "Retail inflation (CPI) from MoSPI", side: "top", box: () => $box($both(/^Retail inflation/, /Source:/)) },
    { n: 2, label: "Wholesale inflation (WPI), same three-year window", side: "top", box: () => $box($both(/^Wholesale inflation/, /Source:/)) },
    { n: 3, label: "Industrial output (IIP), year on year", side: "bottom", box: () => $box($both(/^Industrial output/, /Source:/)) },
    { n: 4, label: "Every chart names its source and date", side: "bottom", box: () => $box($t(/^Source: MoSPI/, 0)) },
  ] },
  "ask-ai": { path: "/stock/RELIANCE", height: 900, scroll: "() => 0", prep: async (p) => { await p.evaluate(() => document.querySelector('[aria-label^="Ask AI"]').click()); await p.addStyleTag({ content: "*{animation-play-state:running !important;transition:all .2s !important}" }); await p.waitForTimeout(2000); }, marks: [
    { n: 1, label: "Opens on any page, in English or Hindi", side: "top", box: () => $box($t(/^Ask AI: /, 0).parentElement.parentElement) },
    { n: 2, label: "Suggested questions about the current stock", side: "bottom", box: () => $union($t(/^Summarise /), $t(/^Explain P\/E/)) },
    { n: 3, label: "Ask your own question; the Web setting can add news", side: "bottom", box: () => $union($t(/^Web: /, 0), $t(/^0\/1000$/), document.querySelector("textarea")) },
    { n: 4, label: "Answers from the site's data, as information not advice", side: "top", box: () => $box($t(/^Market and finance questions/, 0)) },
  ] },
};

async function capture(name, spec, theme, workDir) {
  const { browser, page } = await openSite({ width: VW, height: spec.height, dpr: 1.5, theme, keepAsk: !!spec.prep });
  await load(page, "https://www.sphpnp.com" + spec.path);
  await page.evaluate(`(${HELPERS})()`);
  if (spec.prep) await spec.prep(page);
  await page.evaluate(`(${spec.scroll})()`).then((y) => page.evaluate((y) => scrollTo(0, y), y));
  await page.waitForTimeout(500);
  const vh = spec.height;
  const marks = [];
  for (const m of spec.marks) {
    let b = await page.evaluate(`(${m.box})()`);
    const x = Math.max(0, b.x), y = Math.max(0, b.y);
    b = { x, y, w: Math.min(VW, b.x + b.w) - x, h: Math.min(vh, b.y + b.h) - y };
    console.log("  ", name, m.n, JSON.stringify(b.x|0), b.y|0, b.w|0, b.h|0);
    marks.push({ n: m.n, label: m.label, side: b.y + b.h / 2 < vh * 0.5 ? "top" : "bottom", box: b });
  }
  const png = join(workDir, `${name}-${theme}.png`);
  await page.screenshot({ path: png });
  await browser.close();
  return { png, marks };
}

const only = process.argv.slice(2);
const workDir = fs.mkdtempSync(join(os.tmpdir(), "shots-"));
const out = await chromium.launch({ channel: "chrome" });
for (const [name, spec] of Object.entries(SHOTS)) {
  if (only.length && !only.includes(name)) continue;
  for (const theme of ["light", "dark"]) {
    const { png, marks } = await capture(name, spec, theme, workDir);
    const page = await out.newPage({ viewport: { width: 1600, height: 1200 } });
    await page.addInitScript((s) => { window.__SHOT = s; }, { theme, path: spec.path, img: pathToFileURL(png).href, h: spec.height, marks });
    await page.goto(pathToFileURL(join(here, "frame.html")).href);
    await page.waitForSelector("html[data-ready]");
    const shot = await page.locator("#d").screenshot();
    const file = join(outDir, `feature-${name}-${theme}.webp`);
    const info = await sharp(shot).webp({ quality: 82, effort: 6 }).toFile(file);
    console.log(file.split("/").pop(), info.width + "x" + info.height, Math.round(info.size / 1024) + " KB");
    await page.close();
  }
}
await out.close();
fs.rmSync(workDir, { recursive: true, force: true });
