import fs from 'fs';
import path from 'path';
import { etfDescription, etfName, etfTitle, navDay, paysOut, usablePremium } from '../../supabase/functions/_shared/etf-text.ts';
import { escapeHtml, fillShell, pages } from './lite-stock-page.mjs';
import { routeToFilePath } from './route-paths.mjs';
import { readSupabaseConfig } from './stock-routes.mjs';

/** Static pages for the ~370 ETFs on NSE (no browser), as fund-routes.mjs does for funds: a real head and the stored figures. */
const SITE = 'https://www.sphpnp.com';
const SYMBOL = /^[A-Z0-9&-]+$/;
const NUMBERS = ['price', 'nav', 'premium_pct', 'fund_nav', 'ret_1y', 'ret_3y', 'ret_5y'];
const COLUMNS = `symbol,name,amc,kind,tracks,underlying,nav_date,fund_nav_date,${NUMBERS.join(',')}`;

export const etfRoute = (etf) => `/etfs/${etf.symbol}`;

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const signed = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}%`;
const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const rupees = (v, digits) => `₹${v.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

export const etfsFrom = (rows) =>
  rows.filter((r) => SYMBOL.test(r.symbol ?? '') && Number(r.price) > 0).map((r) => ({ ...r, ...Object.fromEntries(NUMBERS.map((k) => [k, num(r[k])])) }));

export function renderEtfPage(shell, etf) {
  const name = etfName(etf);
  const gap = usablePremium(etf.premium_pct, etf.nav);
  const returns = paysOut(etf) ? [] : [[etf.ret_1y, 'in a year'], [etf.ret_3y, 'a year over three years'], [etf.ret_5y, 'a year over five years']]
    .filter(([v]) => v !== null).map(([v, over]) => `${signed(v)} ${over}`);
  const facts = [
    `${name} (${etf.symbol}) is an exchange-traded fund on NSE${etf.amc ? ` from ${etf.amc}` : ''}${etf.underlying ? `. It follows ${etf.underlying}` : ''}.`,
    `Price ${rupees(etf.price, 2)}${etf.nav === null ? '' : `, NAV ${rupees(etf.nav, 4)}${navDay(etf) ? ` on ${day(navDay(etf))}` : ''}`}${gap === null ? '' : `, ${signed(gap)} against NAV`}.`,
    returns.length ? `Its NAV changed ${returns.join(', ')}.` : '',
  ].filter(Boolean).join(' ');
  const noscript = `<noscript>
      <h1>${escapeHtml(name)}</h1>
      <p>${escapeHtml(facts)} For information only, not investment advice.</p>
      <nav>
        <ul>
          <li><a href="/etfs">Every ETF on NSE</a></li>
          <li><a href="/mutual-funds">Mutual funds by category</a></li>
          <li><a href="/indices">Indian indices</a></li>
        </ul>
      </nav>
    </noscript>`;
  return fillShell(shell, { title: etfTitle(etf), description: etfDescription(etf), url: `${SITE}${etfRoute(etf)}` }, noscript, etf.symbol);
}

export async function fetchEtfs() {
  const { url, key } = readSupabaseConfig();
  const etfs = etfsFrom(await pages(`etf_overview?select=${COLUMNS}&order=symbol`, { apikey: key, Authorization: `Bearer ${key}` }, url));
  if (etfs.length === 0) throw new Error('No ETFs in etf_overview: run sync-market-data {"dataset":"etfs"} first');
  return etfs;
}

/** Writes dist/etfs/<SYMBOL>.html for each; returns how many. */
export function writeEtfPages(shell, distDir, etfs) {
  for (const etf of etfs) {
    const file = path.join(distDir, routeToFilePath(etfRoute(etf)));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, renderEtfPage(shell, etf));
  }
  return etfs.length;
}
