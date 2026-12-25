import fs from 'node:fs';
import path from 'node:path';
import { routeToFilePath } from './route-paths.mjs';
import { readSupabaseConfig } from './stock-routes.mjs';

const SITE = 'https://www.sphpnp.com';
const SYMBOL = /^[A-Z0-9&-]{1,20}$/;
const escapeHtml = (s) => s.replace(/&/g, '&amp;');

/**
 * A renamed stock's old address, sent on to the new one. An instant refresh in a static page
 * is read by Google as a permanent redirect, so no server rule has to be kept by hand: the
 * list comes from the database on every build (renamed_stock_symbols: same ISIN, newer trades).
 */
export function renderRenamedStockPage(from, to) {
  const target = `/stock/${encodeURIComponent(to)}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(from)} now trades as ${escapeHtml(to)}</title>
<link rel="canonical" href="${SITE}${target}">
<meta http-equiv="refresh" content="0; url=${target}">
</head>
<body><p>${escapeHtml(from)} now trades as <a href="${target}">${escapeHtml(to)}</a>.</p></body>
</html>
`;
}

/** Old symbol -> new symbol. A failed read is a warning: the site is complete without these. */
export async function fetchRenamedStocks() {
  const { url, key } = readSupabaseConfig();
  const res = await fetch(`${url}/rest/v1/rpc/renamed_stock_symbols`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!res.ok) {
    console.warn(`renamed_stock_symbols failed: HTTP ${res.status} - old symbols are not forwarded in this build`);
    return [];
  }
  const map = await res.json();
  return Object.entries(map && typeof map === 'object' ? map : {})
    .filter(([from, to]) => SYMBOL.test(from) && SYMBOL.test(String(to)) && from !== to);
}

/** Writes one forwarding page per renamed stock whose new symbol has a page and whose old one has none. */
export async function writeRenamedStockPages(distDir, stockRoutes) {
  const hasPage = new Set(stockRoutes);
  const moved = (await fetchRenamedStocks())
    .filter(([from, to]) => hasPage.has(`/stock/${encodeURIComponent(to)}`) && !hasPage.has(`/stock/${encodeURIComponent(from)}`));
  for (const [from, to] of moved) {
    const file = path.join(distDir, routeToFilePath(`/stock/${encodeURIComponent(from)}`));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, renderRenamedStockPage(from, to));
  }
  return moved.length;
}
