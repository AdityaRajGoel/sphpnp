// Background removal for logos captured from a page: a site's header often paints its logo on a
// coloured band, and the capture keeps the band. When the image's edge is one flat colour, that
// colour is flood-filled to transparent from the edge inwards, so the same colour inside the mark
// (the counter of an "O", a white letter on a white shield) is kept. Not for photos: an edge that
// is not one colour is left alone.

import sharp from "sharp";

/** RGB distance within which a pixel counts as the backdrop colour. */
const NEAR = 28;
/** Share of the opaque edge pixels that must be the backdrop colour. */
const FLAT_EDGE = 0.9;

const dist = (d, i, c) => Math.hypot(d[i] - c[0], d[i + 1] - c[1], d[i + 2] - c[2]);

/**
 * @param {Buffer} image any image sharp reads
 * @returns {Promise<Buffer | null>} a PNG with the backdrop made transparent, or null when the edge is not one flat colour
 */
export async function removeFlatBackground(image) {
  const { data, info } = await sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const edge = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) edge.push(y * w, y * w + w - 1);
  const opaque = edge.filter((p) => data[p * 4 + 3] > 200);
  if (opaque.length < edge.length * 0.5) return null;
  // The backdrop is the edge's median colour; it must cover nearly all of the edge.
  const median = [0, 1, 2].map((ch) => opaque.map((p) => data[p * 4 + ch]).sort((a, b) => a - b)[Math.floor(opaque.length / 2)]);
  const flat = opaque.filter((p) => dist(data, p * 4, median) <= NEAR).length;
  if (flat < opaque.length * FLAT_EDGE) return null;

  const seen = new Uint8Array(w * h);
  const queue = opaque.filter((p) => dist(data, p * 4, median) <= NEAR);
  queue.forEach((p) => { seen[p] = 1; });
  while (queue.length) {
    const p = queue.pop();
    // Fade the alpha with the distance so anti-aliased edges stay smooth.
    const d = dist(data, p * 4, median);
    data[p * 4 + 3] = Math.min(data[p * 4 + 3], Math.round(Math.max(0, (d - NEAR / 2) / (NEAR / 2)) * 255));
    const x = p % w, y = (p - x) / w;
    for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
      if (q < 0 || seen[q]) continue;
      seen[q] = 1;
      if (dist(data, q * 4, median) <= NEAR) queue.push(q);
    }
  }
  return sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}
