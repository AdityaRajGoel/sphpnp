import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { fetchStockRoutes, fetchLiteStockRoutes } from './lib/stock-routes.mjs';
import { fetchIpoRoutes } from './lib/ipo-routes.mjs';
import { fetchUnlistedRoutes } from './lib/unlisted-routes.mjs';
import { fetchInstrumentRoutes } from './lib/instrument-routes.mjs';
import { etfRoute, fetchEtfs } from './lib/etf-routes.mjs';
import { directorRoute, fetchDirectors } from './lib/director-routes.mjs';
import { fetchTrusts, trustRoute } from './lib/trust-routes.mjs';
import { fetchNpsFunds, npsRoute } from './lib/nps-routes.mjs';
import { fetchFunds, fundRoute } from './lib/fund-routes.mjs';
import { fetchWorldStocks, worldRoutes, worldStockRoute } from './lib/world-routes.mjs';
import { fetchDealPartyRoutes, PARTY_INDEX_ROUTE } from './lib/deal-party-routes.mjs';
import { fetchDailyRoutes } from './lib/daily-routes.mjs';
import { themeRoutes } from './lib/theme-routes.mjs';
import { readLearnArticles } from './lib/learn-articles.mjs';
import { fetchMarketListRoutes, MARKET_MOVER_ROUTES, screenRoutes, worldMarketRoutes } from './lib/market-list-routes.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const today = new Date().toISOString().split('T')[0];

// Each article's own `updated` date, so its lastmod moves only when the article does.
const learnUpdated = readLearnArticles();
const learnArticleSlugs = [...learnUpdated.keys()];

// Derived from the live universe for the same reason the slugs above are derived
// from the content file: a stock the app serves but the sitemap omits is a page
// search engines never find. fetchStockRoutes throws on an empty or failed
// fetch, so a bad response fails the build rather than silently shrinking it.
const stockRoutes = await fetchStockRoutes();
// The lighter pages for long-tail NSE securities: always listed, each has a static page (scripts/lib/lite-stock-page.mjs).
const liteRoutes = await fetchLiteStockRoutes();
// Every IPO page in the catalogue - they were all answering crawlers with the
// 404 page before the prerender learned about them.
const ipoRoutes = await fetchIpoRoutes();
// Index constituent and sector lists, plus their /indices hub.
const listRoutes = await fetchMarketListRoutes();
// The investors index and the top ~300 deal parties by value traded; the rest render client-side.
const partyRoutes = await fetchDealPartyRoutes();
const dailyRoutes = await fetchDailyRoutes();
// One page per unlisted company (dealer feed plus our own list).
const unlistedRoutes = await fetchUnlistedRoutes();
// One page per foreign index, company, commodity, currency, bond and coin with stored figures.
const instrumentRoutes = await fetchInstrumentRoutes();
const worldStockRoutes = (await fetchWorldStocks()).map(worldStockRoute);
// One page per mutual fund, with its direct and regular plans together.
const fundRoutes = (await fetchFunds()).map(fundRoute);
// One page per ETF on NSE.
const etfRoutes = (await fetchEtfs()).map(etfRoute);
// One page per REIT and InvIT on NSE.
const trustRoutes = (await fetchTrusts()).map(trustRoute);
// One page per person on two or more listed boards.
const directorRoutes = (await fetchDirectors()).map(directorRoute);
// One page per NPS scheme, with its plans together.
const npsRoutes = (await fetchNpsFunds()).map(npsRoute);

// Google uses <lastmod> only while it stays accurate, and ignores priority and
// changefreq. So only pages whose content really changes daily (market data,
// stock, IPO and list pages) carry today's date; articles carry their own
// `updated`; pages with no reliable date leave lastmod out rather than claim
// a change on every build.
const urls = [
  { loc: '/',                    changefreq: 'daily',   priority: '1.0',  lastmod: today },
  { loc: '/unlisted-space',      changefreq: 'weekly',  priority: '0.9',  lastmod: null },
  { loc: '/open-account',        changefreq: 'monthly', priority: '0.9',  lastmod: null },
  { loc: '/pricing',             changefreq: 'monthly', priority: '0.85', lastmod: null },
  { loc: '/fno',                 changefreq: 'daily',   priority: '0.9',  lastmod: today },
  { loc: '/services',            changefreq: 'weekly',  priority: '0.85', lastmod: null },
  { loc: '/apps',                changefreq: 'monthly', priority: '0.8',  lastmod: null },
  { loc: '/depository-services', changefreq: 'weekly',  priority: '0.85', lastmod: null },
  { loc: '/fund-transfer',       changefreq: 'monthly', priority: '0.7',  lastmod: '2026-09-24' },
  { loc: '/downloads',           changefreq: 'monthly', priority: '0.6',  lastmod: '2026-09-24' },
  { loc: '/about',               changefreq: 'monthly', priority: '0.8',  lastmod: null },
  { loc: '/screener',            changefreq: 'daily',   priority: '0.8',  lastmod: today },
  { loc: '/ipo',                 changefreq: 'daily',   priority: '0.85', lastmod: today },
  { loc: '/ipo-statistics',      changefreq: 'daily',   priority: '0.7',  lastmod: today },
  { loc: '/ipo-pipeline',        changefreq: 'daily',   priority: '0.8',  lastmod: today },
  ...ipoRoutes.map(route => ({ loc: route, changefreq: 'daily', priority: '0.6', lastmod: today })),
  ...listRoutes.map(route => ({ loc: route, changefreq: 'daily', priority: route === '/indices' ? '0.8' : '0.75', lastmod: today })),
  // Per-symbol stock pages (the screener's children)
  ...partyRoutes.map(route => ({ loc: route, changefreq: 'daily', priority: route === PARTY_INDEX_ROUTE ? '0.7' : '0.5', lastmod: today })),
  ...instrumentRoutes.map(route => ({ loc: route, changefreq: 'daily', priority: '0.5', lastmod: today })),
  ...fundRoutes.map(route => ({ loc: route, changefreq: 'daily', priority: '0.5', lastmod: today })),
  ...etfRoutes.map(route => ({ loc: route, changefreq: 'daily', priority: '0.5', lastmod: today })),
  ...trustRoutes.map(route => ({ loc: route, changefreq: 'daily', priority: '0.5', lastmod: today })),
  ...directorRoutes.map(route => ({ loc: route, changefreq: 'monthly', priority: '0.4', lastmod: null })),
  ...npsRoutes.map(route => ({ loc: route, changefreq: 'daily', priority: '0.5', lastmod: today })),
  ...worldStockRoutes.map(route => ({ loc: route, changefreq: 'weekly', priority: '0.4', lastmod: today })),
  ...unlistedRoutes.map(route => ({ loc: route, changefreq: 'daily', priority: '0.6', lastmod: today })),
  ...stockRoutes.map(route => ({ loc: route, changefreq: 'weekly', priority: '0.6', lastmod: today })),
  ...liteRoutes.map(route => ({ loc: route, changefreq: 'weekly', priority: '0.4', lastmod: today })),
  { loc: '/learn',               changefreq: 'weekly',  priority: '0.8',  lastmod: null },
  { loc: '/learn/glossary',      changefreq: 'monthly', priority: '0.7',  lastmod: null },
  // Learning Center articles (original content)
  ...learnArticleSlugs.map(slug => ({ loc: `/learn/${slug}`, changefreq: 'monthly', priority: '0.7', lastmod: learnUpdated.get(slug) ?? null })),
  { loc: '/52-week-tracker',     changefreq: 'daily',   priority: '0.8',  lastmod: today },
  ...screenRoutes().map(route => ({ loc: route, changefreq: 'daily', priority: '0.6', lastmod: today })),
  ...MARKET_MOVER_ROUTES.map(route => ({ loc: route, changefreq: 'daily', priority: '0.7', lastmod: today })),
  { loc: '/market-pulse',        changefreq: 'daily',   priority: '0.9',  lastmod: today },
  { loc: '/daily',               changefreq: 'daily',   priority: '0.8',  lastmod: today },
  ...dailyRoutes.map(route => ({ loc: route, changefreq: 'monthly', priority: '0.5', lastmod: route.slice('/daily/'.length) })),
  { loc: '/commodities',         changefreq: 'daily',   priority: '0.8',  lastmod: today },
  { loc: '/fii-dii-data',        changefreq: 'daily',   priority: '0.8',  lastmod: today },
  { loc: '/bulk-block-deals',    changefreq: 'daily',   priority: '0.8',  lastmod: today },
  { loc: '/surveillance', changefreq: 'daily', priority: '0.7', lastmod: today },
  { loc: '/screens', changefreq: 'daily', priority: '0.8', lastmod: today },
  { loc: '/economy',             changefreq: 'daily',   priority: '0.8',  lastmod: today },
  { loc: '/economy/rates',       changefreq: 'daily',   priority: '0.8',  lastmod: today },
  { loc: '/economy/reserves', changefreq: 'weekly', priority: '0.7', lastmod: today },
  ...['growth', 'inflation', 'industry', 'jobs', 'government'].map((page) => ({ loc: `/economy/${page}`, changefreq: 'weekly', priority: '0.7', lastmod: today })),
  { loc: '/commodities/mandi-prices', changefreq: 'daily', priority: '0.7', lastmod: today },
  { loc: '/economy/calendar', changefreq: 'daily', priority: '0.7', lastmod: today },
  { loc: '/regulatory-updates',  changefreq: 'daily',   priority: '0.7',  lastmod: today },
  { loc: '/updates',             changefreq: 'daily',   priority: '0.7',  lastmod: today },
  { loc: '/calendar',            changefreq: 'daily',   priority: '0.8',  lastmod: today },
  { loc: '/connections',         changefreq: 'daily',   priority: '0.8',  lastmod: today },
  { loc: '/credit-ratings',      changefreq: 'daily',   priority: '0.7',  lastmod: today },
  { loc: '/insider-trades',      changefreq: 'daily',   priority: '0.8',  lastmod: today },
  { loc: '/large-holders',       changefreq: 'daily',   priority: '0.7',  lastmod: today },
  { loc: '/results-calendar',    changefreq: 'daily',   priority: '0.8',  lastmod: today },
  { loc: '/before-results',      changefreq: 'daily',   priority: '0.8',  lastmod: today },
  { loc: '/etfs',                changefreq: 'daily',   priority: '0.7',  lastmod: today },
  { loc: '/bonds', changefreq: 'daily', priority: '0.7', lastmod: today },
  { loc: '/bonds/government', changefreq: 'daily', priority: '0.7', lastmod: today },
  { loc: '/bonds/treasury-bills', changefreq: 'daily', priority: '0.7', lastmod: today },
  { loc: '/bonds/state', changefreq: 'daily', priority: '0.7', lastmod: today },
  { loc: '/bonds/company', changefreq: 'daily', priority: '0.7', lastmod: today },
  { loc: '/bonds/gold', changefreq: 'daily', priority: '0.7', lastmod: today },
  { loc: '/markets/currency',    changefreq: 'daily',   priority: '0.7',  lastmod: today },
  { loc: '/markets/volatility',  changefreq: 'daily',   priority: '0.7',  lastmod: today },
  { loc: '/markets/delivery',    changefreq: 'daily',   priority: '0.7',  lastmod: today },
  { loc: '/markets/borrowing',   changefreq: 'daily',   priority: '0.7',  lastmod: today },
  { loc: '/markets/activity',    changefreq: 'daily',   priority: '0.7',  lastmod: today },
  { loc: '/markets/industries', changefreq: 'daily', priority: '0.7', lastmod: today },
  { loc: '/markets/returns-by-year', changefreq: 'weekly', priority: '0.7', lastmod: today },
  { loc: '/us-drug-approvals',   changefreq: 'weekly',  priority: '0.7',  lastmod: today },
  { loc: '/global-markets',      changefreq: 'daily',   priority: '0.8',  lastmod: today },
  ...worldRoutes().map(route => ({ loc: route, changefreq: 'daily', priority: '0.7', lastmod: today })),
  ...worldMarketRoutes().map(route => ({ loc: route, changefreq: 'daily', priority: '0.7', lastmod: today })),
  { loc: '/orders-and-deals',    changefreq: 'daily',   priority: '0.7',  lastmod: today },
  ...themeRoutes().map(route => ({ loc: route, changefreq: 'daily', priority: '0.8', lastmod: today })),
  { loc: '/directors',           changefreq: 'weekly',  priority: '0.7',  lastmod: null },
  { loc: '/mutual-funds',        changefreq: 'daily',   priority: '0.8',  lastmod: today },
  { loc: '/reits',               changefreq: 'daily',   priority: '0.7',  lastmod: today },
  { loc: '/nps',                 changefreq: 'daily',   priority: '0.7',  lastmod: today },
  { loc: '/compare',             changefreq: 'weekly',  priority: '0.7',  lastmod: null },
  { loc: '/products',            changefreq: 'monthly', priority: '0.7',  lastmod: null },
  { loc: '/brokerage-calculator', changefreq: 'monthly', priority: '0.7', lastmod: null },
  { loc: '/margin-calculator',   changefreq: 'monthly', priority: '0.7',  lastmod: null },
  { loc: '/sip-calculator',      changefreq: 'monthly', priority: '0.7',  lastmod: null },
  { loc: '/calculators', changefreq: 'monthly', priority: '0.7', lastmod: '2026-09-29' },
  { loc: '/lumpsum-calculator', changefreq: 'monthly', priority: '0.7', lastmod: '2026-09-29' },
  { loc: '/past-value-calculator', changefreq: 'daily', priority: '0.7', lastmod: today },
  { loc: '/step-up-sip-calculator', changefreq: 'monthly', priority: '0.7', lastmod: '2026-09-29' },
  { loc: '/swp-calculator', changefreq: 'monthly', priority: '0.7', lastmod: '2026-09-29' },
  { loc: '/cagr-calculator', changefreq: 'monthly', priority: '0.7', lastmod: '2026-09-29' },
  { loc: '/xirr-calculator', changefreq: 'monthly', priority: '0.7', lastmod: '2026-09-29' },
  { loc: '/stock-average-calculator', changefreq: 'monthly', priority: '0.7', lastmod: '2026-09-29' },
  { loc: '/capital-gains-tax-calculator', changefreq: 'monthly', priority: '0.7', lastmod: '2026-09-29' },
  { loc: '/option-value-calculator', changefreq: 'monthly', priority: '0.7', lastmod: '2026-09-29' },
  { loc: '/income-tax-calculator', changefreq: 'monthly', priority: '0.7', lastmod: '2026-09-29' },
  { loc: '/tax-loss-harvesting-calculator', changefreq: 'monthly', priority: '0.7', lastmod: '2026-10-02' },
  { loc: '/tax-saving-investments', changefreq: 'monthly', priority: '0.7', lastmod: '2026-10-02' },
  { loc: '/contact',             changefreq: 'monthly', priority: '0.7',  lastmod: null },
  { loc: '/team',                changefreq: 'monthly', priority: '0.6',  lastmod: null },
  { loc: '/holidays',            changefreq: 'monthly', priority: '0.6',  lastmod: today },
  { loc: '/reports',             changefreq: 'weekly',  priority: '0.7',  lastmod: today },
  { loc: '/help',                changefreq: 'monthly', priority: '0.6',  lastmod: '2026-09-15' },
  { loc: '/careers',             changefreq: 'monthly', priority: '0.5',  lastmod: null },
  { loc: '/privacy-policy',      changefreq: 'yearly',  priority: '0.3',  lastmod: '2026-01-01' },
  { loc: '/cookie-policy',       changefreq: 'yearly',  priority: '0.3',  lastmod: '2026-01-01' },
  { loc: '/terms',               changefreq: 'yearly',  priority: '0.3',  lastmod: '2026-01-01' },
  { loc: '/disclaimer',          changefreq: 'yearly',  priority: '0.3',  lastmod: '2026-01-01' },
  { loc: '/investor-corner',     changefreq: 'monthly', priority: '0.5',  lastmod: '2026-07-18' },
];

const BASE = 'https://www.sphpnp.com';

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>
    <loc>${BASE}${u.loc}</loc>
${u.lastmod ? `    <lastmod>${u.lastmod}</lastmod>\n` : ''}    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>
`;

// Write to public/ (source of truth for next build) and dist/ (already-copied
// build output - Vite copies public/ into dist/ *before* this postbuild script
// runs, so dist/sitemap.xml must be written directly or the deploy ships stale dates).
fs.writeFileSync(path.resolve(__dirname, '../public/sitemap.xml'), xml);
const distDir = path.resolve(__dirname, '../dist');
if (fs.existsSync(distDir)) {
  fs.writeFileSync(path.join(distDir, 'sitemap.xml'), xml);
}
console.log(`Sitemap generated with lastmod=${today} for ${urls.length} URLs.`);
