import type { DetailSection } from "./ipo-detail.ts";

/**
 * Listing-day figures from the issue pages themselves, for issues that list only on BSE
 * (most SME issues, and NSE itself), which the NSE bars behind ipo-listing.ts never see.
 *
 * - "own": the issue's page has a "Listing Day Trading Information" table, one column per
 *   exchange (Open, Last Trade, Final Issue Price). NSE is preferred when both are there, to
 *   agree with the NSE special pre-open price used elsewhere.
 * - "peers": the issue's page was never read after listing, but a later issue in the same
 *   industry lists it under "Recently Listed IPOs" with its listing-day close and its last
 *   price. No open price is given there, so the listing price stays unknown.
 */

export type ListingFigures = {
  source: "own" | "peers";
  /** "BSE", "BSE SME", "NSE", "NSE SME"; null when the peers table does not say. */
  exchange: string | null;
  issue_price: number;
  open: number | null;
  close: number | null;
  latest: number | null;
  /** The date the page showing `latest` was read, YYYY-MM-DD. */
  latest_date: string | null;
};

export type PeerListing = { close: number | null; latest: number | null; issue_price: number | null; read_on: string };

const LISTING_DAY = /listing day/i;
const RECENTLY_LISTED = /^recently listed ipos/i;

/** "₹ 1,234.50" -> 1234.5; null when there is no positive number. */
function rupees(cell: string | undefined): number | null {
  const n = Number((cell ?? "").replace(/[₹,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** "Vectras Enprocon Ltd." and "Vectras Enprocon IPO" -> "vectras enprocon". */
export function ipoNameKey(name: string): string {
  return name.toLowerCase()
    .replace(/&amp;/g, "&")
    .replace(/\b(ipo|sme|ltd|limited|pvt|private)\b\.?/g, " ")
    .replace(/[^a-z0-9&]+/g, " ")
    .trim();
}

/** The issue's own listing-day table, NSE column first; null without one. */
export function ownListingDay(sections: readonly DetailSection[]): Omit<ListingFigures, "latest" | "latest_date"> | null {
  for (const section of sections) {
    if (!LISTING_DAY.test(section.title)) continue;
    for (const table of section.tables) {
      const header = table[0] ?? [];
      const row = (label: RegExp) => table.find((r) => label.test(r[0] ?? ""));
      const issue = row(/issue price/i), open = row(/^open/i), last = row(/^(last trade|close)/i);
      if (!issue || !open) continue;
      const columns = header.map((h, i) => ({ h: h.trim(), i })).slice(1).filter((c) => c.h);
      const ordered = [...columns.filter((c) => /^nse/i.test(c.h)), ...columns.filter((c) => !/^nse/i.test(c.h))];
      for (const { h, i } of ordered) {
        const issuePrice = rupees(issue[i]);
        const openPrice = rupees(open[i]);
        if (issuePrice && openPrice) return { source: "own", exchange: h, issue_price: issuePrice, open: openPrice, close: rupees(last?.[i]) };
      }
    }
  }
  return null;
}

/** Every issue named in a "Recently Listed IPOs" table, keyed by ipoNameKey; the newest reading wins. */
export function peerListings(pages: ReadonlyArray<{ sections: readonly DetailSection[]; read_on: string }>): Map<string, PeerListing> {
  const out = new Map<string, PeerListing>();
  for (const page of pages) {
    for (const section of page.sections) {
      if (!RECENTLY_LISTED.test(section.title)) continue;
      for (const table of section.tables) {
        const header = (table[0] ?? []).map((h) => h.toLowerCase());
        const col = (label: RegExp) => header.findIndex((h) => label.test(h));
        const name = col(/^company/), close = col(/listing day close/), latest = col(/^ltp/), issue = col(/issue price/);
        if (name < 0 || close < 0) continue;
        for (const r of table.slice(1)) {
          const key = ipoNameKey(r[name] ?? "");
          const prior = out.get(key);
          if (!key || (prior && prior.read_on >= page.read_on)) continue;
          out.set(key, { close: rupees(r[close]), latest: latest < 0 ? null : rupees(r[latest]), issue_price: issue < 0 ? null : rupees(r[issue]), read_on: page.read_on });
        }
      }
    }
  }
  return out;
}

/** The figures for one listed issue: its own table first, then the peers tables. */
export function listingFigures(
  issue: { name: string; sections: readonly DetailSection[] | null; issue_price: number | null },
  peers: ReadonlyMap<string, PeerListing>,
): ListingFigures | null {
  const peer = peers.get(ipoNameKey(issue.name)) ?? null;
  const own = issue.sections ? ownListingDay(issue.sections) : null;
  if (own) return { ...own, latest: peer?.latest ?? null, latest_date: peer?.latest ? peer.read_on : null };
  const issuePrice = issue.issue_price ?? peer?.issue_price ?? null;
  if (!peer || !issuePrice || (!peer.close && !peer.latest)) return null;
  return { source: "peers", exchange: null, issue_price: issuePrice, open: null, close: peer.close, latest: peer.latest, latest_date: peer.latest ? peer.read_on : null };
}

const pct = (now: number | null, base: number) => (now === null ? null : (now / base - 1) * 100);

/** The fetch-ipos payload fields these figures fill, in the shape the NSE bars give them. */
export function listingFields(f: ListingFigures) {
  return {
    listing_price: f.open,
    listing_gain_pct: pct(f.open, f.issue_price),
    listing_day_close: f.close,
    listing_day_close_gain_pct: pct(f.close, f.issue_price),
    latest_close: f.latest,
    latest_close_date: f.latest_date,
    gain_since_issue_pct: pct(f.latest, f.issue_price),
    listing_exchange: f.exchange,
  };
}
