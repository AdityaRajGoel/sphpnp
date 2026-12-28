import fs from 'fs';
import path from 'path';
import { cleanFundName } from '../../supabase/functions/_shared/mf-category.ts';
import { isCurrent, plansOf, usualNavDate } from '../../supabase/functions/_shared/mf-funds.ts';
import { escapeHtml, fillShell, pages } from './lite-stock-page.mjs';
import { routeToFilePath } from './route-paths.mjs';
import { readSupabaseConfig } from './stock-routes.mjs';

/**
 * Static pages for the ~1,800 mutual funds (no browser; listed ETFs have theirs from etf-routes.mjs): a real head and the stored
 * figures, cut from the app's own shell. The browser build would need three quarters of
 * an hour more for them. The app boots over each page and draws the rest.
 */
const SITE = 'https://www.sphpnp.com';
const TITLE_MAX = 60;
const COLUMNS = 'scheme_code,scheme_name,slug,amc,fund_category,plan,nav,nav_date,ret_1y,ret_3y,ret_5y';
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const fundRoute = (fund) => `/mutual-funds/${fund.slug}`;

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const signed = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}%`;
const navText = (v) => `₹${v.toLocaleString('en-IN', { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;

/** Copy of fundTitle in src/lib/fund-page.ts, which imports the browser's database client; a test holds them together. */
export function fundTitle(name) {
  const fits = [`${name}: NAV, Returns & Category Median`, `${name}: NAV and Returns`, `${name}: NAV`, name].find((t) => t.length <= TITLE_MAX);
  return fits ?? name.slice(0, TITLE_MAX + 1).replace(/\s+\S*$/, '');
}

/** One entry per address: the plan the page opens on, without funds that stopped publishing a NAV. */
export function fundsFrom(rows) {
  const usual = usualNavDate(rows);
  if (!usual) return [];
  const bySlug = new Map();
  for (const r of rows) {
    if (!SLUG.test(r.slug ?? '') || !isCurrent(r, usual)) continue;
    bySlug.set(r.slug, [...(bySlug.get(r.slug) ?? []), { ...r, nav: Number(r.nav), ret_1y: num(r.ret_1y), ret_3y: num(r.ret_3y), ret_5y: num(r.ret_5y) }]);
  }
  return [...bySlug.values()].map((plans) => { const { direct, regular } = plansOf(plans); return direct ?? regular; }).sort((a, b) => a.slug.localeCompare(b.slug));
}

export function renderFundPage(shell, fund) {
  const name = cleanFundName(fund.scheme_name);
  const returns = [[fund.ret_1y, 'in a year'], [fund.ret_3y, 'a year over three years'], [fund.ret_5y, 'a year over five years']]
    .filter(([v]) => v !== null).map(([v, over]) => `${signed(v)} ${over}`);
  const nav = `NAV ${navText(fund.nav)} on ${day(fund.nav_date)}`;
  const description = [`${name}: ${nav}`, returns.at(-1) ? `, ${returns.at(-1)}` : '', '.'].join('');
  const noscript = `<noscript>
      <h1>${escapeHtml(name)}</h1>
      <p>${escapeHtml(name)}${fund.amc ? ` from ${escapeHtml(fund.amc)}` : ''} is in the ${escapeHtml(fund.fund_category)} category. ${escapeHtml(nav)}.${returns.length ? ` Its NAV changed ${escapeHtml(returns.join(', '))}.` : ''}</p>
      <nav>
        <ul>
          <li><a href="/mutual-funds">Mutual funds by category</a></li>
          <li><a href="/etfs">Exchange-traded funds</a></li>
          <li><a href="/sip-calculator">SIP calculator</a></li>
        </ul>
      </nav>
    </noscript>`;
  return fillShell(shell, { title: fundTitle(name), description, url: `${SITE}${fundRoute(fund)}` }, noscript, fund.slug);
}

export async function fetchFunds() {
  const { url, key } = readSupabaseConfig();
  const rows = await pages(`mf_schemes?select=${COLUMNS}&slug=not.is.null&nse_symbol=is.null&order=scheme_code`, { apikey: key, Authorization: `Bearer ${key}` }, url);
  const funds = fundsFrom(rows);
  if (funds.length === 0) throw new Error('No fund addresses in mf_schemes: run sync-mf-schemes {"part":"latest"} first');
  return funds;
}

/** Writes dist/mutual-funds/<fund>.html for each; returns how many. */
export function writeFundPages(shell, distDir, funds) {
  for (const fund of funds) {
    const file = path.join(distDir, routeToFilePath(fundRoute(fund)));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, renderFundPage(shell, fund));
  }
  return funds.length;
}
