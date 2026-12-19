import { afterEach, describe, expect, it, vi } from "vitest";
import {
  faviconServiceUrl, parseWikidataWebsites, wikidataWebsiteQuery,
  alternateHost, iconCandidates, ipoLogoName, ipoWebsite, isDue, isPrivateAddress, largestBitmapInIco, largestPngInIco, matchIposToSymbols, normaliseCompanyName, safeSymbol,
} from "../../scripts/lib/company-logos.mjs";
import { companyInitials, fetchIpoLogoMap, fetchLogoIndex, logoUrl } from "@/components/CompanyLogo";

const DAY = 86_400_000;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** A .ico holding the given entries: width plus either PNG bytes or plain (bitmap) bytes. */
function ico(entries: { width: number; png: boolean; bytes: number }[]): Buffer {
  const header = Buffer.alloc(6 + entries.length * 16);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  let offset = header.length;
  const bodies = entries.map((e, i) => {
    const body = Buffer.alloc(e.bytes, 1);
    if (e.png) Buffer.from(PNG_SIGNATURE).copy(body);
    const at = 6 + i * 16;
    header[at] = e.width === 256 ? 0 : e.width;
    header.writeUInt32LE(e.bytes, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += e.bytes;
    return body;
  });
  return Buffer.concat([header, ...bodies]);
}

describe("iconCandidates", () => {
  it("puts declared large icons and touch icons before the header logo and the favicon", () => {
    const html = `
      <link rel="icon" href="/favicon-32.png" sizes="32x32">
      <link rel="apple-touch-icon" href="/touch.png">
      <link rel="icon" type="image/png" sizes="192x192" href="https://cdn.example.com/icon-192.png">
      <img class="site-logo" src="/img/logo-wide.png" alt="Acme">`;
    expect(iconCandidates(html, "https://acme.example/home")).toEqual([
      "https://cdn.example.com/icon-192.png",
      "https://acme.example/touch.png",
      "https://acme.example/img/logo-wide.png",
      "https://acme.example/apple-touch-icon.png",
      "https://acme.example/favicon-32.png",
      "https://acme.example/favicon.ico",
    ]);
  });

  it("skips Safari mask icons, data URIs and non-http links", () => {
    const html = `<link rel="mask-icon" href="/mask.svg"><img src="data:image/png;base64,AA" class="logo"><link rel="icon" href="javascript:alert(1)">`;
    expect(iconCandidates(html, "https://acme.example/")).toEqual(["https://acme.example/apple-touch-icon.png", "https://acme.example/favicon.ico"]);
  });
});

describe("isPrivateAddress", () => {
  it("refuses loopback, private, link-local, CGNAT and IPv6 local ranges", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
  });

  it("allows public addresses", () => {
    for (const ip of ["8.8.8.8", "203.0.113.9", "172.32.0.1", "2606:4700::1111"]) expect(isPrivateAddress(ip), ip).toBe(false);
  });
});

describe("largestPngInIco", () => {
  it("returns the widest embedded PNG and ignores bitmap entries", () => {
    const file = ico([{ width: 16, png: false, bytes: 40 }, { width: 64, png: true, bytes: 30 }, { width: 256, png: true, bytes: 50 }, { width: 48, png: false, bytes: 60 }]);
    const png = largestPngInIco(file);
    expect(png?.length).toBe(50);
    expect([...(png ?? Buffer.alloc(0)).subarray(0, 4)]).toEqual(PNG_SIGNATURE.slice(0, 4));
  });

  it("returns null for bitmap-only icons and for files that are not icons", () => {
    expect(largestPngInIco(ico([{ width: 32, png: false, bytes: 40 }]))).toBeNull();
    expect(largestPngInIco(Buffer.from("<svg></svg>"))).toBeNull();
  });
});

describe("matching listed IPOs to stocks", () => {
  it("ignores suffixes, punctuation and case", () => {
    expect(normaliseCompanyName("Tempsens Instruments (India) Limited")).toBe(normaliseCompanyName("Tempsens Instruments (India)"));
    expect(normaliseCompanyName("M&M Financial Services Ltd.")).toBe("m and m financial services");
  });

  it("maps an IPO only to a unique stock that has a logo", () => {
    const securities = [
      { symbol: "TEMPSENS", name: "Tempsens Instruments (India) Limited" },
      { symbol: "TWIN1", name: "Twin Corp Limited" },
      { symbol: "TWIN2", name: "Twin Corporation Ltd" },
      { symbol: "NOLOGO", name: "No Logo Industries Limited" },
    ];
    const ipos = [
      { slug: "tempsens-instruments", name: "Tempsens Instruments (India)" },
      { slug: "twin", name: "Twin Corp" },
      { slug: "no-logo", name: "No Logo Industries" },
    ];
    expect(matchIposToSymbols(ipos, securities, new Set(["TEMPSENS", "TWIN1", "TWIN2"]))).toEqual({ "tempsens-instruments": "TEMPSENS" });
  });
});

describe("isDue", () => {
  const now = Date.parse("2026-12-18T00:00:00Z");
  const ago = (days: number) => new Date(now - days * DAY).toISOString();

  it("fetches new companies, refreshes logos monthly and retries misses weekly", () => {
    expect(isDue(undefined, now)).toBe(true);
    expect(isDue({ at: ago(10), ok: true }, now)).toBe(false);
    expect(isDue({ at: ago(31), ok: true }, now)).toBe(true);
    expect(isDue({ at: ago(3), ok: false }, now)).toBe(false);
    expect(isDue({ at: ago(8), ok: false }, now)).toBe(true);
    expect(isDue({ at: "not a date", ok: true }, now)).toBe(true);
  });
  it("never refetches a logo a person reviewed, so the nightly job cannot undo the review", () => {
    expect(isDue({ at: ago(400), ok: true, reviewed: true }, now)).toBe(false);
    expect(isDue({ at: ago(400), ok: false, reviewed: true }, now)).toBe(false);
  });
});

describe("file names", () => {
  it("accepts NSE symbols and rejects anything that could leave the folder", () => {
    expect(safeSymbol("M&M")).toBe("M&M");
    expect(safeSymbol("BAJAJ-AUTO")).toBe("BAJAJ-AUTO");
    expect(safeSymbol("../etc")).toBeNull();
    expect(safeSymbol(".hidden")).toBeNull();
    expect(safeSymbol("a/b")).toBeNull();
  });

  it("encodes symbols in the logo URL", () => {
    expect(logoUrl("M&M")).toBe("/logos/M%26M.webp");
  });
});

describe("companyInitials", () => {
  it("uses the first two meaningful words", () => {
    expect(companyInitials("Tata Consultancy Services Limited")).toBe("TC");
    expect(companyInitials("The Indian Hotels Company Ltd")).toBe("IH");
    expect(companyInitials("Infosys")).toBe("I");
    expect(companyInitials("   ")).toBe("?");
  });
});

describe("logo fallbacks for sites the first run missed", () => {
  it("decodes &amp; in attribute URLs (Next.js image links 400'd without it)", () => {
    const html = `<img class="logo" src="/_next/image?url=%2Flogo.png&amp;w=256&amp;q=75">`;
    expect(iconCandidates(html, "https://ayefin.example/")[0]).toBe("https://ayefin.example/_next/image?url=%2Flogo.png&w=256&q=75");
  });

  it("reads a 32-bit bitmap .ico entry as RGBA, bottom-up rows flipped", () => {
    const w = 64, h = 64, row = w * 4, mask = Math.ceil(w / 32) * 4;
    const dib = Buffer.alloc(40 + row * h + mask * h);
    dib.writeUInt32LE(40, 0); dib.writeInt32LE(w, 4); dib.writeInt32LE(h * 2, 8); dib.writeUInt16LE(1, 12); dib.writeUInt16LE(32, 14);
    // bottom row (stored first) is opaque blue; every other row transparent
    for (let x = 0; x < w; x++) dib.set([255, 0, 0, 255], 40 + x * 4);
    const file = Buffer.alloc(6 + 16 + dib.length);
    file.writeUInt16LE(1, 2); file.writeUInt16LE(1, 4);
    file[6] = w; file[7] = h; file.writeUInt32LE(dib.length, 6 + 8); file.writeUInt32LE(22, 6 + 12);
    dib.copy(file, 22);
    const bmp = largestBitmapInIco(file);
    expect(bmp?.width).toBe(64);
    expect(bmp?.height).toBe(64);
    const last = (h - 1) * row;
    expect([...(bmp?.data ?? Buffer.alloc(0)).subarray(last, last + 4)]).toEqual([0, 0, 255, 255]);
    expect(bmp?.data[3]).toBe(0);
  });

  it("skips bitmap icons with no usable entry", () => {
    expect(largestBitmapInIco(Buffer.from("<svg></svg>"))).toBeNull();
  });

  it("offers the other www form of a host", () => {
    expect(alternateHost("https://www.gencon.example/")).toBe("https://gencon.example/");
    expect(alternateHost("https://gencon.example/about")).toBe("https://www.gencon.example/about");
    expect(alternateHost("https://shop.gencon.example/")).toBeNull();
  });
});

describe("ipoWebsite", () => {
  it("takes the company's site from its contact email", () => {
    expect(ipoWebsite(["Appl Containers Ltd.", "Bhavnagar, Gujarat , 364060", "+ 91 2846359240", "info@applcontainers.com"])).toBe("https://applcontainers.com/");
    expect(ipoWebsite(["cs@hotelpolotowers.co"])).toBe("https://hotelpolotowers.co/");
  });

  it("prefers a website line over an email", () => {
    expect(ipoWebsite(["investors@abc.co.in", "https://www.abcgroup.in/investors"])).toBe("https://www.abcgroup.in/");
  });

  it("ignores free mail and registrar domains, which are not the company's", () => {
    expect(ipoWebsite(["xyzltd@gmail.com", "ipo@bigshareonline.com", "abc@yahoo.co.in", "a@rediffmail.com"])).toBeNull();
  });

  it("returns null without any contact", () => {
    expect(ipoWebsite([])).toBeNull();
    expect(ipoWebsite(["Mumbai, Maharashtra , 400064"])).toBeNull();
  });
});

describe("ipoLogoName", () => {
  it("names an IPO's own logo file so it never collides with an NSE symbol", () => {
    expect(ipoLogoName("appl-containers")).toBe("ipo-appl-containers");
    expect(ipoLogoName("../etc")).toBeNull();
  });
});

describe("logo fallbacks", () => {
  it("asks the favicon service for the bare host at 128px", () => {
    expect(faviconServiceUrl("https://www.hdfcbank.com/personal")).toBe("https://www.google.com/s2/favicons?domain=hdfcbank.com&sz=128");
  });

  it("builds a SPARQL query from valid ISINs only", () => {
    const q = wikidataWebsiteQuery(["INE467B01029", "bad\" } DROP", "INE002A01018"]);
    expect(q).toContain('VALUES ?isin { "INE467B01029" "INE002A01018" }');
    expect(q).not.toContain("DROP");
    expect(q).toContain("wdt:P946 ?isin");
    expect(q).toContain("wdt:P856 ?site");
  });

  it("reads one website per ISIN, https preferred, skipping non-web links", () => {
    const answer = { results: { bindings: [
      { isin: { value: "INE467B01029" }, site: { value: "http://www.tcs.com/" } },
      { isin: { value: "INE467B01029" }, site: { value: "https://www.tcs.com/" } },
      { isin: { value: "INE002A01018" }, site: { value: "https://www.ril.com/" } },
      { isin: { value: "INE062A01020" }, site: { value: "ftp://example.org" } },
    ] } };
    expect(Object.fromEntries(parseWikidataWebsites(answer))).toEqual({ INE467B01029: "https://www.tcs.com/", INE002A01018: "https://www.ril.com/" });
    expect(parseWikidataWebsites(null).size).toBe(0);
  });
});

describe("fetchIpoLogoMap", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("fails rather than returning an empty map when the file is missing, so a prerender never ships {} to visitors", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("not found", { status: 404 })));
    await expect(fetchIpoLogoMap()).rejects.toThrow();
  });

  it("returns the slug to file map when the file is there", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ "deepa-jewellers": "DEEPA", bad: 1 }), { status: 200 })));
    await expect(fetchIpoLogoMap()).resolves.toEqual({ "deepa-jewellers": "DEEPA" });
  });
});

describe("fetchLogoIndex", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lists the keys that have a logo, ignoring anything that is not a key", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(["RELIANCE", "unlisted-zepto", 7, "ipo-deepa-jewellers"]), { status: 200 })));
    expect(await fetchLogoIndex()).toEqual(["RELIANCE", "unlisted-zepto", "ipo-deepa-jewellers"]);
  });

  it("fails when the index is missing, so a prerender never ships an empty one", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 404 })));
    await expect(fetchLogoIndex()).rejects.toThrow();
  });
});
