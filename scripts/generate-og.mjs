/**
 * The link previews: the 1200x630 images WhatsApp, LinkedIn, X and Facebook show
 * when a page of www.sphpnp.com is shared. One for the site, one for each section a
 * visitor is likely to share.
 *
 *   node scripts/generate-og.mjs
 *
 * Set like the site: white paper, the headline in EB Garamond, one ink field, and the
 * coin struck across the seam between them. No illustration and no stock imagery:
 * the type and the mark carry it. Each image carries the AP line, as the site does.
 *
 * JPEG on purpose (several unfurlers still reject WebP and AVIF), kept well under
 * WhatsApp's ~300 KB limit. Filenames are versioned: platforms cache previews by URL,
 * so a new file is the only reliable way to make them fetch new artwork.
 */
import path from "node:path";
import sharp from "sharp";
import { AP_LINE, C, FONT_CSS, ROOT, coinSvg, openBrowser, outDir, pageWith, wordmarkSvg } from "./lib/brand-render.mjs";

const W = 1200;
const H = 630;
export const OG_VERSION = "2026-11";

/** Keep the headlines to two lines; the script shrinks the type until they fit. */
export const OG_PAGES = [
  { slug: "site", file: `og-rajat-finance-${OG_VERSION}.jpg`, title: "The market, read plainly", sub: "IPOs, indices, a stock screener and research, from Palika Bazaar, Panipat." },
  { slug: "ipo", title: "Every IPO, in one place", sub: "Open, upcoming and listed issues with dates, price bands, subscription and grey-market premium." },
  { slug: "indices", title: "Every index, read in full", sub: "The Nifty, the Sensex and the sector indices, each with a year of closes." },
  { slug: "screener", title: "Screen 500 NSE stocks", sub: "Filter by valuation, growth, returns and the numbers you choose." },
  { slug: "calculators", title: "Work out the numbers first", sub: "SIP, lumpsum, margin, brokerage, capital gains and income tax calculators." },
  { slug: "open-account", title: "Open your demat account", sub: "Start the form online and finish it with us at Palika Bazaar, Panipat." },
  { slug: "contact", title: "Palika Bazaar, Panipat", sub: "Shakuntala Complex. Call +91 94164 00314 or write to rajat@sphpnp.com." },
];

const html = ({ title, sub }) => `<!doctype html><html><head><meta charset="utf-8"><style>${FONT_CSS}
  body{width:${W}px;height:${H}px;overflow:hidden;background:${C.paper};color:${C.ink};font-family:"Plex",sans-serif;position:relative}
  .field{position:absolute;top:0;right:0;width:400px;height:100%;background:${C.ink}}
  .coin{position:absolute;left:${800 - 170}px;top:${H / 2 - 170}px;width:340px;height:340px}
  .copy{position:absolute;left:72px;top:64px;bottom:56px;width:520px;display:flex;flex-direction:column}
  .word{height:30px;width:auto;display:block}
  h1{margin-top:auto;font-family:"Garamond",serif;font-weight:500;font-size:92px;line-height:.98;letter-spacing:-.012em}
  p{margin-top:22px;font-size:25px;line-height:1.36;color:#2B3650;max-width:30ch}
  footer{margin-top:auto;padding-top:28px}
  .url{font-size:24px;font-weight:600}
  .ap{margin-top:6px;font-size:15px;color:#49536A;white-space:nowrap}
</style></head><body>
  <div class="field"></div>
  <div class="copy">
    ${wordmarkSvg(C.ink, 'class="word" preserveAspectRatio="xMinYMid meet"')}
    <h1>${title}</h1>
    <p>${sub.replace(/\+91 (\d{5}) (\d{5})/g, "+91&nbsp;$1&nbsp;$2")}</p>
    <footer><div class="url">sphpnp.com</div><div class="ap">${AP_LINE}</div></footer>
  </div>
  ${coinSvg('class="coin"')}
</body></html>`;

/** Shrinks the headline until it sits in two lines. */
async function fitHeadline(page) {
  await page.evaluate(() => {
    const h = document.querySelector("h1");
    let size = 92;
    while (size > 56) {
      h.style.fontSize = `${size}px`;
      const lines = Math.round(h.getBoundingClientRect().height / (size * 0.98));
      if (lines <= 2) break;
      size -= 2;
    }
  });
}

const browser = await openBrowser();
const dir = outDir("public", "og");
for (const og of OG_PAGES) {
  const page = await pageWith(browser, html(og), W, H);
  await fitHeadline(page);
  const png = await page.screenshot({ type: "png" });
  await page.close();
  const out = og.file ? path.join(ROOT, "public", og.file) : path.join(dir, `${og.slug}-${OG_VERSION}.jpg`);
  const info = await sharp(png).jpeg({ quality: 86, mozjpeg: true }).toFile(out);
  console.log(`${path.relative(ROOT, out)}  ${(info.size / 1024).toFixed(0)} KB`);
}
await browser.close();
