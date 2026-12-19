import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { removeFlatBackground } from "../../scripts/lib/logo-background.mjs";

/** A w x h image filled with `bg`, with a `fg` square in the middle and, optionally, a `bg`-coloured dot inside it. */
async function picture(bg: [number, number, number], fg: [number, number, number], holeInside = false): Promise<Buffer> {
  const w = 60, h = 40;
  const data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const inside = x >= 20 && x < 40 && y >= 10 && y < 30;
    const hole = holeInside && x >= 28 && x < 32 && y >= 18 && y < 22;
    const c = inside && !hole ? fg : bg;
    data.set([...c, 255], (y * w + x) * 4);
  }
  return sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}

const alphaAt = async (png: Buffer, x: number, y: number) => {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return data[(y * info.width + x) * 4 + 3];
};

describe("removeFlatBackground", () => {
  it("makes a flat coloured backdrop transparent and keeps the mark", async () => {
    const out = await removeFlatBackground(await picture([130, 20, 90], [255, 255, 255]));
    expect(out).not.toBeNull();
    expect(await alphaAt(out!, 2, 2)).toBe(0);
    expect(await alphaAt(out!, 30, 15)).toBe(255);
  });

  it("keeps backdrop-coloured pixels enclosed by the mark (the counter of an O)", async () => {
    const out = await removeFlatBackground(await picture([255, 255, 255], [0, 60, 160], true));
    expect(await alphaAt(out!, 30, 20)).toBe(255);
  });

  it("returns null when the edge is not one flat colour (a photo)", async () => {
    const w = 40, h = 40, data = Buffer.alloc(w * h * 4);
    for (let i = 0; i < w * h; i++) data.set([(i * 37) % 256, (i * 91) % 256, (i * 53) % 256, 255], i * 4);
    expect(await removeFlatBackground(await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer())).toBeNull();
  });

  it("returns null when the edge is already transparent", async () => {
    const png = await sharp({ create: { width: 30, height: 30, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    expect(await removeFlatBackground(png)).toBeNull();
  });
});
