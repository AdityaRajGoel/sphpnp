// Renders every diagram in light and dark at 2x with the Mac's Chrome and writes WebP files.
// Run from the repo root:  node docs/diagrams/render.mjs [name ...]
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { pathToFileURL } from "node:url";
import { dirname, join, resolve } from "node:path";

const here = dirname(new URL(import.meta.url).pathname);
const outDir = resolve(here, "../images/readme");
const names = process.argv.slice(2);
const all = ["architecture", "nightly-timeline", "ai-assistant", "release-flow"];
const todo = names.length ? names : all;

const browser = await chromium.launch({ channel: "chrome" });

// GitHub social preview (Settings → Social preview): one PNG at exactly 1280x640.
if (todo.includes("social-preview")) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 640 } });
  await page.goto(pathToFileURL(join(here, "social-preview.html")).href);
  await page.waitForSelector("html[data-ready]");
  await page.locator("#d").screenshot({ path: resolve(here, "../images/social-preview.png") });
  console.log("social-preview.png 1280x640");
  await page.close();
}

for (const name of todo.filter((n) => n !== "social-preview")) {
  for (const theme of ["light", "dark"]) {
    const page = await browser.newPage({ viewport: { width: 1000, height: 900 }, deviceScaleFactor: 2 });
    await page.goto(`${pathToFileURL(join(here, `${name}.html`))}?theme=${theme}`);
    await page.waitForSelector("html[data-ready]");
    const png = await page.locator("#d").screenshot();
    const file = join(outDir, `diagram-${name}-${theme}.webp`);
    const info = await sharp(png).webp({ quality: 88, effort: 6 }).toFile(file);
    console.log(file.split("/").slice(-1)[0], info.width + "x" + info.height, Math.round(info.size / 1024) + " KB");
    await page.close();
  }
}
await browser.close();
