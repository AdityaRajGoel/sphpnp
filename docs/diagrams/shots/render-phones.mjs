// Captures four phone views (390x844) of the live site and composes the README phone image (light + dark WebP).
// Run from the repo root:  node docs/diagrams/shots/render-phones.mjs
import sharp from "sharp";
import { chromium } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { dirname, join, resolve } from "node:path";
import fs from "node:fs";
import os from "node:os";
import { openSite, load } from "./lib.mjs";

const here = dirname(new URL(import.meta.url).pathname);
const outDir = resolve(here, "../../images/readme");
const ITEMS = [
  { path: "/", label: "Markets at a glance" },
  { path: "/stock/RELIANCE", label: "A stock, in plain words" },
  { path: "/screener", label: "Screener filters" },
  { path: "/bulk-block-deals", label: "Bulk and block deals" },
];
const work = fs.mkdtempSync(join(os.tmpdir(), "phones-"));
const out = await chromium.launch({ channel: "chrome" });
for (const theme of ["light", "dark"]) {
  const { browser, page } = await openSite({ width: 390, height: 844, dpr: 2, mobile: true, theme });
  const items = [];
  for (const [i, it] of ITEMS.entries()) {
    await load(page, "https://www.sphpnp.com" + it.path);
    const bar = await page.evaluate(() => [...document.querySelectorAll("body *")].some((e) => getComputedStyle(e).position === "fixed" && /open free demat account/i.test(e.textContent) && e.getBoundingClientRect().height > 0));
    if (bar) throw new Error("sticky demat bar still present on " + it.path);
    const img = join(work, `${theme}-${i}.png`);
    await page.screenshot({ path: img });
    items.push({ ...it, img: pathToFileURL(img).href });
  }
  await browser.close();
  const p = await out.newPage({ viewport: { width: 1600, height: 940 } });
  await p.addInitScript((s) => { window.__PH = s; }, { theme, items });
  await p.goto(pathToFileURL(join(here, "phones.html")).href);
  await p.waitForSelector("html[data-ready]");
  const shot = await p.locator("#d").screenshot();
  const file = join(outDir, `feature-phones-${theme}.webp`);
  const info = await sharp(shot).webp({ quality: 82, effort: 6 }).toFile(file);
  console.log(file.split("/").pop(), info.width + "x" + info.height, Math.round(info.size / 1024) + " KB");
  await p.close();
}
await out.close();
fs.rmSync(work, { recursive: true, force: true });
