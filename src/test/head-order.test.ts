import { describe, expect, it } from "vitest";
import { plexDisplayOptional, preloadFont, stylesheetsFirst } from "../../scripts/lib/head-order.mjs";
import { shouldSwapToLive, SWAP_MAX_MS } from "@/lib/prerender";

const VITE_HEAD = `<html><head>
  <style>.x{}</style>
  <script type="module" crossorigin src="/assets/index-A.js"></script>
  <link rel="modulepreload" crossorigin href="/assets/react-B.js">
  <link rel="stylesheet" crossorigin href="/assets/index-C.css">
</head><body><link rel="stylesheet" href="/late.css"></body></html>`;

describe("stylesheetsFirst", () => {
  it("moves the stylesheet ahead of the module entry script", () => {
    const out = stylesheetsFirst(VITE_HEAD);
    expect(out.indexOf('href="/assets/index-C.css"')).toBeLessThan(out.indexOf('src="/assets/index-A.js"'));
    expect(out.match(/index-C\.css/g)).toHaveLength(1);
  });

  it("leaves stylesheets in <body> alone", () => {
    expect(stylesheetsFirst(VITE_HEAD)).toContain('<body><link rel="stylesheet" href="/late.css"></body>');
  });

  it("changes nothing when the stylesheet already comes first or there is no module script", () => {
    const ordered = stylesheetsFirst(VITE_HEAD);
    expect(stylesheetsFirst(ordered)).toBe(ordered);
    const noModule = '<head><link rel="stylesheet" href="/a.css"></head>';
    expect(stylesheetsFirst(noModule)).toBe(noModule);
  });
});

describe("preloadFont", () => {
  it("adds one crossorigin font preload before the stylesheet", () => {
    const out = preloadFont(stylesheetsFirst(VITE_HEAD), "/assets/plex.woff2");
    expect(out).toContain('<link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/plex.woff2">');
    expect(out.indexOf("plex.woff2")).toBeLessThan(out.indexOf("index-C.css"));
    expect(preloadFont(out, "/assets/plex.woff2")).toBe(out);
  });

  it("does nothing without a font file (dev server)", () => {
    expect(preloadFont(VITE_HEAD, undefined)).toBe(VITE_HEAD);
  });
});

describe("plexDisplayOptional", () => {
  it("switches only IBM Plex Sans faces to optional", () => {
    const css = `@font-face {
  font-family: 'IBM Plex Sans Variable';
  font-style: normal;
  font-display: swap;
  src: url(./files/a.woff2) format('woff2-variations');
}
@font-face {
  font-family: 'IBM Plex Mono';
  font-display: swap;
}`;
    const out = plexDisplayOptional(css);
    expect(out).toMatch(/Plex Sans Variable[\s\S]*?font-display: optional/);
    expect(out).toMatch(/Plex Mono';\n {2}font-display: swap/);
  });
});

describe("shouldSwapToLive", () => {
  const base = { force: false, ready: false, elapsedMs: 0, liveHeight: 0, staticHeight: 3000 };

  it("swaps at once when ready or on input", () => {
    expect(shouldSwapToLive({ ...base, ready: true })).toBe(true);
    expect(shouldSwapToLive({ ...base, force: true })).toBe(true);
  });

  it("waits while the live page is loading", () => {
    expect(shouldSwapToLive({ ...base, elapsedMs: SWAP_MAX_MS - 1, liveHeight: 5000 })).toBe(false);
  });

  it("after the wait, never swaps to a shorter page: content would collapse", () => {
    expect(shouldSwapToLive({ ...base, elapsedMs: SWAP_MAX_MS + 10, liveHeight: 1200 })).toBe(false);
    expect(shouldSwapToLive({ ...base, elapsedMs: SWAP_MAX_MS + 10, liveHeight: 0, staticHeight: 0 })).toBe(false);
    expect(shouldSwapToLive({ ...base, elapsedMs: SWAP_MAX_MS + 10, liveHeight: 2990 })).toBe(true);
  });
});
