import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ASSET_TABS, MARKETS, instrumentPath } from '../../supabase/functions/_shared/market-catalog.ts';
import { INVESTORS } from '../../supabase/functions/_shared/investors.ts';
import { STOCK_SOURCES, WORLD_SECTORS } from '../../supabase/functions/_shared/world-stocks.ts';
import { escapeHtml, fillShell, pages } from './lite-stock-page.mjs';
import { routeToFilePath } from './route-paths.mjs';
import { readSupabaseConfig } from './stock-routes.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE = 'https://www.sphpnp.com';
const BRAND = 'Rajat Finance';
const TITLE_MAX = 60;
const HOME = '/global-markets';

/** The pages under /global-markets that are about the whole world. */
export const WORLD_PAGES = ['screener', 'movers', 'sectors', 'results', 'investors', 'economy', 'compare', 'compare-companies', 'moves-together', 'indian-shares-abroad', 'invest'].map((p) => `${HOME}/${p}`);
export const worldSectorRoutes = () => WORLD_SECTORS.map((s) => `${HOME}/sectors/${s.slug}`);

/** The slugs of LISTS in src/lib/world-stocks.ts, read as text; a test holds them together. */
export function worldListRoutes(source = fs.readFileSync(path.resolve(__dirname, '../../src/lib/world-stocks.ts'), 'utf-8')) {
  const block = source.match(/export const LISTS\b[\s\S]*?\n\];/)?.[0] ?? '';
  const slugs = [...block.matchAll(/^\s+\{ slug: "([a-z-]+)"/gm)].map((m) => m[1]);
  if (slugs.length === 0) throw new Error('No LISTS found in src/lib/world-stocks.ts');
  return slugs.map((slug) => `${HOME}/lists/${slug}`);
}

/** /global-markets/japan/movers and so on: companies where we collect them, the economy where the World Bank has it. */
export const countryTabRoutes = () => MARKETS.flatMap((m) => [
  ...(m.slug in STOCK_SOURCES ? ['stocks', 'movers', 'sectors', 'results'] : []),
  ...(m.worldBank ? ['economy'] : []),
].map((tab) => `${HOME}/${m.slug}/${tab}`));

/** /global-markets/commodities/oil-supply and so on: the pages beside an asset class's overview. */
export const assetTabRoutes = () => Object.entries(ASSET_TABS).flatMap(([market, tabs]) => tabs.map((t) => `${HOME}/${market}/${t.slug}`));
export const worldInvestorRoutes = () => INVESTORS.map((i) => `${HOME}/investors/${i.slug}`);

export const worldRoutes = () => [...WORLD_PAGES, ...assetTabRoutes(), ...worldInvestorRoutes(), ...worldSectorRoutes(), ...worldListRoutes(), ...countryTabRoutes()];

const COLUMNS = 'symbol,market,slug,name,sector,price,currency,price_inr,day,as_of,cap_inr,pe';
const MARKET_OF = new Map(MARKETS.map((m) => [m.slug, m]));
const SECTOR_NAME = new Map(WORLD_SECTORS.map((s) => [s.slug, s.name]));
const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const number = (v, digits = 2) => v.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const LAKH_CRORE = 1e12;
const CRORE = 1e7;
const rupeeSize = (v) => (v >= LAKH_CRORE ? `₹${number(v / LAKH_CRORE)} lakh crore` : `₹${number(v / CRORE, 0)} crore`);
const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);

/** "Lasertec share price in rupees (6920.T) | Rajat Finance", giving up the brand, then the ticker, to fit. */
export function worldStockTitle(name, symbol) {
  const base = `${name} share price in rupees`;
  return [`${base} (${symbol}) | ${BRAND}`, `${base} (${symbol})`, base].find((t) => t.length <= TITLE_MAX) ?? `${name.slice(0, TITLE_MAX - 13).trimEnd()} share price`;
}

/** The page of a listed company the browser build does not capture: head and facts from its row, the rest drawn on arrival. */
export function renderWorldStockPage(shell, s) {
  const market = MARKET_OF.get(s.market);
  const url = `${SITE}${HOME}/${s.market}/${s.slug}`;
  const price = `${s.currency} ${number(s.price)}${isNumber(s.price_inr) ? `, about ₹${number(s.price_inr)}` : ''}, on ${day(s.as_of)}`;
  const facts = [
    `${s.name} (${s.symbol}) closed at ${price}.`,
    isNumber(s.cap_inr) ? `Market value about ${rupeeSize(s.cap_inr)}.` : '',
    isNumber(s.pe) ? `P/E ${number(s.pe, 1)}.` : '',
  ].filter(Boolean).join(' ');
  const sector = SECTOR_NAME.get(s.sector);
  const noscript = `<noscript>
      <h1>${escapeHtml(s.name)} share price in rupees</h1>
      <p>${escapeHtml(facts)} It is listed in ${escapeHtml(market.name)}${sector ? ` and belongs to the ${escapeHtml(sector.toLowerCase())} sector` : ''}. The page carries its price history, returns in rupees, accounts, dividends and similar companies. Information only, not investment advice.</p>
      <nav>
        <ul>
          <li><a href="${HOME}/${s.market}">${escapeHtml(market.label)} stock market</a></li>
          <li><a href="${HOME}/${s.market}/stocks">${escapeHtml(market.label)} companies</a></li>
          ${sector ? `<li><a href="${HOME}/sectors/${s.sector}">${escapeHtml(sector)} companies worldwide</a></li>` : ''}
          <li><a href="${HOME}/screener">Global stock screener</a></li>
        </ul>
      </nav>
    </noscript>`;
  return fillShell(shell, { title: worldStockTitle(s.name, s.symbol), description: `${facts} Returns in rupees, accounts and dividends.`, url }, noscript, s.symbol);
}

/** Listed companies without a page in the catalog: their addresses, and the rows to write them from. */
export async function fetchWorldStocks() {
  const { url, key } = readSupabaseConfig();
  const rows = await pages(`world_stocks?select=${COLUMNS}&order=symbol`, { apikey: key, Authorization: `Bearer ${key}` }, url);
  if (rows.length === 0) throw new Error('world_stocks is empty: run sync-world {"step":"stocks"} first');
  return rows.filter((s) => MARKET_OF.has(s.market) && !instrumentPath(s.symbol));
}
export const worldStockRoute = (s) => `${HOME}/${s.market}/${s.slug}`;

/** Writes dist/global-markets/<market>/<company>.html for each; returns how many. */
export function writeWorldStockPages(shell, distDir, stocks) {
  for (const s of stocks) {
    const file = path.join(distDir, routeToFilePath(worldStockRoute(s)));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, renderWorldStockPage(shell, s));
  }
  return stocks.length;
}
