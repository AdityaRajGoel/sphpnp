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
  { url: "https://www.sphpnp.com/screener", path: "/screener", eyebrow: "03 · Screener", title: "Filter 2,000+ stocks by sector, P/E and more" },
  { url: "https://www.sphpnp.com/ipo", path: "/ipo", eyebrow: "04 · IPOs", title: "IPO subscription and listing data" },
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
const flat = await raw(await layer({ mode: "flat" }));
async function parts(mode, sels) { await sp.goto(stage({ mode, parts: 1 })); await sp.waitForSelector("html[data-ready]"); const out = [];
  for (const sel of sels) { const locs = sp.locator(sel), n = await locs.count();
    for (let i = 0; i < n; i++) { const l = locs.nth(i), box = await l.boundingBox(), png = await l.screenshot({ omitBackground: true });
      const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); out.push({ left: Math.round(box.x), top: Math.round(box.y), w: info.width, h: info.height, data }); } }
  return out; }
const introSp = await parts("intro", [".brand .mark", ".brand .word", ".tw", ".mono"]), outroSp = await parts("outro", [".eyebrow", "h1", ".star", ".mono"]);
await sp.close();
const maskSvg = `<svg width="${PW}" height="${PH}"><rect width="${PW}" height="${PH + 20}" y="-20" rx="14" fill="#fff"/></svg>`;
const maskRgba = await sharp(Buffer.from(maskSvg)).ensureAlpha().raw().toBuffer();
const mask = Buffer.alloc(PW * PH); for (let m = 0; m < PW * PH; m++) mask[m] = maskRgba[m * 4 + 3];

// 2. capture page frames: camera + guided-attention overlays, one deterministic screenshot per output frame
const VW = 1280, VH = 768;
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1.25 });
await ctx.addInitScript(() => {
  Object.defineProperty(navigator, "webdriver", { get: () => false });
  try { localStorage.setItem("panipat_cookie_consent", "essential"); localStorage.setItem("gmp-sebi-advisory-2026-12-16", "seen"); } catch {}
  setInterval(() => document.querySelectorAll("body *").forEach((e) => {
    if (e.closest("#demo-ov")) return;
    if (getComputedStyle(e).position !== "fixed") return;
    const r = e.getBoundingClientRect(), t = (e.getAttribute("aria-label") || "") + " " + (e.textContent || "").slice(0, 40);
    const corner = r.top > innerHeight - 220 && (r.left < 200 || r.right > innerWidth - 200);
    if ((r.width < 200 && r.height < 120 && corner) || (/ask ai|whatsapp|value your privacy/i.test(t) && r.top > innerHeight - 400)) e.style.display = "none";
  }), 100);
});
const p = await ctx.newPage(); let pn = 0;
const OVERLAY = `
(() => {
  const ACC = "hsl(224 75% 48%)", NAVY = "hsl(222 50% 16%)";
  const ov = document.createElement("div"); ov.id = "demo-ov";
  ov.style.cssText = "position:fixed;left:0;top:0;width:1280px;height:768px;z-index:2147483647;pointer-events:none;overflow:hidden;font-family:'IBM Plex Sans',system-ui,sans-serif";
  ov.innerHTML = \`
   <svg width="1280" height="768" style="position:absolute;left:0;top:0">
    <defs><filter id="dblur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>
     <mask id="dmask"><rect width="1280" height="768" fill="#fff"/><rect id="dcut" fill="#000" filter="url(#dblur)"/></mask></defs>
    <rect id="dscrim" width="1280" height="768" fill="\${NAVY}" fill-opacity="0" mask="url(#dmask)"/>
    <rect id="dring2" fill="none" stroke="#fff" stroke-width="5" stroke-opacity="0" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>
    <rect id="dring" fill="none" stroke="\${ACC}" stroke-width="2.5" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1" stroke-opacity="0"/>
    <line id="dlead" stroke="\${NAVY}" stroke-width="1.5" stroke-opacity="0"/><circle id="ddot" r="3.5" fill="\${NAVY}" fill-opacity="0"/>
    <circle id="drip" r="6" fill="none" stroke="\${ACC}" stroke-width="2.5" stroke-opacity="0"/>
    <g id="dcur" opacity="0"><path transform="scale(1.45)" d="M0 0 L0 17.5 L4.6 13.4 L7.6 20.4 L10.4 19.2 L7.4 12.4 L13.4 12.4 Z" fill="#111" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></g>
   </svg>
   <div id="dcall" style="position:absolute;left:0;top:0;opacity:0;white-space:nowrap;background:\${NAVY};color:#fff;font-weight:600;font-size:22px;line-height:1;padding:14px 22px;border-radius:12px;box-shadow:0 10px 24px -8px rgba(5,10,30,.55),0 0 0 1px rgba(255,255,255,.08)"></div>\`;
  document.documentElement.appendChild(ov);
  const $ = (id) => document.getElementById(id), PAD = 10, ease = (t) => 1 - Math.pow(1 - t, 3);
  const rect = (el, r) => { el.setAttribute("x", r.x); el.setAttribute("y", r.y); el.setAttribute("width", r.w); el.setAttribute("height", r.h); el.setAttribute("rx", 16); };
  window.__r = (st) => {
    const { cx, cy, s } = st.cam, tx = 640 - s * cx, ty = 384 - s * cy;
    document.documentElement.scrollTop = 0; document.body.scrollTop = 0;
    document.documentElement.style.cssText = "overflow:hidden;height:100vh";
    document.body.style.transformOrigin = "0 0";
    document.body.style.transform = s === 1 && tx === 0 && ty === 0 ? "none" : "translate(" + tx + "px," + ty + "px) scale(" + s + ")";
    const map = (r) => ({ x: tx + s * r.x - PAD, y: ty + s * r.y - PAD, w: s * r.w + 2 * PAD, h: s * r.h + 2 * PAD });
    const sp = st.spot, rg = st.ring, cl = st.call;
    if (sp) { rect($("dcut"), map(sp.rect)); $("dscrim").setAttribute("fill-opacity", 0.13 * sp.a); } else $("dscrim").setAttribute("fill-opacity", 0);
    for (const id of ["dring", "dring2"]) { const el = $(id); if (rg) { rect(el, map(rg.rect)); el.setAttribute("stroke-dashoffset", 1 - rg.p); el.setAttribute("stroke-opacity", id === "dring" ? rg.a : rg.a * 0.9); } else el.setAttribute("stroke-opacity", 0); }
    const card = $("dcall"), lead = $("dlead"), dot = $("ddot");
    if (cl && cl.a > 0.002 && rg) {
      card.textContent = cl.text; const m = map(rg.rect), w = card.offsetWidth, h = card.offsetHeight;
      const left = Math.max(24, Math.min(1280 - 24 - w, m.x + 6)); let below = m.y + m.h + 30 + h < 768 - 14;
      const top = below ? m.y + m.h + 30 : m.y - 30 - h, lx = Math.min(left + 30, left + w - 14), y1 = below ? top : top + h, y2 = below ? m.y + m.h : m.y;
      card.style.left = left + "px"; card.style.top = top + (1 - cl.sp) * (below ? 8 : -8) + "px"; card.style.opacity = Math.min(1, cl.a * 1.5);
      lead.setAttribute("x1", lx); lead.setAttribute("x2", lx); lead.setAttribute("y1", y1); lead.setAttribute("y2", y1 + (y2 - y1) * cl.lp); lead.setAttribute("stroke-opacity", cl.a);
      dot.setAttribute("cx", lx); dot.setAttribute("cy", y2); dot.setAttribute("fill-opacity", cl.lp > 0.97 ? cl.a : 0);
    } else { card.style.opacity = 0; lead.setAttribute("stroke-opacity", 0); dot.setAttribute("fill-opacity", 0); }
    const cu = st.cur, cg = $("dcur"), rp = $("drip");
    if (cu && cu.a > 0) { const x = tx + s * cu.x, y = ty + s * cu.y; cg.setAttribute("opacity", cu.a); cg.setAttribute("transform", "translate(" + x + "," + y + ")");
      if (cu.rip > 0 && cu.rip < 1) { rp.setAttribute("cx", x); rp.setAttribute("cy", y); rp.setAttribute("r", 6 + 24 * ease(cu.rip)); rp.setAttribute("stroke-opacity", 1 - cu.rip); } else rp.setAttribute("stroke-opacity", 0); }
    else { cg.setAttribute("opacity", 0); rp.setAttribute("stroke-opacity", 0); }
  };
})();`;
const ovInstall = () => p.evaluate(OVERLAY);

async function load(url) {
  await p.goto(url, { waitUntil: "networkidle" });
  for (const nm of [/i understand/i, /essential only/i]) { const b = p.getByRole("button", { name: nm }); if (await b.count()) await b.first().click({ timeout: 1500 }).catch(() => {}); }
  await p.addStyleTag({ content: "*{animation-play-state:paused !important;transition:none !important;scroll-behavior:auto !important}" });
  await p.waitForTimeout(1500);
  // walk the page once so lazy sections and charts are rendered, then return to the top
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < Math.min(h, 6000); y += 500) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(250); }
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(600);
  await ovInstall();
}
// Smallest element containing every text (optionally above ymax); returns its rect in untransformed document coordinates.
const findRect = (texts, { ymax = 1e9, maxH = 1e9, maxW = 1e9, pick = 0, last = false } = {}) => p.evaluate(({ texts, ymax, maxH, maxW, pick, last }) => {
  const body = document.body, save = body.style.transform; body.style.transform = "none";
  const all = [...document.querySelectorAll("body *")].filter((e) => !e.closest("#demo-ov"));
  const leaf = (t) => t.startsWith("sel:") ? document.querySelector(t.slice(4)) : all.filter((e) => e.textContent.trim().length < 160 && e.textContent.includes(t) && e.getBoundingClientRect().top < ymax && e.getBoundingClientRect().width > 0)
    .sort((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return last ? rb.top - ra.top || ra.width * ra.height - rb.width * rb.height : ra.width * ra.height - rb.width * rb.height; })[0];
  const els = texts.map(leaf); let out = null;
  if (els.every(Boolean)) { let a = els[0]; while (a && !els.every((e) => a.contains(e))) a = a.parentElement;
    if (a) { for (let i = 0; i < pick && a.parentElement; i++) a = a.parentElement; const r = a.getBoundingClientRect(); out = { x: r.x + scrollX, y: r.y + scrollY, w: Math.min(r.width, maxW), h: Math.min(r.height, maxH) }; } }
  body.style.transform = save; return out; }, { texts, ymax, maxH, maxW, pick, last });
const inputRect = (sel) => p.evaluate((sel) => { const body = document.body, save = body.style.transform; body.style.transform = "none";
  const e = document.querySelector(sel), r = e && e.getBoundingClientRect(); body.style.transform = save; return r && { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height }; }, sel);

// camera + overlay timeline
const sine = (t) => { t = clamp(t); return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; }; // easeInOutCubic camera
const expo = (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * clamp(t)));
const back = (t) => { t = clamp(t); const k = 0.55; return 1 + (k + 1) * (t - 1) ** 3 + k * (t - 1) ** 2; };
const camFor = (r, fill = 0.7) => { if (!r) return { cx: 640, cy: 384, s: 1 };
  const s = Math.max(1, Math.min(2.4, (VW * fill) / r.w, (VH * 0.58) / r.h));
  const cx = Math.max(640 / s, Math.min(VW - 640 / s, r.x + r.w / 2)), cy = Math.max(384 / s, r.y + r.h / 2 + (384 - 320) / s); return { cx, cy, s }; };
const lerpCam = (a, b, t) => ({ cx: a.cx + (b.cx - a.cx) * t, cy: a.cy + (b.cy - a.cy) * t, s: Math.exp(Math.log(a.s) + (Math.log(b.s) - Math.log(a.s)) * t) });
const ease3 = (t) => t * t * (3 - 2 * t);
const R2 = (v) => Math.round(v * 1000) / 1000;
let cam = { cx: 640, cy: 384, s: 1 }, cur = null, prevOv = null, last = null, lastKey = null; const stepLog = [];
async function runSteps(steps) {
  const files = []; cam = { cx: 640, cy: 384, s: 1 }; prevOv = null; cur = { x: 880, y: 330, a: 0 };
  let curHold = { ...cur };
  for (const st of steps) {
    const rect = st.find ? await st.find() : null, to = camFor(rect, st.fill), a = cam;
    const dist = Math.max(Math.abs(to.cx - a.cx), Math.abs(to.cy - a.cy)) * Math.max(a.s, to.s);
    const sec = st.fast ? 1 / FPS : Math.min(0.9, Math.max(0.6, 0.6 + dist / 2600, st.move ?? 0));
    const M = Math.round(sec * FPS), Hn = Math.round(st.hold * FPS), total = M + (st.lead ?? 0) + Hn;
    const anchor = st.anchor ? await st.anchor() : rect ? { x: rect.x + rect.w * 0.72, y: rect.y + rect.h * 0.38 } : curHold;
    const curFrom = { x: curHold.x, y: curHold.y };
    for (let f = 0; f < total; f++) {
      if (st.actions) for (const ac of st.actions) if (f === M + ac.at) { await ac.fn(); lastKey = null; }
      const t = sine((f + 1) / M), c = lerpCam(a, to, t);
      const out = prevOv ? 1 - ease3(clamp(f / 15)) : 0;
      let ring = null, spot = null, call = null;
      if (rect) { const arr = f - (M - 2), tc = (f - (M + 2)) / 24;
        spot = { rect, a: expo(clamp((f - (M - 8)) / 24)) }; ring = { rect, p: expo(arr / 22), a: 1 };
        call = { text: st.text, a: expo(tc * 1.5), sp: back(tc), lp: expo((f - M) / 20) }; }
      let sp = spot, rg = ring, cl = call;
      if (prevOv && out > 0) { if (!sp || sp.a < 0.01) sp = { rect: prevOv.rect, a: prevOv.spotA * out }; if (!rg || rg.p < 0.01) rg = { rect: prevOv.rect, p: 1, a: out }; if (!cl || cl.a < 0.01) cl = { text: prevOv.text, a: out, sp: 1, lp: 1 }; }
      const ct = sine((f + 1) / M), cx = curFrom.x + (anchor.x - curFrom.x) * ct, cy = curFrom.y + (anchor.y - curFrom.y) * ct;
      const rip = st.click != null ? (f - (M + st.click)) / 26 : -1;
      const ca = prevOv === null && cur.a === 0 ? clamp(f / 14) : 1;
      const state = { cam: { cx: R2(c.cx), cy: R2(c.cy), s: R2(c.s) }, spot: sp && { rect: sp.rect, a: R2(sp.a) }, ring: rg && { rect: rg.rect, p: R2(rg.p), a: R2(rg.a) },
        call: cl && { text: cl.text, a: R2(cl.a), sp: R2(cl.sp), lp: R2(cl.lp) }, cur: { x: R2(cx), y: R2(cy), a: R2(ca), rip: R2(rip) } };
      const key = JSON.stringify(state);
      if (key !== lastKey) { await p.evaluate((s) => window.__r(s), state); if (st.settle && f === M + st.settleAt) await p.waitForTimeout(st.settle);
        last = join(work, "pages", `p${String(pn++).padStart(5, "0")}.jpg`); await p.screenshot({ path: last, type: "jpeg", quality: 92 }); lastKey = key; stepLog.push([c.cx, c.cy, c.s]); }
      files.push(last);
    }
    cam = to; curHold = { x: anchor.x, y: anchor.y }; cur.a = 1;
    prevOv = rect ? { rect, text: st.text, spotA: 1, callA: 1 } : null;
  }
  return files;
}

const T = (texts, o) => () => findRect(texts, o);
const SEARCH = 'input[placeholder="Search stock..."]';
const segFiles = []; const cacheF = join(work, "segfiles.json");
const PROBE = process.env.PROBE;
const probe = async (name, finders) => { for (const [k, f] of Object.entries(finders)) console.log(name, k, JSON.stringify(await f())); };
if (fs.existsSync(cacheF) && !PROBE && process.env.REDO === "ipo") { // re-capture only the IPO segment
  segFiles.push(...JSON.parse(fs.readFileSync(cacheF))); pn = 100000; await load(SEGS[3].url);
  const ipo = { stats: T(["Average subscription", "awaiting listing"]), demand: T(["Heaviest demand"], { pick: 1 }) };
  segFiles[3] = await runSteps([{ fast: true, hold: 0.15 },
    { find: ipo.stats, text: "Average subscription across live issues", hold: 1.2 },
    { find: ipo.demand, text: "Subscription multiples for the most demanded issues", hold: 1.1 }]);
  fs.writeFileSync(cacheF, JSON.stringify(segFiles));
} else if (fs.existsSync(cacheF) && !PROBE) segFiles.push(...JSON.parse(fs.readFileSync(cacheF))); else {
  await load(SEGS[0].url);
  const home = { hero: T(["Nifty 50, the main index", "1-year low"]), cards: T(["Nifty Bank", "Nifty Midcap 100"], { ymax: 760, maxW: 640 }) };
  if (PROBE) await probe("home", home);
  else segFiles.push(await runSteps([{ fast: true, hold: 0.15 },
    { find: home.hero, text: "Nifty 50: level, change today and 1-year range", hold: 1.2, fill: 0.5 }]));
  await load(SEGS[1].url);
  const stock = { header: T(["Market cap (company size)", "P/E (price"], { pick: 2, maxW: 700 }), chart: T(["Price history", "Dashed lines are 20"], { last: true, pick: 3 }), range: T(["Where the price sits", "Each bar runs"], { last: true }) };
  if (PROBE) await probe("stock", { h1: T(["Market cap (company size)", "P/E (price"], { pick: 1 }), h2: T(["Market cap (company size)", "P/E (price"], { pick: 2 }), h3: T(["Market cap (company size)", "P/E (price"], { pick: 3 }), h4: T(["Market cap (company size)", "P/E (price"], { pick: 4 }), c1: T(["Price history", "Dashed lines are 20"], { last: true, pick: 1 }), c2: T(["Price history", "Dashed lines are 20"], { last: true, pick: 2 }), c3: T(["Price history", "Dashed lines are 20"], { last: true, pick: 3 }), c4: T(["Price history", "Dashed lines are 20"], { last: true, pick: 4 }) });
  else segFiles.push(await runSteps([{ fast: true, hold: 0.15 },
    { find: stock.header, text: "Market cap and P/E, each with a plain-language label", hold: 1.1 },
    { find: stock.chart, text: "20- and 50-day averages; results dates marked", hold: 1.1 },
    { find: stock.range, text: "Where today's price sits in its 52-week range", hold: 1.1 }]));
  await load(SEGS[2].url);
  const scr = { filters: T(["sel:" + SEARCH], { pick: 3, maxW: 830 }), search: () => inputRect(SEARCH), results: T(["matching criteria", "Action"], { maxH: 400, maxW: 820 }) };
  if (PROBE) await probe("screener", { f2: T(["sel:" + SEARCH], { pick: 2 }), f3: T(["sel:" + SEARCH], { pick: 3 }), f4: T(["sel:" + SEARCH], { pick: 4 }), f5: T(["sel:" + SEARCH], { pick: 5 }), f6: T(["sel:" + SEARCH], { pick: 6 }) });
  else {
    const type = (ch) => async () => { await p.focus(SEARCH); await p.keyboard.type(ch, { delay: 0 }); await p.waitForTimeout(450); };
    segFiles.push(await runSteps([{ fast: true, hold: 0.15 },
      { find: scr.filters, text: "Filter 2,000+ stocks by sector, P/E and more", hold: 1.7, lead: 0, fill: 0.62,
        anchor: async () => { const r = await scr.search(); return { x: r.x + r.w * 0.2, y: r.y + r.h / 2 }; }, click: 8,
        actions: [{ at: 14, fn: type("b") }, { at: 20, fn: type("a") }, { at: 26, fn: type("n") }, { at: 32, fn: type("k") }] },
      { find: scr.results, text: "The list updates as you type", hold: 1.1 }]));
  }
  if (!PROBE) {
    await load(SEGS[3].url);
    const ipo = { stats: T(["Average subscription", "awaiting listing"]), demand: T(["Heaviest demand"], { pick: 1 }) };
    segFiles.push(await runSteps([{ fast: true, hold: 0.15 },
      { find: ipo.stats, text: "Average subscription across live issues", hold: 1.2 },
      { find: ipo.demand, text: "Subscription multiples for the most demanded issues", hold: 1.1 }]));
  } else { await load(SEGS[3].url); await probe("ipo", { stats: T(["Average subscription", "awaiting listing"]), d1: T(["Heaviest demand"], { pick: 1 }), d2: T(["Heaviest demand"], { pick: 2 }), d3: T(["Heaviest demand"], { pick: 3 }) }); }
  fs.writeFileSync(join(work, "steplog.json"), JSON.stringify(stepLog)); if (!PROBE) fs.writeFileSync(cacheF, JSON.stringify(segFiles));
}
await browser.close();
if (PROBE || process.env.CAPTURE_ONLY) process.exit(0);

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
  const t = titles[si], inT = expo(i / 24), outT = ease3(clamp((i - (N - 15)) / 15)), a = inT * (1 - outT), dy = 24 * (1 - inT) + 18 * outT;
  const comp = [{ input: await pageRaw(segFiles[si][i]), raw: { width: PW, height: PH, channels: 4 }, left: WIN_X, top: WIN_Y }];
  if (a > 0.003) { const d = Buffer.from(t.data); for (let k = 3; k < d.length; k += 4) d[k] = Math.round(d[k] * a);
    comp.push({ input: d, raw: { width: t.w, height: t.h, channels: 4 }, left: 160, top: Math.round(1080 + dy) }); }
  comp.push({ input: progressSvg(si, (i + 1) / N), left: 0, top: 1125 });
  return sharp(bgs[si], R3).composite(comp).removeAlpha().raw().toBuffer();
}
async function zoomed(buf, s) { if (s === 1) return buf; const w = Math.round(W * s), h = Math.round(H * s);
  return sharp(buf, R3).resize(w, h).extract({ left: Math.floor((w - W) / 2), top: Math.floor((h - H) / 2), width: W, height: H }).raw().toBuffer(); }
const BGC = { r: flat[0], g: flat[1], b: flat[2] };
async function shiftX(buf, dx) { dx = Math.round(dx); if (!dx) return buf;
  const out = Buffer.alloc(buf.length); for (let k = 0; k < out.length; k += 3) { out[k] = BGC.r; out[k + 1] = BGC.g; out[k + 2] = BGC.b; }
  for (let y = 0; y < H; y++) { const row = y * W * 3, from = Math.max(-dx, 0), to = Math.max(dx, 0), len = W - Math.abs(dx); buf.copy(out, row + to * 3, row + from * 3, row + (from + len) * 3); }
  return out; }
async function fade(base, top, a) { // top over base at opacity a
  if (a <= 0) return base; if (a >= 1) return top;
  const out = Buffer.allocUnsafe(base.length);
  for (let k = 0; k < out.length; k++) out[k] = base[k] + (top[k] - base[k]) * a;
  return out; }
async function layerOn(base, items) { // items: {spr, a, dx, dy, s}
  const comp = [];
  for (const it of items) { if (it.a <= 0.004) continue; let { data, w, h, left, top } = it.spr;
    if (it.s && it.s !== 1) { const nw = Math.round(w * it.s), nh = Math.round(h * it.s); data = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).resize(nw, nh).raw().toBuffer(); left += Math.round((w - nw) / 2); top += Math.round((h - nh) / 2); w = nw; h = nh; }
    const d = Buffer.from(data); for (let k = 3; k < d.length; k += 4) d[k] = Math.round(d[k] * it.a);
    comp.push({ input: d, raw: { width: w, height: h, channels: 4 }, left: left + Math.round(it.dx || 0), top: top + Math.round(it.dy || 0) }); }
  return comp.length ? sharp(base, R3).composite(comp).removeAlpha().raw().toBuffer() : base; }
const introFrame = (f) => { const t = f / FPS, n = introSp.length, items = [];
  const pm = expo(t / 0.35); items.push({ spr: introSp[0], a: pm, s: 0.85 + 0.15 * pm });
  const pw = expo((t - 0.08) / 0.35); items.push({ spr: introSp[1], a: pw, dx: (1 - pw) * 24 });
  for (let i = 2; i < n - 1; i++) { const p = expo((t - 0.28 - (i - 2) * 0.04) / 0.3); items.push({ spr: introSp[i], a: p, dy: (1 - p) * 12 }); }
  items.push({ spr: introSp[n - 1], a: expo((t - 0.72) / 0.3) }); return layerOn(flat, items); };
const outroFrame = (f) => { const t = f / FPS; return layerOn(flat, outroSp.map((spr, i) => { const p = expo((t - i * 0.14) / 0.4); return { spr, a: p, dy: (1 - p) * 14 }; })); };
let fn = 0; const emit = async (buf) => { await sharp(buf, R3).jpeg({ quality: 93, chromaSubsampling: "4:4:4" }).toFile(join(work, "out", `c${String(fn++).padStart(5, "0")}.jpg`)); };
const repeat = async (buf, n) => { for (let i = 0; i < n; i++) await emit(buf); };

// No dissolves between two pieces of content: lossy animated WebP keeps "close enough" pixels from the previous canvas, so a
// semi-transparent overlay of old content on new content leaves ghosts. Every transition is sequential, or opaque over flat navy.
const WIN = { x: WIN_X, y: 56, w: PW, h: 1004 };
const fadeToFlat = (buf, a) => fade(flat, buf, a);                       // content over flat navy only
async function slideIn(oldBuf, newBuf, t) { // new window slides in from the right (opaque); old slides left and fades over flat navy
  const e = expo(t), base = await fadeToFlat(await shiftX(oldBuf, Math.round(-160 * ease(t))), 1 - ease(t)), dx = Math.round(160 * (1 - e));
  const out = Buffer.from(base);
  for (let y = WIN.y; y < WIN.y + WIN.h; y++) { const from = WIN.x, len = Math.min(WIN.w, W - (WIN.x + dx)); if (len > 0) newBuf.copy(out, (y * W + WIN.x + dx) * 3, (y * W + from) * 3, (y * W + from + len) * 3); }
  for (let y = 1115; y < 1145; y++) newBuf.copy(out, y * W * 3, y * W * 3, (y + 1) * W * 3); // new progress bar row, opaque
  return out; }
const introOut = (f) => { const t = f / 12, n = introSp.length, items = [{ spr: introSp[0], a: 1 - ease(t), dy: -12 * ease(t) }, { spr: introSp[1], a: 1 - ease(t), dy: -12 * ease(t) }];
  for (let i = 2; i < n; i++) items.push({ spr: introSp[i], a: 1 - ease(t), dy: -12 * ease(t) }); return layerOn(flat, items); };

let introLast = flat; const INTRO_F = 64;
for (let f = 0; f < INTRO_F; f++) { introLast = await introFrame(f); await emit(introLast); }
introLast = await introFrame(INTRO_F + 40);            // fully revealed
for (let f = 1; f <= 12; f++) await emit(await introOut(f));       // intro text leaves completely
await repeat(flat, 3);
const first = await segFrame(0, 0, segFiles[0].length);
for (let k = 1; k <= 18; k++) { const t = expo(k / 18); await emit(await fadeToFlat(await shiftX(first, Math.round(30 * (1 - t))), t)); } // window enters over flat navy
let lastFrame;
for (let si = 0; si < 4; si++) { const N = segFiles[si].length;
  if (si > 0) { const nextFirst = await segFrame(si, 0, N); for (let k = 1; k <= 21; k++) await emit(await slideIn(lastFrame, nextFirst, k / 21)); }
  for (let i = 0; i < N; i++) { lastFrame = await segFrame(si, i, N); await emit(lastFrame); } }
for (let k = 1; k <= 14; k++) { const t = ease(k / 14); await emit(await fadeToFlat(await shiftX(lastFrame, Math.round(-60 * t)), 1 - t)); } // window leaves completely
await repeat(flat, 4);
let outroLast = flat; for (let g = 0; g < 96; g++) { outroLast = g < 60 ? await outroFrame(g) : outroLast; await emit(outroLast); }
for (let k = 1; k <= 12; k++) { const t = ease(k / 12); await emit(await layerOn(flat, outroSp.map((spr) => ({ spr, a: 1 - t, dy: -12 * t })))); }
await repeat(flat, 6);                                  // loop point: flat navy, identical to intro frame 0
console.log("frames", fn);
