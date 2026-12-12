// Renders the README demo: deterministic 60 fps frame capture of the live site, composited into a designed stage.
// Run from the repo root:  node docs/diagrams/demo/render-demo.mjs <workdir>      (then encode: see encode.sh)
import { chromium } from "@playwright/test";
import sharp from "sharp";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const work = process.argv[2];
const here = dirname(new URL(import.meta.url).pathname);
const FPS = 60, W = 1920, H = 1200, PW = 1600, PH = 960, WIN_X = 160, WIN_Y = 100, Z = 1.5;
const stage = (qs) => pathToFileURL(join(here, "stage.html")).href + "?" + new URLSearchParams(qs);
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = (v) => Math.max(0, Math.min(1, v));
fs.mkdirSync(join(work, "pages"), { recursive: true }); fs.mkdirSync(join(work, "out"), { recursive: true });

const SEGS = [
  { url: "https://www.sphpnp.com/", path: "/", eyebrow: "01 · Markets", title: "Every NSE stock, with what each number means" },
  { url: "https://www.sphpnp.com/stock/RELIANCE", path: "/stock/RELIANCE", eyebrow: "02 · Stock pages", title: "Price history, financials and peers" },
  { url: "https://www.sphpnp.com/screener", path: "/screener", eyebrow: "03 · Screener", title: "Screen 2,000+ stocks on 60+ metrics" },
  { url: "https://www.sphpnp.com/ipo", path: "/ipo", eyebrow: "04 · IPOs & flows", title: "IPOs, F&O and FII/DII flows" },
];
const browser = await chromium.launch({ channel: "chrome" });

// 1. static layers
const sp = await browser.newPage({ viewport: { width: W, height: H } });
const layer = async (qs, sel = "#d", omit = false) => { await sp.goto(stage(qs)); await sp.waitForSelector("html[data-ready]"); return sp.locator(sel).screenshot({ omitBackground: omit }); };
const raw = async (png) => { const { data } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return data; };
const bgs = [], titles = [];
for (const s of SEGS) { bgs.push(await raw(await layer({ mode: "bg", path: s.path }))); 
  const png = await layer({ mode: "title", eyebrow: s.eyebrow.toUpperCase(), title: s.title }, "#card", true);
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); titles.push({ data, w: info.width, h: info.height }); }
const intro = await raw(await layer({ mode: "intro" })), outro = await raw(await layer({ mode: "outro" }));
await sp.close();
const maskSvg = `<svg width="${PW}" height="${PH}"><rect width="${PW}" height="${PH + 20}" y="-20" rx="14" fill="#fff"/></svg>`;
const maskRgba = await sharp(Buffer.from(maskSvg)).ensureAlpha().raw().toBuffer();
const mask = Buffer.alloc(PW * PH); for (let m = 0; m < PW * PH; m++) mask[m] = maskRgba[m * 4 + 3];

// 2. capture page frames
const ctx = await browser.newContext({ viewport: { width: 1280, height: 768 }, deviceScaleFactor: 1.25 });
await ctx.addInitScript(() => {
  Object.defineProperty(navigator, "webdriver", { get: () => false });
  try { localStorage.setItem("panipat_cookie_consent", "essential"); localStorage.setItem("gmp-warning-2026-12", "seen"); } catch {}
  setInterval(() => document.querySelectorAll("body *").forEach((e) => {
    if (getComputedStyle(e).position !== "fixed") return;
    const r = e.getBoundingClientRect(), t = (e.getAttribute("aria-label") || "") + " " + (e.textContent || "").slice(0, 40);
    const corner = r.top > innerHeight - 220 && (r.left < 200 || r.right > innerWidth - 200);
    if ((r.width < 200 && r.height < 120 && corner) || (/ask ai|whatsapp|value your privacy/i.test(t) && r.top > innerHeight - 400)) e.style.display = "none";
  }), 100);
});
const p = await ctx.newPage(); let pn = 0; const stepLog = [];
async function load(url) {
  await p.goto(url, { waitUntil: "networkidle" });
  for (const nm of [/i understand/i, /essential only/i]) { const b = p.getByRole("button", { name: nm }); if (await b.count()) await b.first().click({ timeout: 1500 }).catch(() => {}); }
  await p.addStyleTag({ content: "*{animation-play-state:paused !important;transition:none !important;scroll-behavior:auto !important}" });
  await p.waitForTimeout(2500);
  for (const nm of [/i understand/i, /essential only/i]) { const b = p.getByRole("button", { name: nm }); if (await b.count()) { await b.first().click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(600); } }
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300);
}
const docY = (t) => p.evaluate((t) => { const el = [...document.querySelectorAll("h1,h2,h3,p,span")].find((e) => e.textContent.trim().startsWith(t) && e.children.length < 3); return el ? el.getBoundingClientRect().top + scrollY : null; }, t);
async function render(st) {
  await p.evaluate(({ y, s, ox, oy }) => { const de = document.documentElement; de.style.transform = "none"; scrollTo({ top: y, behavior: "instant" });
    de.style.transformOrigin = `${ox}px ${scrollY + oy}px`; de.style.transform = s === 1 ? "none" : `scale(${s})`; }, st);
  return p.evaluate(() => scrollY);
}
const Hh = (y, ox = 640, oy = 300) => ({ y, s: 1, ox, oy }), Zm = (y, ox, oy) => ({ y, s: Z, ox, oy });
async function capture(phases) { // returns list of page-frame files, one per output frame
  const files = []; let last = null;
  for (const [sec, a, b] of phases) { const N = Math.round(sec * FPS), still = a.y === b.y && a.s === b.s;
    for (let k = 1; k <= N; k++) {
      if (still && last) { files.push(last); continue; }
      const t = ease(k / N), st = { y: a.y + (b.y - a.y) * t, s: a.s + (b.s - a.s) * t, ox: b.ox, oy: b.oy };
      const sy = await render(st); stepLog.push([st.y, sy, st.s]);
      last = join(work, "pages", `p${String(pn++).padStart(5, "0")}.jpg`); await p.screenshot({ path: last, type: "jpeg", quality: 92 }); files.push(last);
    } }
  return files;
}
const segFiles = []; const cacheF = join(work, "segfiles.json");
if (fs.existsSync(cacheF)) segFiles.push(...JSON.parse(fs.readFileSync(cacheF))); else {
await load(SEGS[0].url);
segFiles.push(await capture([[0.4, Hh(0), Hh(0)], [0.9, Hh(0, 1000, 220), Zm(0, 1000, 220)], [0.5, Zm(0, 1000, 220), Zm(0, 1000, 220)], [0.8, Zm(0, 1000, 220), Hh(0, 1000, 220)], [1.4, Hh(0), Hh(380)], [0.3, Hh(380), Hh(380)]]));
await load(SEGS[1].url); const ch = Math.max(300, ((await docY("Price history")) ?? 700) - 130); console.log("chartY", ch);
segFiles.push(await capture([[0.3, Hh(0), Hh(0)], [0.9, Hh(0, 500, 230), Zm(0, 500, 230)], [0.5, Zm(0, 500, 230), Zm(0, 500, 230)], [0.8, Zm(0, 500, 230), Hh(0, 500, 230)],
  [1.3, Hh(0), Hh(ch)], [0.9, Hh(ch, 450, 380), Zm(ch, 450, 380)], [0.6, Zm(ch, 450, 380), Zm(ch, 450, 380)], [0.8, Zm(ch, 450, 380), Hh(ch, 450, 380)], [0.3, Hh(ch), Hh(ch)]]));
await load(SEGS[2].url); const sc = Math.max(300, ((await docY("Screen ")) ?? 600) - 90); console.log("screenerY", sc);
segFiles.push(await capture([[0.3, Hh(0), Hh(0)], [1.6, Hh(0), Hh(sc)], [0.9, Hh(sc, 640, 330), Zm(sc, 640, 330)], [0.6, Zm(sc, 640, 330), Zm(sc, 640, 330)], [0.8, Zm(sc, 640, 330), Hh(sc, 640, 330)], [0.2, Hh(sc), Hh(sc)]]));
await load(SEGS[3].url);
segFiles.push(await capture([[0.4, Hh(0), Hh(0)], [1.9, Hh(0), Hh(520)], [0.5, Hh(520), Hh(520)]]));
fs.writeFileSync(join(work, "steplog.json"), JSON.stringify(stepLog)); fs.writeFileSync(cacheF, JSON.stringify(segFiles)); }
await browser.close();

// 3. composite
const R3 = { raw: { width: W, height: H, channels: 3 } };
const progressSvg = (si, f) => { const bars = [0, 1, 2, 3].map((j) => { const x = 1760 - 4 * 64 - 3 * 10 + j * 74, fill = j < si ? 1 : j === si ? f : 0;
  return `<rect x="${x}" y="0" width="64" height="6" rx="3" fill="hsl(222 34% 30%)"/><rect x="${x}" y="0" width="${64 * fill}" height="6" rx="3" fill="#fff"/>`; }).join("");
  return Buffer.from(`<svg width="${W}" height="10" xmlns="http://www.w3.org/2000/svg">${bars}</svg>`); };
const pageCache = new Map();
async function pageRaw(file) { if (!pageCache.has(file)) { pageCache.clear(); { const rgb = await sharp(file).removeAlpha().raw().toBuffer(), rgba = Buffer.alloc(PW * PH * 4);
    for (let k = 0, m = 0; m < PW * PH; m++, k += 4) { rgba[k] = rgb[m * 3]; rgba[k + 1] = rgb[m * 3 + 1]; rgba[k + 2] = rgb[m * 3 + 2]; rgba[k + 3] = mask[m]; }
    pageCache.set(file, rgba); } } return pageCache.get(file); }
async function segFrame(si, i, N) {
  const t = titles[si], inT = ease(clamp((i - 10) / 14)), outT = ease(clamp((i - (N - 24)) / 14)), a = inT * (1 - outT), dy = 24 * (1 - inT) + 24 * outT;
  const comp = [{ input: await pageRaw(segFiles[si][i]), raw: { width: PW, height: PH, channels: 4 }, left: WIN_X, top: WIN_Y }];
  if (a > 0.003) { const d = Buffer.from(t.data); for (let k = 3; k < d.length; k += 4) d[k] = Math.round(d[k] * a);
    comp.push({ input: d, raw: { width: t.w, height: t.h, channels: 4 }, left: 160, top: Math.round(1080 + dy) }); }
  comp.push({ input: progressSvg(si, (i + 1) / N), left: 0, top: 1125 });
  return sharp(bgs[si], R3).composite(comp).removeAlpha().raw().toBuffer();
}
async function zoomed(buf, s) { if (s === 1) return buf; const w = Math.round(W * s), h = Math.round(H * s);
  return sharp(buf, R3).resize(w, h).extract({ left: Math.floor((w - W) / 2), top: Math.floor((h - H) / 2), width: W, height: H }).raw().toBuffer(); }
async function fade(base, top, a) { // top over base at opacity a
  if (a <= 0) return base; if (a >= 1) return top;
  const out = Buffer.allocUnsafe(base.length);
  for (let k = 0; k < out.length; k++) out[k] = base[k] + (top[k] - base[k]) * a;
  return out; }
let fn = 0; const emit = async (buf) => { await sharp(buf, R3).jpeg({ quality: 93, chromaSubsampling: "4:4:4" }).toFile(join(work, "out", `c${String(fn++).padStart(5, "0")}.jpg`)); };
const repeat = async (buf, n) => { for (let i = 0; i < n; i++) await emit(buf); };

const first = await segFrame(0, 0, segFiles[0].length);
await repeat(intro, Math.round(1.4 * FPS));
for (let k = 1; k <= 20; k++) { const t = ease(k / 20); await emit(await fade(await zoomed(first, 1.05 - 0.05 * t), await zoomed(intro, 1 + 0.12 * t), 1 - t)); }
let lastFrame;
for (let si = 0; si < 4; si++) { const N = segFiles[si].length; for (let i = 0; i < N; i++) { lastFrame = await segFrame(si, i, N); await emit(lastFrame); } }
for (let k = 1; k <= 14; k++) await emit(await fade(lastFrame, await zoomed(outro, 1.03 - 0.03 * ease(k / 14)), ease(k / 14)));
await repeat(outro, 2 * FPS);
for (let k = 1; k <= 14; k++) await emit(await fade(outro, intro, ease(k / 14)));
console.log("frames", fn);
