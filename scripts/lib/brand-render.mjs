// Shared pieces for the scripts that draw brand artwork in Chromium: the faces as
// data URIs (so nothing loads over the network), the coin and the wordmark as inline
// SVG, the brand's colours, and a helper that opens one page at a given size.
//
// Everything reads the outlined logo files written by scripts/build-logo.mjs and the
// identity in src/config/brand.ts, so the artwork never drifts from the site.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const { BRAND, BRAND_EMAILS, AP_DISCLOSURE } = await import(path.join(ROOT, "src", "config", "brand.ts"));

export const C = {
  ink: "#14213D",
  paper: "#FFFFFF",
  silver: "#C9CDD2",
  silverLight: "#EEF0F2",
  silverDark: "#8E959E",
  blue: "#1F4FD8",
  gain: "#1B7A4B",
  loss: "#B81E1E",
};

const font = (rel) => `data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, "node_modules", rel)).toString("base64")}`;
const garamond = (w, style = "normal") => font(`@fontsource/eb-garamond/files/eb-garamond-latin-${w}-${style}.woff2`);

export const FONT_CSS = `
@font-face{font-family:"Garamond";src:url(${garamond(400)}) format("woff2");font-weight:400}
@font-face{font-family:"Garamond";src:url(${garamond(500)}) format("woff2");font-weight:500}
@font-face{font-family:"Garamond";src:url(${garamond(600)}) format("woff2");font-weight:600}
@font-face{font-family:"Garamond";src:url(${garamond(400, "italic")}) format("woff2");font-weight:400;font-style:italic}
@font-face{font-family:"Plex";src:url(${font("@fontsource-variable/ibm-plex-sans/files/ibm-plex-sans-latin-wght-normal.woff2")}) format("woff2");font-weight:100 700}
*{margin:0;padding:0;box-sizing:border-box}
html,body{-webkit-font-smoothing:antialiased}
`;

const brandFile = (name) => fs.readFileSync(path.join(ROOT, "src", "assets", "brand", name), "utf8").trim();

/** The full coin, sized by the caller. */
export const coinSvg = (attrs = "") => brandFile("mark.svg").replace("<svg ", `<svg ${attrs} `);
/** The small mark (ink disc, silver R) for sizes under 40px. */
export const smallMarkSvg = (attrs = "") => brandFile("mark-small.svg").replace("<svg ", `<svg ${attrs} `);
/** The wordmark in any colour. */
export const wordmarkSvg = (fill, attrs = "") =>
  brandFile("wordmark.svg").replace("<svg ", `<svg ${attrs} `).replace(/fill="#14213D"/, `fill="${fill}"`);

/** The coin's parts, separately, for animation. */
export function coinParts() {
  const svg = brandFile("mark.svg");
  const ticks = svg.match(/<path d="(M[^"]+)" stroke=/)[1];
  const r = [...svg.matchAll(/<path d="([^"]+)" fill="#14213D"\/>/g)].pop()[1];
  const segments = ticks.split("M").filter(Boolean).map((s) => `M${s}`);
  return { ticks: segments, r };
}

/** The AP line every piece of printed or shared material carries. */
export const AP_LINE = `${BRAND.name} is an Authorised Person of ${AP_DISCLOSURE.brokerName}`;
export const AP_NUMBERS = AP_DISCLOSURE.apRegistrations.map((r) => `${r.label} ${r.number}`).join("   ");

const EXECUTABLE = process.env.CHROME_PATH || (fs.existsSync("/opt/pw-browsers/chromium-1243/chrome-linux64/chrome") ? "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome" : undefined);

/** Opens one Chromium for the whole run. */
export async function openBrowser() {
  return chromium.launch({ executablePath: EXECUTABLE, args: ["--no-sandbox", "--font-render-hinting=none"] });
}

/** A page at an exact pixel size holding `html`, ready once the faces have loaded. */
export async function pageWith(browser, html, width, height, scale = 1) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  return page;
}

export const outDir = (...parts) => {
  const dir = path.join(ROOT, ...parts);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};
