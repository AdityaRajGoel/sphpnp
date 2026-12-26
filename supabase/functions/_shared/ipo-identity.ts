// Keeps one stored row per IPO across runs.
//
// reconcileIpos merges the sources within a run, but that alone is not enough:
// the plain cron sees only IPO Watch while the browser run adds Chittorgarh and
// InvestorGain, and each could pick a different slug for the same issue. And
// before names were matched by ipoMatchKey, nine live issues were already
// stored twice. So sync-ipos, before writing, plans two things from what is
// already stored:
//
//   planIpoMerges - which duplicate rows fold into which surviving row, and
//                   which of the survivor's blank fields the duplicate can fill
//   resolveSlug   - which stored slug an incoming issue belongs to, so its URL
//                   and GMP history carry on rather than restarting
//
// Both are pure so the rules are unit tested; sync-ipos does the I/O.

import { canonicalIpoKey, cleanIpoName, ipoAbbreviationKey, ipoAliases, ipoMatchKey } from "./ipo-parse.ts";
import { advanceStatus } from "./ipo-status.ts";

import type { IpoStatus } from "./ipo-parse.ts";

/** A slug minted from a name that carried IPO Watch's status word (see STATUS_WORD). */
const STATUS_SLUG = /-?(?:upcoming|open|closed|listed)$/;

/** Columns a duplicate may contribute when the surviving row has none. */
export const FILLABLE = [
  "open_date", "close_date", "allotment_date", "listing_date",
  "price_band_min", "price_band_max", "lot_size", "issue_size_crore",
  "registrar", "rhp_url", "drhp_url",
  "subscription_qib", "subscription_nii", "subscription_retail",
  "listing_price", "listing_gain_pct", "detail_url",
] as const;

export type StoredIpo = {
  id: string;
  slug: string;
  name: string;
  created_at: string;
  status: IpoStatus;
} & { [K in (typeof FILLABLE)[number]]: string | number | null };

export type IpoMerge = {
  fromId: string;
  fromSlug: string;
  intoId: string;
  intoSlug: string;
  /** Fields to set on the surviving row, taken from the duplicate. */
  patch: Record<string, unknown>;
};

/**
 * Two rows can be one issue only if their open dates do not contradict each
 * other. The same name returning to market months or years later is a different
 * offering, and folding them together would graft one issue's GMP history onto
 * another's. A shift of a few days is the same issue rescheduled: Chittorgarh
 * moved Ravita Engineering Services from 13 to 14 Oct 2026 and the catalogue
 * grew a second row for it.
 */
const RESCHEDULE_DAYS = 30;
const DAY_MS = 86_400_000;
const compatible = (a: { open_date: string | number | null }, b: { open_date: string | number | null }) =>
  a.open_date === null || b.open_date === null ||
  Math.abs(Date.parse(`${a.open_date}T00:00:00Z`) - Date.parse(`${b.open_date}T00:00:00Z`)) <= RESCHEDULE_DAYS * DAY_MS;

/** The issue's number on the source's own page, which no renaming changes: ".../ipo/lohia-ipo/2574/" is "2574". */
const issueNumber = (row: { detail_url?: string | number | null }): string | null =>
  typeof row.detail_url === "string" ? /\/(\d+)\/?$/.exec(row.detail_url)?.[1] ?? null : null;

const aliasEntry = (row: { name: string; open_date?: string | number | null; close_date?: string | number | null; price_band_max?: string | number | null; lot_size?: string | number | null }) => ({
  name: row.name,
  open_date: typeof row.open_date === "string" ? row.open_date : null,
  close_date: typeof row.close_date === "string" ? row.close_date : null,
  price_band_max: row.price_band_max === null || row.price_band_max === undefined ? null : Number(row.price_band_max),
  lot_size: row.lot_size === null || row.lot_size === undefined ? null : Number(row.lot_size),
});

const groupByKey = (rows: StoredIpo[]): StoredIpo[][] => {
  const groups = new Map<string, StoredIpo[]>();
  const aliases = ipoAliases(rows.map(aliasEntry));
  // Rows on the same source issue are one group under the first one's name.
  const keyOfIssue = new Map<string, string>();
  for (const row of rows) {
    const issue = issueNumber(row);
    const named = canonicalIpoKey(row.name, aliases) || row.slug;
    const key = (issue && keyOfIssue.get(issue)) || named;
    if (issue) keyOfIssue.set(issue, key);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()];
};

/**
 * The first-seen row of each issue survives - it owns the URL that has been
 * public longest and, usually, the longest GMP history - and every later,
 * compatible duplicate folds into it.
 */
export function planIpoMerges(rows: StoredIpo[]): { merges: IpoMerge[]; survivors: StoredIpo[] } {
  const merges: IpoMerge[] = [];
  const survivors: StoredIpo[] = [];

  for (const group of groupByKey(rows)) {
    // Oldest first, but a slug minted from a status-polluted name ("hd-fire-protect-open")
    // never outranks a clean one, so the merge keeps the clean URL.
    const polluted = (row: StoredIpo) => (STATUS_SLUG.test(row.slug) ? 1 : 0);
    const ordered = [...group].sort((a, b) =>
      polluted(a) - polluted(b) || a.created_at.localeCompare(b.created_at) || a.slug.localeCompare(b.slug));
    const keepers: StoredIpo[] = [];
    for (const row of ordered) {
      const keeper = keepers.find((k) => compatible(k, row));
      if (!keeper) {
        // A copy, so filling it in below never touches the caller's rows.
        keepers.push({ ...row });
        continue;
      }
      const patch: Record<string, unknown> = {};
      for (const field of FILLABLE) {
        if (keeper[field] === null && row[field] !== null) patch[field] = row[field];
      }
      const status = advanceStatus(keeper.status, row.status);
      if (status !== keeper.status) patch.status = status;
      merges.push({ fromId: row.id, fromSlug: row.slug, intoId: keeper.id, intoSlug: keeper.slug, patch });
      // Later duplicates in the same group see the filled-in keeper.
      Object.assign(keeper, patch);
    }
    survivors.push(...keepers);
  }
  return { merges, survivors };
}

/**
 * The slug an incoming issue should be written under: an existing row's when
 * one is the same issue, otherwise its own.
 */
export function resolveSlug(
  incoming: { slug: string; name: string; open_date: string | null; close_date?: string | null; price_band_max?: number | null; lot_size?: number | null; detail_url?: string | null },
  survivors: StoredIpo[],
): string {
  const issue = issueNumber(incoming);
  const sameIssue = issue ? survivors.find((row) => issueNumber(row) === issue) : undefined;
  if (sameIssue) return sameIssue.slug;
  const aliases = ipoAliases([aliasEntry(incoming), ...survivors.map(aliasEntry)]);
  const key = canonicalIpoKey(incoming.name, aliases) || incoming.slug;
  const match = survivors.find((row) => (canonicalIpoKey(row.name, aliases) || row.slug) === key && compatible(row, incoming));
  return match?.slug ?? incoming.slug;
}

/**
 * Source rows renamed to the stored issue they match, before reconciling.
 *
 * reconcileIpos groups by name, and a source with a short name and no lot size
 * on the other side ("Zetwerk" vs Chittorgarh's "Zetwerk Manufacturing
 * Business") stays a separate entry; both then resolve to the stored slug, and
 * one upsert carrying a slug twice fails outright. The stored row has the lot
 * size and price the match needs, so identity is settled against it first.
 */
export function adoptStoredIdentity<T extends Omit<Parameters<typeof resolveSlug>[0], "open_date"> & { open_date?: string | null }>(
  rows: T[],
  survivors: StoredIpo[],
): T[] {
  const bySlug = new Map(survivors.map((row) => [row.slug, row]));
  return rows.map((row) => {
    const match = bySlug.get(resolveSlug({ ...row, open_date: row.open_date ?? null }, survivors));
    return match && match.slug !== row.slug ? { ...row, slug: match.slug, name: match.name } : row;
  });
}

/**
 * The name to write for an issue already on record. A source that truncates
 * ("Manipal Payment") must not overwrite the full name another source gave
 * ("Manipal Payment and Identity Solutions"), or the page title flips with
 * every run that lacks the fuller source.
 */
export function preferFullName(incoming: string, stored: string | null | undefined): string {
  if (!stored) return cleanIpoName(incoming);
  const inKey = ipoMatchKey(incoming);
  const storedKey = ipoMatchKey(stored);
  // A stored full name also outranks the abbreviation it spells out ("OYO" for "Oravel Stays (OYO)").
  const keepStored = Boolean(inKey) &&
    ((storedKey.length > inKey.length && storedKey.startsWith(inKey)) || ipoAbbreviationKey(stored) === inKey);
  // Cleaned on the way out: a source's doubled "Oravel Stays (Oravel Stays (OYO))" was stored as-is (11 Dec 2026).
  return cleanIpoName(keepStored ? stored : incoming);
}
