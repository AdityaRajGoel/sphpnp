/**
 * Ordering and priority of what the page's <head> downloads first.
 *
 * Vite writes the entry `<script type="module">` ahead of the app stylesheet.
 * A module script only waits for stylesheets that come *before* it, so on a
 * slow phone the app ran against the unstyled HTML: main.tsx measures the page
 * (rememberPrerenderedHeight), which laid it out without CSS, and when the
 * stylesheet arrived every box moved to its styled place. Chrome scored that
 * as a layout shift of 0.52 on the home page (cold load, Slow 4G, 4x CPU,
 * 18 Dec 2026), five times the 0.1 Core Web Vitals limit.
 */

const STYLESHEET = /<link\b[^>]*\brel="stylesheet"[^>]*>\s*/g;
const MODULE_ENTRY = /<script\b[^>]*\btype="module"[^>]*\bsrc=/;

/** Moves every stylesheet <link> in <head> ahead of the first module script. */
export function stylesheetsFirst(html) {
  const headEnd = html.indexOf("</head>");
  if (headEnd < 0) return html;
  const head = html.slice(0, headEnd);
  const entry = head.search(MODULE_ENTRY);
  if (entry < 0) return html;

  const late = [...head.slice(entry).matchAll(STYLESHEET)].map((m) => m[0]);
  if (late.length === 0) return html;

  const rest = head.slice(entry).replace(STYLESHEET, "");
  return `${head.slice(0, entry)}${late.map((tag) => `${tag.trim()}\n  `).join("")}${rest}${html.slice(headEnd)}`;
}

/**
 * Preloads the Latin IBM Plex Sans file, so it usually arrives with the
 * stylesheet instead of being found only once the stylesheet has been parsed.
 * Inserted just before the first stylesheet <link>; a font preload must be
 * crossorigin even on the same origin, or the browser fetches it twice.
 */
export function preloadFont(html, href) {
  if (!href || html.includes(`href="${href}"`)) return html;
  const tag = `<link rel="preload" as="font" type="font/woff2" crossorigin href="${href}">`;
  return html.replace(/<link\b[^>]*\brel="stylesheet"/, (m) => `${tag}\n  ${m}`);
}

/**
 * IBM Plex Sans with font-display: optional instead of swap.
 *
 * A prerendered page is painted from its static HTML, then src/main.tsx swaps
 * in the live app. With swap, the static text was painted in the fallback
 * face and the live copy in Plex, a little larger, so Chrome recorded the
 * swap as a new largest paint: LCP moved from first paint (~1.2 s) to the swap
 * (~3.6 s) on every prerendered page (A/B on the live home page, 18 Dec 2026).
 * With optional, a page shows one face for its whole life: Plex when the
 * preloaded file is there in time, the metric-matched fallback otherwise, and
 * Plex from the cache on the next page.
 */
export function plexDisplayOptional(css) {
  return css.replace(/(@font-face\s*\{[^}]*IBM Plex Sans Variable[^}]*?font-display:\s*)swap/g, "$1optional");
}
