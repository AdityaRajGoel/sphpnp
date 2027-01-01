import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { fetchStockRoutes, fetchLiteStockRoutes, assertStockPageCaptured } from './lib/stock-routes.mjs';
import { fetchIpoRoutes, assertIpoPageCaptured } from './lib/ipo-routes.mjs';
import { fetchDealPartyRoutes } from './lib/deal-party-routes.mjs';
import { writeRenamedStockPages } from './lib/renamed-stocks.mjs';
import { fetchUnlistedRoutes, assertUnlistedPageCaptured } from './lib/unlisted-routes.mjs';
import { fetchInstrumentRoutes } from './lib/instrument-routes.mjs';
import { fetchMarketListRoutes, assertListPageCaptured, MARKET_MOVER_ROUTES, screenRoutes, worldMarketRoutes } from './lib/market-list-routes.mjs';
import { assertDailyCaptured, fetchDailyRoutes } from './lib/daily-routes.mjs';
import { themeRoutes } from './lib/theme-routes.mjs';
import { readLearnArticles } from './lib/learn-articles.mjs';
import { routeToFilePath } from './lib/route-paths.mjs';
import { writeLiteStockPages } from './lib/lite-stock-page.mjs';
import { fetchEtfs, writeEtfPages } from './lib/etf-routes.mjs';
import { fetchDirectors, writeDirectorPages } from './lib/director-routes.mjs';
import { fetchTrusts, writeTrustPages } from './lib/trust-routes.mjs';
import { fetchNpsFunds, writeNpsPages } from './lib/nps-routes.mjs';
import { fetchFunds, writeFundPages } from './lib/fund-routes.mjs';
import { assetTabRoutes, countryTabRoutes, fetchWorldStocks, worldInvestorRoutes, worldListRoutes, worldRoutes, worldSectorRoutes, writeWorldStockPages } from './lib/world-routes.mjs';
import { assertHeadCaptured, cleanCapturedHtml, expectedCanonical, shipPageState } from './lib/prerender-html.mjs';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');

// Article routes are read from the content files rather than hardcoded: an unmatched path is a
// real 404, so an article missing here would not open at all.
const learnArticleSlugs = [...readLearnArticles().keys()];
const learnArticleRoutes = learnArticleSlugs.map((slug) => `/learn/${slug}`);

// Define all routes we want to prerender (matching our sitemap)
const routes = [
  '/',
  '/about',
  '/services',
  '/apps',
  '/unlisted-space',
  '/open-account',
  '/pricing',
  '/screener',
  '/ipo',
  '/ipo-pipeline',
  '/ipo-statistics',
  '/fno',
  '/learn',
  '/learn/glossary',
  ...learnArticleRoutes,
  '/52-week-tracker',
  ...MARKET_MOVER_ROUTES,
  '/market-pulse',
  '/daily',
  '/commodities',
  '/commodities/mandi-prices',
  '/fii-dii-data',
  '/bulk-block-deals',
  '/surveillance',
  '/screens',
  ...screenRoutes(),
  '/economy',
  '/economy/rates',
  '/economy/calendar',
  '/economy/reserves',
  '/economy/growth',
  '/economy/inflation',
  '/economy/industry',
  '/economy/jobs',
  '/economy/government',
  '/regulatory-updates',
  '/updates',
  '/calendar',
  '/connections',
  '/large-holders',
  '/insider-trades',
  '/credit-ratings',
  '/results-calendar',
  '/before-results',
  '/etfs',
  '/bonds',
  '/bonds/government',
  '/bonds/treasury-bills',
  '/bonds/state',
  '/bonds/company',
  '/bonds/gold',
  '/markets/currency',
  '/markets/volatility',
  '/markets/delivery',
  '/markets/borrowing',
  '/markets/activity',
  '/markets/industries',
  '/markets/returns-by-year',
  '/us-drug-approvals',
  '/global-markets',
  ...worldRoutes(),
  ...worldMarketRoutes(),
  '/orders-and-deals',
  ...themeRoutes(),
  '/directors',
  '/mutual-funds',
  '/nps',
  '/reits',
  '/compare',
  '/products',
  '/depository-services',
  '/fund-transfer',
  '/downloads',
  '/brokerage-calculator',
  '/margin-calculator',
  '/sip-calculator',
  '/calculators',
  '/lumpsum-calculator',
  '/step-up-sip-calculator',
  '/past-value-calculator',
  '/swp-calculator',
  '/cagr-calculator',
  '/xirr-calculator',
  '/stock-average-calculator',
  '/capital-gains-tax-calculator',
  '/option-value-calculator',
  '/income-tax-calculator',
  '/tax-loss-harvesting-calculator',
  '/tax-saving-investments',
  '/team',
  '/contact',
  '/holidays',
  '/help',
  // Per-browser and noindex, so absent from the sitemap - but prerendered so a
  // direct visit or refresh gets a real page instead of the static 404.
  '/watchlist',
  '/portfolio',
  '/reports',
  '/careers',
  '/privacy-policy',
  '/cookie-policy',
  '/terms',
  '/disclaimer',
  '/investor-corner'
];

// Prerendered but deliberately absent from the sitemap. Vercel serves
// dist/404.html for any path matching no static file and no rewrite, replacing
// the old catch-all rewrite that answered every unknown URL with 200 + the
// homepage (a soft 404 that burns crawl budget). The route hits the React
// Router catch-all, so it renders NotFound -> SEOHead noindex and the file
// ships noindex,nofollow even if the status code ever regresses to 200.
const ERROR_ROUTE = '/404';

// Two levels deep like a company's page, but lists: an empty results week is a page, not a failure.
const WORLD_LIST_PAGES = new Set([...worldSectorRoutes(), ...worldListRoutes(), ...countryTabRoutes(), ...assetTabRoutes(), ...worldInvestorRoutes()]);

// Bounded on purpose. Two flakes in four back-to-back 169-route runs - a
// capture in neither state on ABB, a `ProtocolError: Runtime.callFunctionOn
// timed out` on BEL - both cleared on a second try, and 169 routes now gate a
// production deploy. A route that fails every attempt still fails the build, so
// this buys back transient puppeteer noise without becoming a way to mask a
// genuine capture failure. No concurrency: above 4 parallel pages capture
// completeness was measured to collapse silently.
// Four on the VPS: capture shares 4 vCPUs with the database and edge functions,
// and a busy moment can starve one page twice in a row.
const CAPTURE_ATTEMPTS = 4;
/**
 * With several pages open only one is in the foreground, and Chrome throttles
 * timers and animation frames in the rest. react-helmet-async flushes <head>
 * changes on a frame, so a background IPO page reached "ready" while still
 * carrying its noindex tag and failed every retry. Capture pages are never
 * really in the background, so nothing should be throttled.
 */
const NO_BACKGROUND_THROTTLING = [
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
];
/** Pages captured at once. Overridable for a slow machine: PRERENDER_CONCURRENCY=1. */
const CONCURRENCY = Math.max(1, Math.min(4, Number(process.env.PRERENDER_CONCURRENCY) || 3));
/** A short breather before a retry lets a momentarily busy server catch up. */
const RETRY_DELAY_MS = 3000;
/** How long the head (canonical + title) may take after the body is ready. */
const HEAD_WAIT_MS = 30000;

/** The investors index and the per-investor pages: data-list-state ready plus table rows. */
const isDealPartyRoute = (route) => route === '/bulk-block-deals/investors' || route.startsWith('/bulk-block-deals/investor/');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The raw build output of index.html, read before any capture. Captures overwrite
 * dist/index.html with the prerendered homepage, and serving THAT to every later
 * route booted each page with the homepage's head - its title and its canonical -
 * which Helmet only replaces a frame later. Every route now boots from this.
 */
let RAW_SHELL = '';
/** The <title> the raw shell ships with; only "/" may be captured with it. */
let GENERIC_TITLE = '';

/** One attempt on a fresh page. The page is always closed, success or not. */
async function captureOnce(browser, port, route) {
  const page = await browser.newPage();
  // Suppress console logs from the page
  page.on('console', () => {});
  // Tells the app it is being captured (src/lib/prerender.ts): interactive,
  // query-heavy panels stay out of the static HTML and off the database.
  await page.evaluateOnNewDocument(() => {
    window.__PRERENDER__ = true;
    // react-helmet-async writes <head> inside requestAnimationFrame, and headless
    // Chrome gives animation frames only to the tab in front. With several pages
    // captured at once the others rendered their body but never their head (no
    // title, no canonical) - the flags in NO_BACKGROUND_THROTTLING keep timers
    // running but not frames. Timers are never paused, so run frames on them.
    window.requestAnimationFrame = (callback) => setTimeout(() => callback(performance.now()), 16);
    window.cancelAnimationFrame = (id) => clearTimeout(id);
  });

  try {
    try {
      await page.goto(`http://localhost:${port}${route}`, {
        waitUntil: 'networkidle2', // More resilient than networkidle0
        timeout: 30000,
      });
    } catch (e) {
      console.warn(`Timeout or error on ${route}, proceeding to capture current DOM...`);
    }

    // networkidle2 is a heuristic about sockets, not about whether this page
    // has its data yet, and on a cold container the two come apart: the build
    // that broke shipped nothing because /stock/ABB - the FIRST stock route,
    // so the one paying for the cold JS parse and the first Supabase
    // round-trip - was still on its skeleton when the socket count went quiet.
    //
    // So wait for the condition the assertion below actually checks. The wait
    // is deliberately swallowed: when the state never settles we want
    // assertStockPageCaptured's specific message ("no data ... refusing to ship
    // a skeleton"), not a generic selector timeout that says nothing about why.
    if (route.startsWith('/stock/')) {
      await page
        .waitForSelector('[data-stock-state="ready"], [data-stock-state="unsynced"], [data-stock-state="lite"]', {
          timeout: 25000,
        })
        .catch(() => {});
    }

    // The IPO pages render from fetch-ipos and mark themselves ready; the
    // detail page is noindex until then, so capturing early would ship noindex.
    if (route.startsWith('/unlisted-space/')) {
      await page.waitForSelector('[data-unlisted-state="ready"]', { timeout: 25000 }).catch(() => {});
      await page
        .waitForFunction(() => !/noindex/i.test(document.querySelector('meta[name="robots"]')?.getAttribute('content') ?? ''), { timeout: 10000 })
        .catch(() => {});
    }
    if (route === '/ipo' || route === '/ipo-pipeline' || route.startsWith('/ipo/')) {
      await page.waitForSelector('[data-ipo-state="ready"]', { timeout: 25000 }).catch(() => {});
      // The data marker is set in the same render that drops noindex, but the
      // <head> update lands a frame later. Wait for it rather than capturing the
      // stale robots tag; a genuine failure still fails the assertion below.
      await page
        .waitForFunction(() => !/noindex/i.test(document.querySelector('meta[name="robots"]')?.getAttribute('content') ?? ''), { timeout: 10000 })
        .catch(() => {});
    }

    if (route === '/indices' || route === '/calendar' || route === '/connections' || route === '/large-holders' || route === '/insider-trades' || route === '/credit-ratings' || route === '/before-results' || route === '/commodities' || route === '/fii-dii-data' || route === '/mutual-funds' || route === '/nps' || route === '/reits' || route === '/orders-and-deals' || route.startsWith('/daily') || route.startsWith('/themes') || route === '/directors' || route === '/bonds' || route.startsWith('/bonds/') || route.startsWith('/indices/') || route.startsWith('/sectors/') || route.startsWith('/screens/') || isDealPartyRoute(route)) {
      await page.waitForSelector('[data-list-state="ready"]', { timeout: 25000 }).catch(() => {});
    }
    // Foreign prices come from a source that can be down. The page then says so and the
    // live app tries again, so unlike the lists above it is not a reason to fail the build.
    if (/^\/global-markets\/[^/]+$/.test(route) || WORLD_LIST_PAGES.has(route)) {
      await page.waitForSelector('[data-list-state="ready"], [data-list-state="failed"]', { timeout: 25000 }).catch(() => {});
    }
    // An index's or company's own page reads our database, which the route itself came from:
    // here a page without its figures is a failed capture, to be tried again.
    if (/^\/global-markets\/[^/]+\/[^/]+$/.test(route) && !WORLD_LIST_PAGES.has(route)) {
      await page.waitForSelector('[data-list-state="ready"]', { timeout: 25000 });
    }
    // Panels below the page's own data (results, red flags, peers, news) load
    // on their own queries. Wait until none is in flight so each is captured
    // with its content, not its skeleton. Swallowed like the waits above: a
    // panel that never loads simply renders nothing, which is safe to ship.
    await page
      .waitForFunction(() => {
        const qc = window.__PRERENDER_QC__;
        return !qc || (qc.isFetching() === 0 && qc.isMutating() === 0);
      }, { timeout: 20000, polling: 250 })
      .catch(() => {});
    // Helmet writes <head> a frame after the body settles. Wait until the head
    // names THIS page: its own canonical URL and a title other than the shell's.
    // A page that never gets there fails the assertion below and is retried.
    const checkCanonical = route !== ERROR_ROUTE;
    await page
      .waitForFunction(
        (wantCanonical, genericTitle, isHome, check) => {
          const link = document.querySelector('link[rel="canonical"]');
          if (!link) return false;
          if (check && decodeURIComponent(link.href) !== decodeURIComponent(wantCanonical)) return false;
          return isHome || document.title.trim() !== genericTitle.trim();
        },
        { timeout: HEAD_WAIT_MS },
        expectedCanonical(route),
        GENERIC_TITLE,
        route === '/',
        checkCanonical,
      )
      .catch(() => {});

    const state = await page.evaluate(() => window.__PRERENDER_STATE__?.() ?? null).catch(() => null);
    const html = shipPageState(cleanCapturedHtml(await page.content(), port, route), state);
    assertHeadCaptured(route, html, { genericTitle: GENERIC_TITLE, checkCanonical });
    if (route.startsWith('/stock/')) {
      assertStockPageCaptured(route, html);
    }
    if (route.startsWith('/unlisted-space/')) {
      assertUnlistedPageCaptured(route, html);
    }
    if (route.startsWith('/daily')) {
      assertDailyCaptured(route, html);
    }
    if (route === '/ipo' || route === '/ipo-pipeline' || route.startsWith('/ipo/')) {
      assertIpoPageCaptured(route, html);
    }
    if (route === '/indices' || route.startsWith('/indices/') || route.startsWith('/sectors/') || route.startsWith('/themes/') || isDealPartyRoute(route)) {
      assertListPageCaptured(route, html);
    }
    return html;
  } finally {
    // A page left open after a ProtocolError leaks a renderer for the rest of
    // the run, so this closes on the failure path too - which is also what
    // makes the next attempt a genuinely fresh one.
    await page.close().catch(() => {});
  }
}

async function captureWithRetry(browser, port, route) {
  let lastError;
  for (let attempt = 1; attempt <= CAPTURE_ATTEMPTS; attempt += 1) {
    try {
      return await captureOnce(browser, port, route);
    } catch (error) {
      lastError = error;
      if (attempt < CAPTURE_ATTEMPTS) {
        console.warn(
          `Attempt ${attempt}/${CAPTURE_ATTEMPTS} failed for ${route}: ${error.message} - retrying on a fresh page.`,
        );
        await sleep(RETRY_DELAY_MS);
      }
    }
  }
  throw new Error(
    `Prerender failed for ${route} after ${CAPTURE_ATTEMPTS} attempts: ${lastError.message}`,
  );
}

async function prerender() {
  console.log('Starting prerendering process...');

  // 1. Start a local static server to serve the built SPA
  RAW_SHELL = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');
  GENERIC_TITLE = RAW_SHELL.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? '';
  const app = express();
  // index: false - "/" must boot from the raw shell too, never a captured page.
  // The screener universe as one file (jobs/screener-universe.sh writes it outside the
  // release). Served here too, so each stock page reads one local file instead of
  // making four paged database reads per capture - the build's heaviest load.
  const universeFile = path.join(process.env.UNIVERSE_DIR || '/var/www/sphpnp-data', 'screener-universe.json');
  app.get('/data/screener-universe.json', (req, res, next) => (fs.existsSync(universeFile) ? res.sendFile(universeFile) : next()));
  app.use(express.static(DIST_DIR, { index: false }));
  // Fallback for SPA routing: always the raw shell read above, never the
  // dist/index.html the "/" capture overwrites (see RAW_SHELL).
  app.use((req, res) => {
    // A missing file (e.g. /insights.js, served by nginx in production, not from
    // dist/) must not get the HTML shell: the page would try to run HTML as a script.
    // Stock routes are exempt: BSE-only symbols carry a dot (/stock/NSE.BO).
    if (!req.path.startsWith('/stock/') && /\.[a-z0-9]+$/i.test(req.path)) {
      res.status(404).end();
      return;
    }
    res.type('html').send(RAW_SHELL);
  });

  const server = app.listen(0, async () => {
    const port = server.address().port;
    console.log(`Static server running on port ${port}`);

    try {
      // 2. Launch Puppeteer dynamically based on environment
      let browser;
      if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_VERSION) {
        console.log('Running on Vercel/Lambda, using @sparticuz/chromium');
        const puppeteer = (await import('puppeteer-core')).default;
        const chromium = (await import('@sparticuz/chromium')).default;
        browser = await puppeteer.launch({
          args: [...chromium.args, '--no-sandbox', '--disable-setuid-sandbox', ...NO_BACKGROUND_THROTTLING],
          defaultViewport: chromium.defaultViewport,
          executablePath: await chromium.executablePath(),
          headless: chromium.headless,
        });
      } else {
        console.log('Running locally, using standard puppeteer');
        const puppeteer = (await import('puppeteer')).default;
        browser = await puppeteer.launch({
          headless: "new",
          args: ['--no-sandbox', '--disable-setuid-sandbox', ...NO_BACKGROUND_THROTTLING]
        });
      }

      const stockRoutes = await fetchStockRoutes();
      console.log(`Derived ${stockRoutes.length} stock routes (large cap, F&O, midcap, and major smallcap) from screener_stocks.`);
      // Lighter pages for long-tail NSE securities (~2,400 symbols) are served dynamically via the client-side SPA shell.
      // Set PRERENDER_INCLUDE_LITE=1 to opt-in to prerendering all long-tail stocks.
      let liteRoutes = [];
      if (process.env.PRERENDER_INCLUDE_LITE === '1') {
        liteRoutes = await fetchLiteStockRoutes();
        console.log(`Derived ${liteRoutes.length} lighter stock routes from nse_securities (opt-in).`);
      } else {
        console.log(`Skipping ~2,400 long-tail lighter stock routes from build prerendering (served dynamically).`);
      }
      const ipoRoutes = await fetchIpoRoutes();
      console.log(`Derived ${ipoRoutes.length} IPO routes from ipos.`);
      const listRoutes = await fetchMarketListRoutes();
      console.log(`Derived ${listRoutes.length} index and sector list routes.`);
      const partyRoutes = await fetchDealPartyRoutes();
      console.log(`Derived ${partyRoutes.length} bulk and block deal investor routes (index plus top parties).`);
      const dailyRoutes = await fetchDailyRoutes();
      console.log(`Derived ${dailyRoutes.length} daily market routes.`);
      const unlistedRoutes = await fetchUnlistedRoutes();
      console.log(`Derived ${unlistedRoutes.length} unlisted company routes.`);
      const instrumentRoutes = await fetchInstrumentRoutes();
      console.log(`Derived ${instrumentRoutes.length} foreign index, company, commodity, currency and crypto routes.`);

      // New IPOs arrive several times a day, but pages are only prerendered on
      // deploy. vercel.json rewrites any /ipo/:slug without a file to this shell,
      // so an issue added since the last deploy is a 200 that renders in the
      // browser, not a 404. It is the raw build output - no canonical - copied
      // now, before the "/" capture below overwrites it. It carries noindex: the
      // same shell also answers mistyped or retired slugs, and without it every
      // one was an indexable copy of the homepage (a soft 404). A real new issue
      // becomes an indexable page at the next build (infra/vps/jobs/build-site.sh).
      const shell = RAW_SHELL.replace('<head>', '<head>\n    <meta name="robots" content="noindex, follow" />');
      fs.writeFileSync(path.join(DIST_DIR, 'ipo-shell.html'), shell);

      // The long-tail stocks get a static page with a real, indexable head (string
      // templating, no browser). Symbols captured by PRERENDER_INCLUDE_LITE=1 are
      // skipped: the capture writes those after this and wins anyway.
      const liteWritten = await writeLiteStockPages(RAW_SHELL, DIST_DIR, new Set(liteRoutes.map((r) => decodeURIComponent(r.slice('/stock/'.length)))));
      console.log(`Wrote ${liteWritten} static lighter stock pages.`);
      console.log(`Wrote ${writeWorldStockPages(RAW_SHELL, DIST_DIR, await fetchWorldStocks())} static pages for foreign companies.`);
      console.log(`Wrote ${writeFundPages(RAW_SHELL, DIST_DIR, await fetchFunds())} static mutual fund pages.`);
      console.log(`Wrote ${writeEtfPages(RAW_SHELL, DIST_DIR, await fetchEtfs())} static ETF pages.`);
      console.log(`Wrote ${writeNpsPages(RAW_SHELL, DIST_DIR, await fetchNpsFunds())} static NPS scheme pages.`);
      console.log(`Wrote ${writeTrustPages(RAW_SHELL, DIST_DIR, await fetchTrusts())} static REIT and InvIT pages.`);
      console.log(`Wrote ${writeDirectorPages(RAW_SHELL, DIST_DIR, await fetchDirectors())} static director pages.`);
      const forwarded = await writeRenamedStockPages(DIST_DIR, [...stockRoutes, ...(await fetchLiteStockRoutes())]);
      console.log(`Wrote ${forwarded} forwarding pages for renamed stocks.`);

      // Serial capture ran out Vercel's 45-minute build limit once the universe
      // reached 246 stocks and 105 IPOs (~397 routes at ~7s each: killed at
      // 394). A small worker pool brings that back to a fraction. It stays at 3:
      // above 4 parallel pages capture completeness was measured to collapse, and
      // every page still passes the same state assertions and bounded retries,
      // so a page that is not ready fails the build rather than shipping.
      // PRERENDER_ONLY=/,/screener captures just those routes, for checking a change locally.
      const only = process.env.PRERENDER_ONLY?.split(',').map((r) => r.trim()).filter(Boolean);
      const queue = only?.length ? only : [...routes, ...dailyRoutes, ...listRoutes, ...partyRoutes, ...unlistedRoutes, ...instrumentRoutes, ...stockRoutes, ...liteRoutes, ...ipoRoutes, ERROR_ROUTE];
      const total = queue.length;
      let next = 0;
      let done = 0;
      const started = Date.now();

      const worker = async () => {
        while (next < queue.length) {
          const route = queue[next++];
          console.log(`Prerendering ${route}...`);

          const html = await captureWithRetry(browser, port, route);

          // 3. Save to file. routeToFilePath decodes each segment so the file a
          // static host looks for after decoding the request path is the file we
          // actually wrote - see route-paths.mjs.
          const filePath = path.join(DIST_DIR, routeToFilePath(route));
          const dir = path.dirname(filePath);
          if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
          }

          fs.writeFileSync(filePath, html);
          done += 1;
          // t= lets the admin panel's deploy API work out pages per minute and time left.
          console.log(`Saved ${filePath} (${done}/${total}) t=${Date.now()}`);
        }
      };

      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, total) }, worker));
      console.log(`Captured ${total} routes in ${Math.round((Date.now() - started) / 1000)}s.`);

      await browser.close();
      console.log('Prerendering completed successfully.');
    } catch (error) {
      console.error('Error during prerendering:', error);
      process.exit(1);
    } finally {
      server.close();
    }
  });
}

prerender();
