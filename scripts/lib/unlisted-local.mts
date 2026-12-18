// Pure helpers for scripts/fetch-unlisted-profiles-local.mts. The URL filter and the row
// shape mirror supabase/functions/sync-unlisted-profiles/index.ts (source "a").
import { companyKey } from "../../supabase/functions/_shared/unlisted-sources.ts";
import type { ParsedProfile } from "../../supabase/functions/_shared/unlisted-profile.ts";

export const SOURCE_A_SITEMAP = "https://www.incredunlisted.com/sitemap.xml";

export function acceptsSourceA(u: URL): boolean {
  return u.hostname === "www.incredunlisted.com" && /^\/[A-Za-z0-9]+\/[a-z0-9-]+\/?$/.test(u.pathname) && !u.search;
}

/** Company page URLs from the sitemap XML, de-duplicated, in order. */
export function sitemapCompanyUrls(xml: string): string[] {
  const seen = new Set<string>();
  for (const m of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
    try {
      const u = new URL(m[1].replace(/&amp;/g, "&"));
      if (acceptsSourceA(u)) seen.add(u.toString());
    } catch { /* a malformed entry is skipped */ }
  }
  return [...seen];
}

export interface ProfileRow {
  page_url: string;
  source: "a";
  isin: string | null;
  name_key: string;
  profile: unknown;
  fetched_at: string;
}

/** The row the function would upsert, or null when the page parsed to nothing. */
export function shapeRow(url: string, parsed: ParsedProfile | null, now = new Date()): ProfileRow | null {
  const nameKey = parsed ? companyKey(parsed.name) : "";
  if (!parsed || !nameKey) return null;
  return { page_url: url, source: "a", isin: parsed.isin, name_key: nameKey, profile: parsed.profile, fetched_at: now.toISOString() };
}
