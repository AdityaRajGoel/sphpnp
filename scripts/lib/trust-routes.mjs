import fs from 'fs';
import path from 'path';
import { KIND_LONG, trustDescription, trustPath, trustTitle } from '../../supabase/functions/_shared/trust-text.ts';
import { escapeHtml, fillShell, pages } from './lite-stock-page.mjs';
import { routeToFilePath } from './route-paths.mjs';
import { readSupabaseConfig } from './stock-routes.mjs';

/** Static pages for the ~20 REITs and InvITs on NSE (no browser), as etf-routes.mjs does for ETFs. */
const SITE = 'https://www.sphpnp.com';
const SYMBOL = /^[A-Z0-9&-]+$/;

export const trustRoute = (trust) => trustPath(trust.symbol);

export const trustsFrom = (rows) =>
  rows.filter((r) => SYMBOL.test(r.symbol ?? '') && Number(r.price) > 0).map((r) => ({ ...r, price: Number(r.price), paid_1y: Number(r.paid_1y ?? 0), payouts_1y: Number(r.payouts_1y ?? 0) }));

export function renderTrustPage(shell, trust) {
  const description = trustDescription(trust);
  const noscript = `<noscript>
      <h1>${escapeHtml(trust.name)}</h1>
      <p>${escapeHtml(description)} ${escapeHtml(trust.symbol)} is ${trust.kind === 'invit' ? 'an' : 'a'} ${KIND_LONG[trust.kind]}. For information only, not investment advice.</p>
      <nav>
        <ul>
          <li><a href="/reits">Every REIT and InvIT on NSE</a></li>
          <li><a href="/bonds">Bonds on NSE</a></li>
          <li><a href="/etfs">ETFs on NSE</a></li>
        </ul>
      </nav>
    </noscript>`;
  return fillShell(shell, { title: trustTitle(trust), description, url: `${SITE}${trustRoute(trust)}` }, noscript, trust.symbol);
}

export async function fetchTrusts() {
  const { url, key } = readSupabaseConfig();
  const trusts = trustsFrom(await pages('trust_overview?select=symbol,kind,name,price,paid_1y,payouts_1y&order=symbol', { apikey: key, Authorization: `Bearer ${key}` }, url));
  if (trusts.length === 0) throw new Error('No trusts in trust_overview: run sync-market-data {"dataset":"trusts"} first');
  return trusts;
}

/** Writes dist/reits/<SYMBOL>.html for each; returns how many. */
export function writeTrustPages(shell, distDir, trusts) {
  for (const trust of trusts) {
    const file = path.join(distDir, routeToFilePath(trustRoute(trust)));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, renderTrustPage(shell, trust));
  }
  return trusts.length;
}
