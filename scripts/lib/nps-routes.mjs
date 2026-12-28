import fs from 'fs';
import path from 'path';
import { npsDescription, npsFunds, npsPath, npsTitle } from '../../supabase/functions/_shared/nps-text.ts';
import { escapeHtml, fillShell, pages } from './lite-stock-page.mjs';
import { routeToFilePath } from './route-paths.mjs';
import { readSupabaseConfig } from './stock-routes.mjs';

/** Static pages for the ~150 NPS schemes (no browser), as etf-routes.mjs does for ETFs: a real head and the stored figures. */
const SITE = 'https://www.sphpnp.com';
const NUMBERS = ['nav', 'ret_1d', 'ret_1m', 'ret_3m', 'ret_6m', 'ret_1y', 'ret_3y', 'ret_5y'];

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

export const npsRoute = (fund) => npsPath(fund.slug);

export const npsFrom = (rows) => npsFunds(rows.filter((r) => Number(r.nav) > 0).map((r) => ({ ...r, ...Object.fromEntries(NUMBERS.map((k) => [k, num(r[k])])) })));

export function renderNpsPage(shell, fund) {
  const description = npsDescription(fund);
  const noscript = `<noscript>
      <h1>${escapeHtml(fund.name)}</h1>
      <p>${escapeHtml(description)} A National Pension System scheme run by ${escapeHtml(fund.plans[0].pfm)}. For information only, not investment advice.</p>
      <nav>
        <ul>
          <li><a href="/nps">Every NPS scheme</a></li>
          <li><a href="/mutual-funds">Mutual funds by category</a></li>
          <li><a href="/tax-saving-investments">Tax-saving investments</a></li>
        </ul>
      </nav>
    </noscript>`;
  return fillShell(shell, { title: npsTitle(fund), description, url: `${SITE}${npsRoute(fund)}` }, noscript, fund.name);
}

export async function fetchNpsFunds() {
  const { url, key } = readSupabaseConfig();
  const funds = npsFrom(await pages('nps_scheme_returns?select=*&order=scheme_id', { apikey: key, Authorization: `Bearer ${key}` }, url));
  if (funds.length === 0) throw new Error('No NPS schemes in nps_scheme_returns');
  return funds;
}

/** Writes dist/nps/<slug>.html for each; returns how many. */
export function writeNpsPages(shell, distDir, funds) {
  for (const fund of funds) {
    const file = path.join(distDir, routeToFilePath(npsRoute(fund)));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, renderNpsPage(shell, fund));
  }
  return funds.length;
}
