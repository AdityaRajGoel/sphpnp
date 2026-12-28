import fs from 'fs';
import path from 'path';
import { directorDescription, directorPath, directorTitle, isIndexed, plainCompany } from '../../supabase/functions/_shared/directors.ts';
import { escapeHtml, fillShell, pages } from './lite-stock-page.mjs';
import { routeToFilePath } from './route-paths.mjs';
import { readSupabaseConfig } from './stock-routes.mjs';

/**
 * Static pages for the ~2,300 people on two or more listed boards (no browser). Someone on one
 * board has a page too, but it says no more than the company's own, so it gets no file and
 * stays out of the sitemap.
 */
const SITE = 'https://www.sphpnp.com';
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const directorRoute = (director) => directorPath(director.slug);
export const directorsFrom = (rows) => rows.filter((r) => SLUG.test(r.slug ?? '') && r.name && isIndexed(r) && Array.isArray(r.seats));

export function renderDirectorPage(shell, director) {
  const description = directorDescription(director);
  const boards = director.seats
    .map((s) => `<li><a href="/stock/${encodeURIComponent(s.symbol)}">${escapeHtml(plainCompany(s.company))}</a>${s.category || s.roles?.length ? `: ${escapeHtml([...(s.roles ?? []), s.category].filter(Boolean).join(', '))}` : ''}</li>`)
    .join('\n          ');
  const noscript = `<noscript>
      <h1>${escapeHtml(director.name)}</h1>
      <p>${escapeHtml(description)} From the companies' governance reports to NSE.</p>
      <nav>
        <ul>
          ${boards}
          <li><a href="/directors">Directors of listed companies</a></li>
        </ul>
      </nav>
    </noscript>`;
  return fillShell(shell, { title: directorTitle(director.name), description, url: `${SITE}${directorRoute(director)}` }, noscript, director.slug);
}

export async function fetchDirectors() {
  const { url, key } = readSupabaseConfig();
  const directors = directorsFrom(await pages('directors?select=slug,name,boards,seats&boards=gt.1&order=slug', { apikey: key, Authorization: `Bearer ${key}` }, url));
  if (directors.length === 0) throw new Error('No directors in the directors table: run sync-stock-filings {"dataset":"directors"} first');
  return directors;
}

/** Writes dist/directors/<slug>.html for each; returns how many. */
export function writeDirectorPages(shell, distDir, directors) {
  for (const director of directors) {
    const file = path.join(distDir, routeToFilePath(directorRoute(director)));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, renderDirectorPage(shell, director));
  }
  return directors.length;
}
