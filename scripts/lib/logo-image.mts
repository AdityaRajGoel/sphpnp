// Fetching and image work shared by scripts/host-company-logos.mts (plain downloads) and
// scripts/capture-header-logos.mts (a real browser, for sites that block plain requests or draw
// their logo with JavaScript). Every request and redirect hop must resolve to a public address;
// sizes and times are capped; only pixels re-encoded here are ever served.

import { lookup } from "node:dns/promises";
import sharp from "sharp";
import { alternateHost, isPrivateAddress, largestBitmapInIco, largestPngInIco } from "./company-logos.mjs";
import { assessLogo, isGenericIcon } from "./logo-quality.mjs";

export const MAX_HTML_BYTES = 1_500_000;
export const MAX_IMAGE_BYTES = 2_000_000;
const MAX_REDIRECTS = 4;
const OUT_PX = 128;
const INNER_PX = 116;
const DARK_TILE = { r: 31, g: 41, b: 55, alpha: 1 };
const TIMEOUT_MS = 15_000;
export const USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

async function assertPublic(url: URL): Promise<void> {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("not http(s)");
  if (url.port && url.port !== "80" && url.port !== "443") throw new Error("non-standard port");
  const addresses = await lookup(url.hostname, { all: true });
  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) throw new Error("private address");
}

/** The body up to maxBytes; past it, an error, or with `truncate` just the first maxBytes (a homepage's head is enough). */
async function readCapped(res: Response, maxBytes: number, truncate = false): Promise<Buffer> {
  if (!truncate && Number(res.headers.get("content-length") ?? 0) > maxBytes) throw new Error("too large");
  const reader = res.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      if (!truncate) throw new Error("too large");
      chunks.push(value.subarray(0, value.byteLength - (total - maxBytes)));
      break;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/** TLS failures a browser would repair (missing intermediate certificate) or a site never fixed. */
const CERT_ERROR = /UNABLE_TO_VERIFY_LEAF_SIGNATURE|UNABLE_TO_GET_ISSUER_CERT|CERT_HAS_EXPIRED|SELF_SIGNED|ERR_TLS_CERT|DEPTH_ZERO/;

/**
 * GET with every redirect hop checked against private addresses. An https address whose
 * certificate chain Node cannot verify is retried once over http: only re-encoded pixels are
 * ever kept from these sites, so the weaker transport costs nothing we serve.
 */
export async function safeGet(start: string, maxBytes: number, accept: string, truncate = false): Promise<{ body: Buffer; url: string; type: string }> {
  try {
    return await safeGetOnce(start, maxBytes, accept, truncate);
  } catch (e) {
    const code = String((e as { cause?: { code?: string } }).cause?.code ?? "");
    if (!start.startsWith("https:") || !CERT_ERROR.test(code)) throw e;
    return safeGetOnce(start.replace(/^https:/, "http:"), maxBytes, accept, truncate);
  }
}

async function safeGetOnce(start: string, maxBytes: number, accept: string, truncate: boolean): Promise<{ body: Buffer; url: string; type: string }> {
  let url = new URL(start);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublic(url);
    const res = await fetch(url, { redirect: "manual", headers: { "User-Agent": USER_AGENT, Accept: accept }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get("location");
      await res.body?.cancel();
      if (!next) throw new Error(`redirect ${res.status} without location`);
      url = new URL(next, url);
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel();
      throw new Error(`HTTP ${res.status}`);
    }
    return { body: await readCapped(res, maxBytes, truncate), url: url.href, type: res.headers.get("content-type") ?? "" };
  }
  throw new Error("too many redirects");
}

/** The homepage; on a certificate, DNS or connection failure, the same site with "www." toggled. */
export async function getHomepage(website: string): Promise<{ body: Buffer; url: string }> {
  try {
    return await safeGet(website, MAX_HTML_BYTES, "text/html,application/xhtml+xml", true);
  } catch (e) {
    const other = alternateHost(website);
    if (!other || /^HTTP \d/.test((e as Error).message)) throw e;
    return safeGet(other, MAX_HTML_BYTES, "text/html,application/xhtml+xml", true);
  }
}

// ---------- measuring and drawing ----------

export type Measured = { png: Buffer; vector: boolean; width: number; height: number; box: { left: number; top: number; width: number; height: number }; edges: number; darkShare: number; lightShare: number; top8: number; meanLum: number };

/** Decodes an icon or image to RGBA (vectors drawn at 512px) and measures it; null if it is not an image. */
export async function measure(raw: Buffer, type: string): Promise<Measured | null> {
  const isIco = /icon/i.test(type) || (raw.length > 4 && raw.readUInt16LE(0) === 0 && raw.readUInt16LE(2) === 1);
  const icoPng = isIco ? largestPngInIco(raw) : null;
  const bitmap = isIco && !icoPng ? largestBitmapInIco(raw) : null;
  if (isIco && !icoPng && !bitmap) return null;
  const source = bitmap
    ? sharp(bitmap.data, { raw: { width: bitmap.width, height: bitmap.height, channels: 4 } })
    : sharp((icoPng ?? raw) as Buffer, { density: 300, limitInputPixels: 25_000_000, failOn: "error" });
  const meta = await source.metadata();
  const vector = meta.format === "svg";
  const width = bitmap?.width ?? meta.width ?? 0;
  const height = bitmap?.height ?? meta.height ?? 0;
  if (!width || !height) return null;
  const png = await source.resize(512, 512, { fit: "inside", withoutEnlargement: !vector }).ensureAlpha().png().toBuffer();
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  let dark = 0, light = 0, lumSum = 0;
  const counts = new Map<number, number>();
  const boxDark = [Infinity, Infinity, -1, -1];
  const boxAny = [Infinity, Infinity, -1, -1];
  const grow = (b: number[], x: number, y: number) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); };
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    if (data[i + 3] < 16) continue;
    const x = p % info.width, y = Math.floor(p / info.width);
    const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    grow(boxAny, x, y);
    if (lum > 240) light++;
    else {
      // Brightness of the mark itself: a white background must not make a dark logo look pale.
      lumSum += lum;
      dark++;
      grow(boxDark, x, y);
    }
    const k = ((data[i] >> 5) << 6) | ((data[i + 1] >> 5) << 3) | (data[i + 2] >> 5);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const total = info.width * info.height;
  const visible = dark + light;
  const top = [...counts.values()].sort((a, b) => b - a);
  const top8 = visible ? top.slice(0, 8).reduce((s, v) => s + v, 0) / visible : 0;
  // The mark is its non-white pixels; a white-on-transparent mark is all its visible pixels.
  const b = dark / total >= 0.02 ? boxDark : boxAny;
  const box = b[2] < 0 ? { left: 0, top: 0, width: info.width, height: info.height } : { left: b[0], top: b[1], width: b[2] - b[0] + 1, height: b[3] - b[1] + 1 };
  // Sides where the mark runs into the image's edge: 1-3 means a cut-off or sprite image.
  const edges = b[2] < 0 ? 0 : [b[0] <= 0, b[1] <= 0, b[2] >= info.width - 1, b[3] >= info.height - 1].filter(Boolean).length;
  return { png, vector, width, height, box, edges, darkShare: dark / total, lightShare: light / total, top8, meanLum: dark ? lumSum / dark : 0 };
}

/** The mark cropped to its content, fitted into the tile with padding; white marks get a dark tile. */
export async function draw(m: Measured, needsDark: boolean): Promise<Buffer> {
  const pad = 2;
  const meta = await sharp(m.png).metadata();
  const left = Math.max(0, m.box.left - pad), top = Math.max(0, m.box.top - pad);
  const width = Math.min((meta.width ?? 0) - left, m.box.width + pad * 2), height = Math.min((meta.height ?? 0) - top, m.box.height + pad * 2);
  const mark = await sharp(m.png).extract({ left, top, width, height }).resize(INNER_PX, INNER_PX, { fit: "inside" }).png().toBuffer();
  const markMeta = await sharp(mark).metadata();
  const tile = sharp({ create: { width: OUT_PX, height: OUT_PX, channels: 4, background: needsDark ? DARK_TILE : { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: mark, left: Math.round((OUT_PX - (markMeta.width ?? 0)) / 2), top: Math.round((OUT_PX - (markMeta.height ?? 0)) / 2) }]);
  return tile.webp({ quality: 90, effort: 5 }).toBuffer();
}

/** A usable logo drawn on its tile, with its quality score; or why the image was refused. */
export type Judged = { logo: Buffer; score: number; review: boolean; dark: boolean };

export async function judgeImage(raw: Buffer, type: string): Promise<Judged | { reason: string }> {
  const m = await measure(raw, type);
  if (!m) return { reason: "not an image" };
  const verdict = assessLogo({ vector: m.vector, width: m.width, height: m.height, contentW: m.box.width, contentH: m.box.height, edges: m.edges, darkShare: m.darkShare, lightShare: m.lightShare, top8: m.top8, meanLum: m.meanLum });
  if (!verdict.ok) return { reason: verdict.reason };
  const logo = await draw(m, verdict.needsDark);
  if (isGenericIcon(await dHash(logo), await meanInk(logo))) return { reason: "generic icon" };
  return { logo, score: verdict.score, review: verdict.review, dark: verdict.needsDark };
}

/** Mean colour of an image's non-white pixels, on white; null for an all-white image. */
export async function meanInk(image: Buffer): Promise<[number, number, number] | null> {
  const { data } = await sharp(image).flatten({ background: "#ffffff" }).raw().toBuffer({ resolveWithObject: true });
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < data.length; i += 3) {
    if (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2] > 235) continue;
    r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
  }
  return n ? [r / n, g / n, b / n] : null;
}

/** 64-bit difference hash of an image on white, as hex: near-identical pictures differ in few bits. */
export async function dHash(image: Buffer): Promise<string> {
  const { data } = await sharp(image).flatten({ background: "#ffffff" }).greyscale().resize(9, 8, { fit: "fill" }).raw().toBuffer({ resolveWithObject: true });
  let h = 0n;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) h = (h << 1n) | (data[y * 9 + x] > data[y * 9 + x + 1] ? 1n : 0n);
  return h.toString(16).padStart(16, "0");
}
