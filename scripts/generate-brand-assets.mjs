// Renders every raster copy of the Rajat Finance mark: favicons, the Apple and Android
// icons, the splash logo and the 512px logo search engines show. Run
// scripts/build-logo.mjs first; this reads its SVGs.
//
//   node scripts/generate-brand-assets.mjs

import sharp from "sharp";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Both marks come from scripts/build-logo.mjs: the reeded coin for large sizes, the
// simplified ink disc for favicons, where the reeding would only be noise.
const FULL = await readFile(path.join(ROOT, "src", "assets", "brand", "mark.svg"), "utf8");
const SMALL = await readFile(path.join(ROOT, "src", "assets", "brand", "mark-small.svg"), "utf8");

/** A mark centred on a square of `bg`, inset by `pad` of 64 units for icons platforms crop. */
const onSquare = (svg, bg, pad) => {
  const inner = svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  const s = 64 + pad * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${s} ${s}"><rect x="${-pad}" y="${-pad}" width="${s}" height="${s}" fill="${bg}"/>${inner}</svg>`;
};
const MARK = (pad = 0) => (pad ? onSquare(FULL, "#FFFFFF", pad) : FULL);

const png = (svg, size) => sharp(Buffer.from(svg), { density: 1200 }).resize(size, size).png().toBuffer();

/** A one-image ICO wrapping a PNG, which every current browser reads. */
function ico(pngBuf, size) {
  // ICONDIR (reserved, type 1 = icon, one image), then one 16-byte ICONDIRENTRY.
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header.writeUInt8(size >= 256 ? 0 : size, 6); // width
  header.writeUInt8(size >= 256 ? 0 : size, 7); // height
  header.writeUInt8(0, 8); // palette size
  header.writeUInt8(0, 9); // reserved
  header.writeUInt16LE(1, 10); // colour planes
  header.writeUInt16LE(32, 12); // bits per pixel
  header.writeUInt32LE(pngBuf.length, 14); // image size
  header.writeUInt32LE(22, 18); // image offset
  return Buffer.concat([header, pngBuf]);
}

const out = (rel) => path.join(ROOT, rel);
const jobs = [
  ["public/favicon-16x16.png", SMALL, 16],
  ["public/favicon-32x32.png", SMALL, 32],
  ["public/apple-touch-icon.png", MARK(8), 180],
  ["public/android-chrome-192x192.png", MARK(8), 192],
  ["public/android-chrome-512x512.png", MARK(8), 512],
  ["public/logo.png", MARK(), 512],
  ["src/assets/logo.png", MARK(), 500],
];
for (const [rel, svg, size] of jobs) await writeFile(out(rel), await png(svg, size));

const fav32 = await png(SMALL, 32);
await writeFile(out("public/favicon.ico"), ico(fav32, 32));

for (const [rel, size] of [["src/assets/logo-80.webp", 80], ["src/assets/logo-160.webp", 160], ["src/assets/logo.webp", 500]]) {
  await sharp(Buffer.from(MARK()), { density: 1200 }).resize(size, size).webp({ quality: 92 }).toFile(out(rel));
}
console.log("brand assets written");
