// Submits all site URLs to IndexNow (Bing, Yandex, etc.) after every production deploy.
// Google does not use IndexNow; it reads sitemap.xml (declared in robots.txt).

import fs from 'fs';
import { batches } from './lib/batches.mjs';

const HOST = 'www.sphpnp.com';
const KEY  = 'f9f4dc4ccac44b7ba7c91c6bce9d00c1';
const BASE = `https://${HOST}`;

// Every URL in the sitemap (stock and IPO pages included), not a hand-kept list.
// generate-sitemap.js runs just before this in postbuild.
const sitemap = fs.readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8');
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);

/** IndexNow answers 400 to a longer list. */
const MAX_URLS = 10_000;

async function submit() {
  try {
    for (const urlList of batches(urls, MAX_URLS)) {
      const res = await fetch('https://api.indexnow.org/indexnow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `${BASE}/${KEY}.txt`, urlList }),
      });
      console.log(`IndexNow: ${res.ok ? `${urlList.length} URLs submitted ✅` : `Error ${res.status} for ${urlList.length} URLs`}`);
    }
  } catch (e) {
    console.warn('IndexNow submission failed (non-fatal):', e.message);
  }
}

submit();
