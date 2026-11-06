/**
 * The brand kit: everything Rajat Finance needs off the website, drawn from the same
 * logo files and the same identity as the site.
 *
 *   node scripts/generate-brand-kit.mjs [social] [motion] [print]   (default: all)
 *
 *   brand-kit/social/  profile pictures and cover images for LinkedIn, X, Facebook,
 *                      YouTube and WhatsApp Business
 *   brand-kit/motion/  the coin being struck, as MP4 (square and vertical) and GIF
 *   brand-kit/print/   a two-page brand sheet and the office visiting card, as PDF
 *
 * Needs ffmpeg on the PATH for the motion files.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import os from "node:os";
import {
  AP_DISCLOSURE, AP_LINE, AP_NUMBERS, BRAND, BRAND_EMAILS, C, FONT_CSS, ROOT,
  coinParts, coinSvg, openBrowser, outDir, pageWith, smallMarkSvg, wordmarkSvg,
} from "./lib/brand-render.mjs";

const want = new Set(process.argv.slice(2));
const run = (k) => want.size === 0 || want.has(k);
const browser = await openBrowser();
const rel = (p) => path.relative(ROOT, p);
const nb = (s) => s.replace(/ /g, "&nbsp;");

// ---- Social --------------------------------------------------------------------------
if (run("social")) {
  const dir = outDir("brand-kit", "social");

  // Profile pictures: platforms crop to a circle, so the coin keeps well inside it.
  for (const [name, ground] of [["profile-ink", C.ink], ["profile-silver", C.silverLight], ["profile-paper", C.paper]]) {
    const html = `<!doctype html><html><head><style>${FONT_CSS}
      body{width:1080px;height:1080px;background:${ground};display:grid;place-items:center}
      svg{width:780px;height:780px}</style></head><body>${coinSvg()}</body></html>`;
    const page = await pageWith(browser, html, 1080, 1080);
    await page.screenshot({ path: path.join(dir, `${name}-1080.png`) });
    await page.close();
    console.log(rel(path.join(dir, `${name}-1080.png`)));
  }

  // Covers. The profile picture sits over the lower left on LinkedIn, X and Facebook,
  // so the left of each cover is left as paper and the type is set against the seam.
  const covers = [
    { name: "cover-linkedin", w: 1584, h: 396, field: 0.27 },
    { name: "cover-x", w: 1500, h: 500, field: 0.3 },
    { name: "cover-facebook", w: 1640, h: 624, field: 0.3 },
    // YouTube shows only the middle 1546x423 on every screen; everything sits inside it.
    { name: "cover-youtube", w: 2560, h: 1440, field: 0.4, safe: { w: 1546, h: 423 } },
  ];
  for (const cv of covers) {
    const seam = Math.round(cv.w * (1 - cv.field));
    const band = cv.safe ? cv.safe.h : cv.h;
    const coin = Math.round(band * 0.78);
    const word = Math.round(band * 0.17);
    const html = `<!doctype html><html><head><style>${FONT_CSS}
      body{width:${cv.w}px;height:${cv.h}px;background:${C.paper};position:relative;overflow:hidden;font-family:"Plex",sans-serif;color:${C.ink}}
      .field{position:absolute;top:0;bottom:0;left:${seam}px;right:0;background:${C.ink}}
      .coin{position:absolute;width:${coin}px;height:${coin}px;left:${seam - coin / 2}px;top:${(cv.h - coin) / 2}px}
      .copy{position:absolute;right:${cv.w - seam + coin / 2 + band * 0.12}px;top:50%;transform:translateY(-50%);text-align:right}
      .copy svg{height:${word}px;width:auto;display:block;margin-left:auto}
      .copy p{margin-top:${Math.round(band * 0.06)}px;font-size:${Math.round(band * 0.068)}px;color:#2B3650}
      .copy small{display:block;margin-top:${Math.round(band * 0.03)}px;font-size:${Math.round(band * 0.042)}px;color:#49536A}
    </style></head><body>
      <div class="field"></div>
      <div class="copy">${wordmarkSvg(C.ink)}<p>${BRAND.tagline}</p><small>sphpnp.com</small></div>
      ${coinSvg('class="coin"')}
    </body></html>`;
    const page = await pageWith(browser, html, cv.w, cv.h);
    const out = path.join(dir, `${cv.name}-${cv.w}x${cv.h}.png`);
    await page.screenshot({ path: out });
    await page.close();
    console.log(rel(out));
  }
}

// ---- Motion --------------------------------------------------------------------------
if (run("motion")) {
  const dir = outDir("brand-kit", "motion");
  const { ticks, r } = coinParts();
  const FPS = 30;
  const SECONDS = 4.4;
  const ease = "cubic-bezier(.23,1,.32,1)";

  // The strike, slower and fuller than the website's splash: the blank lands, the 72
  // grooves are milled round the edge, the ring closes, the R is struck, and the name
  // rises beneath it.
  const sting = (w, h) => {
    const coin = Math.round(Math.min(w, h) * 0.46);
    const word = Math.round(coin * 0.2);
    return `<!doctype html><html><head><style>${FONT_CSS}
      body{width:${w}px;height:${h}px;background:${C.ink};display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:"Plex",sans-serif}
      .coin{width:${coin}px;height:${coin}px;overflow:visible}
      .coin *{transform-box:fill-box;transform-origin:center}
      .disc{animation:land .6s ${ease} both}
      .tick{animation:mill .14s ${ease} both}
      .ring{transform:rotate(-90deg);stroke-dasharray:1.02;stroke-dashoffset:1.02;animation:draw .6s .75s ${ease} forwards}
      .r{animation:strike .5s 1.1s ${ease} both}
      .name{margin-top:${Math.round(coin * 0.2)}px;overflow:hidden;padding-bottom:4px}
      .name svg{display:block;height:${word}px;width:auto;animation:rise .75s 1.55s ${ease} both}
      .line{margin-top:${Math.round(word * 0.55)}px;font-size:${Math.round(word * 0.42)}px;color:${C.silver};letter-spacing:.01em;animation:fade .6s 2.05s ${ease} both}
      @keyframes land{from{opacity:0;transform:scale(.86)}to{opacity:1;transform:none}}
      @keyframes mill{from{opacity:0}to{opacity:1}}
      @keyframes draw{to{stroke-dashoffset:0}}
      @keyframes strike{0%{opacity:0;transform:scale(1.14)}100%{opacity:1;transform:none}}
      @keyframes rise{from{transform:translateY(105%)}to{transform:none}}
      @keyframes fade{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
    </style></head><body>
      <svg class="coin" viewBox="0 0 64 64">
        <circle class="disc" cx="32" cy="32" r="31" fill="${C.silver}"/>
        ${ticks.map((d, i) => `<path class="tick" style="animation-delay:${(0.3 + i * 0.0085).toFixed(4)}s" d="${d}" stroke="${C.silverDark}" stroke-width="0.9"/>`).join("")}
        <circle class="ring" cx="32" cy="32" r="26.6" fill="none" stroke="${C.ink}" stroke-width="1.3" pathLength="1"/>
        <path class="r" d="${r}" fill="${C.ink}"/>
      </svg>
      <div class="name">${wordmarkSvg("#FFFFFF")}</div>
      <div class="line">${BRAND.tagline}</div>
    </body></html>`;
  };

  for (const [name, w, h] of [["coin-strike-square", 1080, 1080], ["coin-strike-vertical", 1080, 1920], ["coin-strike-wide", 1920, 1080]]) {
    const frames = fs.mkdtempSync(path.join(os.tmpdir(), "rf-frames-"));
    const page = await pageWith(browser, sting(w, h), w, h);
    await page.evaluate(() => document.getAnimations().forEach((a) => a.pause()));
    const total = Math.round(FPS * SECONDS);
    for (let f = 0; f < total; f++) {
      const t = (f / FPS) * 1000;
      await page.evaluate((ms) => document.getAnimations().forEach((a) => { a.currentTime = ms; }), t);
      await page.screenshot({ path: path.join(frames, `f${String(f).padStart(4, "0")}.png`) });
    }
    await page.close();
    const mp4 = path.join(dir, `${name}-${w}x${h}.mp4`);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(frames, "f%04d.png"),
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "slow", "-movflags", "+faststart", mp4]);
    console.log(rel(mp4), `${(fs.statSync(mp4).size / 1024).toFixed(0)} KB`);
    if (name === "coin-strike-square") {
      const gif = path.join(dir, "coin-strike-540.gif");
      const filter = "fps=20,scale=540:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=none";
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(frames, "f%04d.png"), "-vf", filter, "-loop", "0", gif]);
      console.log(rel(gif), `${(fs.statSync(gif).size / 1024).toFixed(0)} KB`);
      fs.copyFileSync(path.join(frames, `f${String(total - 1).padStart(4, "0")}.png`), path.join(dir, "coin-strike-last-frame.png"));
    }
    fs.rmSync(frames, { recursive: true, force: true });
  }
  fs.copyFileSync(path.join(ROOT, "public", "brand", "mark-animated.svg"), path.join(dir, "mark-animated.svg"));
}

// ---- Print ---------------------------------------------------------------------------
if (run("print")) {
  const dir = outDir("brand-kit", "print");

  // The visiting card: 85 x 55 mm trimmed, with 3 mm bleed on every side.
  const card = (side) => `<!doctype html><html><head><style>${FONT_CSS}
    @page{size:91mm 61mm;margin:0}
    body{width:91mm;height:61mm;font-family:"Plex",sans-serif;position:relative;overflow:hidden;
         background:${side === "front" ? C.paper : C.ink};color:${side === "front" ? C.ink : "#fff"}}
    .trim{position:absolute;left:3mm;top:3mm;width:85mm;height:55mm}
    .front .coin{position:absolute;left:7mm;top:12mm;width:31mm;height:31mm}
    .front .word{position:absolute;left:43mm;top:20mm;width:36mm;height:auto}
    .front .line{position:absolute;left:43mm;top:29mm;width:36mm;font-size:6.4pt;line-height:1.35;color:#2B3650}
    .back{padding:6mm 6mm 5mm}
    .back .mark{position:absolute;right:6mm;top:6mm;width:9mm;height:9mm}
    .back .addr{font-family:"Garamond",serif;font-weight:500;font-size:10.5pt;line-height:1.2}
    .back .rows{margin-top:3.2mm;font-size:7pt;line-height:1.5}
    .back .ap{position:absolute;left:6mm;right:6mm;bottom:5mm;font-size:5.4pt;line-height:1.45;color:${C.silver}}
  </style></head><body>
    <div class="trim ${side}">
    ${side === "front"
      ? `${coinSvg('class="coin"')}${wordmarkSvg(C.ink, 'class="word"')}<div class="line">${BRAND.tagline.replace(/, (?=from)/, ",<br>")}</div>`
      : `${smallMarkSvg('class="mark"')}
         <div class="addr">${BRAND.address.street}<br>${BRAND.address.locality}, ${BRAND.address.region} ${BRAND.address.postalCode}</div>
         <div class="rows">${BRAND.phones.map((p) => nb(p.display)).join("<br>")}<br>${BRAND_EMAILS[0]}<br>www.sphpnp.com</div>
         <div class="ap">${AP_LINE.replace(/\.?$/, ".")}<br>${AP_NUMBERS.replace(/ {3}/g, "&emsp;")}</div>`}
    </div>
  </body></html>`;
  // A preview of each side, at print resolution.
  for (const side of ["front", "back"]) {
    const page = await pageWith(browser, card(side), 344, 231, 4);
    await page.screenshot({ path: path.join(dir, `visiting-card-${side}.png`) });
    await page.close();
  }
  // The print file: both sides in one PDF, front then back, each one sheet tall.
  const joined = await browser.newPage();
  const sideBody = (side) => card(side).match(/<body>([\s\S]*)<\/body>/)[1];
  const sideCss = card("front").match(/<style>([\s\S]*?)<\/style>/)[1].replace(/body\{[^}]*\}/, "");
  await joined.setContent(`<!doctype html><html><head><style>${sideCss}
    body{margin:0;font-family:"Plex",sans-serif}
    .sheet{width:91mm;height:61mm;position:relative;overflow:hidden;page-break-after:always}
    .sheet.f{background:${C.paper};color:${C.ink}} .sheet.b{background:${C.ink};color:#fff}
  </style></head><body><div class="sheet f">${sideBody("front")}</div><div class="sheet b">${sideBody("back")}</div></body></html>`, { waitUntil: "load" });
  await joined.evaluate(() => document.fonts.ready);
  const cardPdf = path.join(dir, "visiting-card-85x55mm-3mm-bleed.pdf");
  await joined.pdf({ path: cardPdf, width: "91mm", height: "61mm", printBackground: true });
  await joined.close();
  console.log(rel(cardPdf));

  // The brand sheet: two A4 landscape pages a printer, sign-maker or designer can work from.
  const swatch = (name, hex, use, dark = false) =>
    `<div class="sw"><div class="chip" style="background:${hex};${hex === C.paper ? "box-shadow:inset 0 0 0 1px #C9CDD2" : ""}"></div><b>${name}</b><span>${hex}</span><em>${use}</em></div>`;
  const sheet = `<!doctype html><html><head><style>${FONT_CSS}
    @page{size:A4 landscape;margin:0}
    body{font-family:"Plex",sans-serif;color:${C.ink}}
    .pg{width:297mm;height:210mm;padding:16mm 18mm;position:relative;page-break-after:always;overflow:hidden}
    h1{font-family:"Garamond",serif;font-weight:500;font-size:40pt;line-height:1}
    h2{font-family:"Garamond",serif;font-weight:500;font-size:19pt;margin-bottom:4mm}
    p,li{font-size:9.5pt;line-height:1.5}
    .lede{margin-top:4mm;max-width:150mm;font-size:11pt}
    .grid{display:grid;grid-template-columns:repeat(12,1fr);column-gap:6mm;margin-top:12mm}
    .logos{grid-column:span 7;display:grid;grid-template-columns:1fr 1fr;gap:6mm}
    .tile{background:${C.silverLight};height:46mm;display:grid;place-items:center;position:relative}
    .tile.ink{background:${C.ink}}
    .tile small{position:absolute;left:4mm;bottom:3mm;font-size:7.5pt;color:#49536A}
    .tile.ink small{color:${C.silver}}
    .rules{grid-column:span 5}
    .rules li{margin-left:4mm;margin-bottom:2mm}
    .sws{display:grid;grid-template-columns:repeat(4,1fr);gap:6mm;margin-top:6mm}
    .sw{font-size:9pt;line-height:1.4}.sw b{display:block;margin-top:2.5mm}.sw span{display:block;color:#49536A}.sw em{display:block;font-style:normal;margin-top:1mm}
    .chip{height:20mm}
    .type{display:grid;grid-template-columns:1fr 1fr;gap:10mm;margin-top:10mm}
    .gx{font-family:"Garamond",serif;font-weight:500;font-size:34pt;line-height:1.05}
    .px{font-size:15pt;line-height:1.35}
    .foot{position:absolute;left:18mm;right:18mm;bottom:12mm;font-size:8pt;color:#49536A;display:flex;justify-content:space-between}
  </style></head><body>
  <section class="pg">
    <h1>Rajat Finance brand sheet</h1>
    <p class="lede">The mark is a silver coin. Rajat means silver, and the rupee began as a silver coin. Use the files in this kit as they are: they are outlines, so they print the same everywhere.</p>
    <div class="grid">
      <div class="logos">
        <div class="tile">${coinSvg('style="width:30mm;height:30mm"')}<small>The coin, 40 px or 12 mm and larger</small></div>
        <div class="tile">${smallMarkSvg('style="width:16mm;height:16mm"')}<small>The small mark, under 40 px or 12 mm</small></div>
        <div class="tile">${wordmarkSvg(C.ink, 'style="width:62mm;height:auto"')}<small>The wordmark</small></div>
        <div class="tile ink">${wordmarkSvg("#FFFFFF", 'style="width:62mm;height:auto"')}<small>The wordmark on ink</small></div>
      </div>
      <div class="rules">
        <h2>Using the mark</h2>
        <ul>
          <li>Keep clear space around the coin of a quarter of its width on every side.</li>
          <li>Set the coin on paper, silver or ink. Do not set it on photographs or patterns.</li>
          <li>Do not redraw, recolour, stretch, outline, shadow or rotate the mark or the wordmark.</li>
          <li>Below 40 px on screen or 12 mm in print, use the small mark instead of the coin.</li>
          <li>Every printed or shared piece that speaks about broking carries this line: <b>${AP_LINE.replace(/\.?$/, ".")}</b> ${AP_NUMBERS.replace(/ {3}/g, "; ")}.</li>
        </ul>
      </div>
    </div>
    <div class="foot"><span>${BRAND.name}, ${BRAND.address.street}, ${BRAND.address.locality} ${BRAND.address.postalCode}</span><span>Page 1 of 2</span></div>
  </section>
  <section class="pg">
    <h2>Colour</h2>
    <div class="sws">
      ${swatch("Ledger ink", C.ink, "Text, the dark bands, the coin's ring and R")}
      ${swatch("Paper", C.paper, "The ground of every page")}
      ${swatch("Silver", C.silver, "The coin, the second field colour")}
      ${swatch("Silver light", C.silverLight, "Surfaces one step off the paper")}
    </div>
    <div class="sws">
      ${swatch("Silver dark", C.silverDark, "The coin's milled edge")}
      ${swatch("Biro blue", C.blue, "Buttons and links only")}
      ${swatch("Gain green", C.gain, "Rising figures only")}
      ${swatch("Loss red", C.loss, "Falling figures only")}
    </div>
    <h2 style="margin-top:12mm">Type</h2>
    <div class="type">
      <div><div class="gx">EB Garamond</div><p style="margin-top:3mm">Headings and the wordmark, in Medium (500). Set large, with tight leading. Free under the SIL Open Font License.</p></div>
      <div><div class="px">IBM Plex Sans, for text, tables and figures. Its numbers line up in columns: 1,234.50 / 98,765.00</div><p style="margin-top:3mm">Running text at 16 px or more on screen, 9 pt or more in print. Free under the SIL Open Font License.</p></div>
    </div>
    <div class="foot"><span>Files: brand-kit/ in the website repository. Logo source: scripts/build-logo.mjs</span><span>Page 2 of 2</span></div>
  </section>
  </body></html>`;
  const sp = await pageWith(browser, sheet, 1123, 794);
  const sheetPdf = path.join(dir, "brand-sheet-a4.pdf");
  await sp.pdf({ path: sheetPdf, width: "297mm", height: "210mm", printBackground: true });
  await sp.screenshot({ path: path.join(dir, "brand-sheet-page-1.png") });
  await sp.close();
  console.log(rel(sheetPdf));
}

await browser.close();
