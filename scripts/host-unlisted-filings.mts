// BSE filings of unlisted companies whose bonds are listed there, read from the VPS host and
// handed to sync-unlisted-registers ("bse-filings"), which parses and stores them.
//
// The same split, and for the same reason, as host-bse-announcements.mts: api.bseindia.com
// refuses the edge runtime's fetch and answers Node's. Which companies: every name on the
// unlisted list whose bonds BSE lists. BSE serves announcements by scrip code, and any one of
// a company's bond codes returns all of the company's filings.

import { BSE_HEADERS, bseAnnouncementsUrl } from "../supabase/functions/_shared/bse.ts";
import { companyKey } from "../supabase/functions/_shared/unlisted-sources.ts";

const API = process.env.SUPABASE_API_URL ?? "http://127.0.0.1:8000";
const ANON_KEY = process.env.SUPABASE_ANON_KEY ?? "";
const SYNC_SECRET = process.env.MARKET_SYNC_SECRET ?? "";
const DAYS = Number(process.env.DAYS ?? 10);
const BONDS_URL = "https://api.bseindia.com/BseIndiaAPI/api/ListofScripData/w?Group=&Scripcode=&industry=&segment=Debentures%20and%20Bonds&status=Active";
const PACE_MS = 1_000;
const ATTEMPTS = 4;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const message = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** BSE's servers now and then send a header Node's parser rejects; the next one answers. */
async function bse(url: string): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: BSE_HEADERS, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt === ATTEMPTS) throw err;
      await sleep(PACE_MS * attempt);
    }
  }
}

const headers = { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}`, "Content-Type": "application/json" };

async function unlistedSlugs(): Promise<Set<string>> {
  const res = await fetch(`${API}/rest/v1/unlisted_market_quotes?select=company_name&limit=1000`, { headers, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`company list HTTP ${res.status}`);
  return new Set(((await res.json()) as { company_name: string }[]).map((r) => companyKey(r.company_name)).filter(Boolean));
}

async function bondCodes(slugs: Set<string>): Promise<Map<string, string>> {
  const list = await bse(BONDS_URL);
  if (!Array.isArray(list) || list.length === 0) throw new Error("BSE bond list is empty");
  const codes = new Map<string, string>();
  for (const row of list as { Issuer_Name?: string; SCRIP_CD?: string }[]) {
    const slug = companyKey(row.Issuer_Name ?? "");
    if (slugs.has(slug) && /^\d{6}$/.test(row.SCRIP_CD ?? "") && !codes.has(slug)) codes.set(slug, row.SCRIP_CD as string);
  }
  return codes;
}

async function ingest(slug: string, page: unknown): Promise<number> {
  const res = await fetch(`${API}/functions/v1/sync-unlisted-registers`, {
    method: "POST", headers: { ...headers, "x-sync-secret": SYNC_SECRET },
    body: JSON.stringify({ dataset: "bse-filings", slug, page }), signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`ingest HTTP ${res.status}`);
  return Number(((await res.json()) as { stored?: number }).stored ?? 0);
}

const codes = await bondCodes(await unlistedSlugs()).catch((err) => {
  console.log(`failed: ${message(err)}`);
  process.exit(1);
});
const to = new Date();
const from = new Date(to.getTime() - DAYS * 86_400_000);
let stored = 0;
const failed: string[] = [];
for (const [slug, code] of codes) {
  await sleep(PACE_MS);
  try {
    stored += await ingest(slug, await bse(bseAnnouncementsUrl(code, from, to)));
  } catch (err) {
    failed.push(`${slug}: ${message(err)}`);
  }
}
console.log(`${codes.size} companies with BSE bonds, ${stored} filings stored, ${failed.length} failed${failed.length ? ` (${failed.join("; ")})` : ""}`);
if (codes.size === 0 || failed.length === codes.size) process.exitCode = 1;
