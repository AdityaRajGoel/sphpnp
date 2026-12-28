/**
 * FAQ and Dataset markup for one IPO page.
 *
 * The questions are the ones people actually ask an assistant about an issue -
 * price band, dates, lot size, minimum investment, listing gain - and each is
 * answered only where the catalogue has the figure. An issue that has not
 * listed gets no listing answer rather than an empty one.
 */
import type { Ipo } from "@/lib/ipo";
import { formatDate, formatRupees } from "@/lib/ipo";
import { companyPromoters, PROSPECTUS_NAME } from "@/lib/ipo-company";
import { istDay, signedPct } from "@/lib/seo-title";
import { signedPercent } from "@/lib/format-market";

export type FaqItem = { question: string; answer: string };

const band = (ipo: Ipo) => {
  const { price_band_min: lo, price_band_max: hi } = ipo;
  if (lo === null && hi === null) return null;
  if (lo !== null && hi !== null && lo !== hi) return `${formatRupees(lo)} to ${formatRupees(hi)}`;
  return formatRupees(hi ?? lo);
};

/** "The issue opens on ..." before listing; once listed, the same dates in the past tense. */
function biddingAnswer(ipo: Ipo): string {
  if (ipo.status === "listed" && ipo.open_date && ipo.close_date) {
    return `Bidding ran from ${formatDate(ipo.open_date)} to ${formatDate(ipo.close_date)}.`;
  }
  const listing = ipo.listing_date ? `, with listing expected on ${formatDate(ipo.listing_date)}` : "";
  return `The issue opens on ${formatDate(ipo.open_date)} and closes on ${formatDate(ipo.close_date)}${listing}.`;
}

/** Allotment and listing dates, the promoters and the board: each only where the record has it. */
function dateAndPeopleItems(ipo: Ipo): FaqItem[] {
  const promoters = companyPromoters(ipo.details?.sections ?? []);
  const facts = ipo.company_facts ?? null;
  const listed = ipo.status === "listed";
  const dates = ipo.allotment_date && ipo.listing_date
    ? listed
      ? `Allotment was on ${formatDate(ipo.allotment_date)} and the shares listed on ${formatDate(ipo.listing_date)}.`
      : `Allotment is due on ${formatDate(ipo.allotment_date)} and listing on ${formatDate(ipo.listing_date)}. Holidays can move either date.`
    : null;
  const board = facts && facts.directors.length > 0
    ? `The ${PROSPECTUS_NAME[facts.document_kind]} names ${facts.directors.map((d) => `${d.name} (${d.designation})`).join(", ")}.`
    : null;
  return [
    dates && { question: `What are the ${ipo.name} IPO allotment and listing dates?`, answer: dates },
    promoters && { question: `Who are the promoters of ${ipo.name}?`, answer: `The promoters are ${promoters}.` },
    board && { question: `Who are the directors of ${ipo.name}?`, answer: board },
  ].filter((item): item is FaqItem => Boolean(item));
}

export function ipoFaqItems(ipo: Ipo | null): FaqItem[] {
  if (!ipo) return [];
  const items: FaqItem[] = [];
  const priceBand = band(ipo);

  if (priceBand) {
    items.push({
      question: `What is the price band of the ${ipo.name} IPO?`,
      answer: `The ${ipo.name} ${ipo.type} IPO is priced at ${priceBand} per share${ipo.issue_size_crore !== null ? `, for an issue size of ₹${ipo.issue_size_crore} crore` : ""}.`,
    });
  }

  if (ipo.open_date || ipo.close_date) {
    items.push({
      question: `When does the ${ipo.name} IPO open and close?`,
      answer: biddingAnswer(ipo),
    });
  }

  if (ipo.lot_size !== null) {
    const atTop = ipo.price_band_max ?? ipo.price_band_min;
    const cost = atTop !== null ? ` At the upper band that is ${formatRupees(ipo.lot_size * atTop)} for one lot.` : "";
    items.push({
      question: `What is the lot size of the ${ipo.name} IPO?`,
      answer: `One lot is ${ipo.lot_size} shares, and applications must be in multiples of a lot.${cost}`,
    });
  }

  const subs = [
    ipo.subscription_qib !== null ? `QIB ${ipo.subscription_qib}x` : null,
    ipo.subscription_nii !== null ? `NII ${ipo.subscription_nii}x` : null,
    ipo.subscription_retail !== null ? `retail ${ipo.subscription_retail}x` : null,
  ].filter(Boolean);
  if (subs.length > 0) {
    items.push({
      question: `How much was the ${ipo.name} IPO subscribed?`,
      answer: `Latest recorded subscription: ${subs.join(", ")} (as of ${formatDate(ipo.data_as_of?.slice(0, 10) ?? null)}).`,
    });
  }

  if (ipo.listing_price !== null) {
    const gain = ipo.listing_gain_pct !== null
      ? ` That was a ${ipo.listing_gain_pct >= 0 ? "gain" : "loss"} of ${Math.abs(ipo.listing_gain_pct).toFixed(2)}% against the issue price.`
      : "";
    items.push({
      question: `What was the listing price of ${ipo.name}?`,
      answer: `${ipo.name} listed at ${formatRupees(ipo.listing_price)} on ${formatDate(ipo.listing_date)}.${gain}`,
    });
  }

  return [...items, ...dateAndPeopleItems(ipo)];
}

/** Dataset markup for the issue's own record: dates, band, subscription, listing. */
export function ipoDataset(ipo: Ipo | null): Record<string, unknown> | null {
  if (!ipo) return null;
  const measures = [
    "Price band",
    "Issue size",
    ipo.lot_size !== null ? "Lot size" : null,
    ipo.subscription_retail !== null ? "Subscription by category" : null,
    ipo.listing_price !== null ? "Listing price and listing gain" : null,
  ].filter((m): m is string => m !== null);

  return {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: ipoPageTitle(ipo.name),
    description: `Issue dates, price band, lot size, subscription by category and listing performance for the ${ipo.name} ${ipo.type} IPO, with the issue breakdown and company financials.`,
    url: `https://www.sphpnp.com/ipo/${ipo.slug}`,
    identifier: ipo.slug,
    isAccessibleForFree: true,
    creditText: "Rajat Finance",
    creator: { "@type": "Organization", name: "Rajat Finance", url: "https://www.sphpnp.com" },
    ...(ipo.data_as_of ? { dateModified: ipo.data_as_of.slice(0, 10) } : {}),
    ...(ipo.open_date && ipo.close_date ? { temporalCoverage: `${ipo.open_date}/${ipo.close_date}` } : {}),
    variableMeasured: measures,
    license: "https://www.sphpnp.com/terms",
  };
}

const TITLE_MAX = 60;

/**
 * The page's <title>: the name, then what the page answers. The tail shrinks
 * before the name does, and a name too long for even "<name> IPO" is cut at a
 * word with an ellipsis. Kept within 60 characters. GMP is not in the title:
 * the page shows none before listing (SEBI advisory, 16 Dec 2026).
 */
export function ipoPageTitle(name: string): string {
  for (const tail of [" IPO: price band, dates, subscription", " IPO: price band and dates", " IPO: price band", " IPO"]) {
    if (name.length + tail.length <= TITLE_MAX) return `${name}${tail}`;
  }
  const room = TITLE_MAX - " IPO".length - 1;
  return `${name.slice(0, room).replace(/\s+\S*$/, "").trimEnd() || name.slice(0, room)}… IPO`;
}

const DESC_MIN = 110;
const DESC_MAX = 160;
const shortDate = (d: string | null) =>
  d ? new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }) : null;

/**
 * The page's meta description, built from the issue's own facts - band, lot,
 * dates or listing - rather than one sentence shared by every IPO page, which
 * ran 102-109 characters and said nothing a searcher could not guess. Kept in
 * the 110-160 window search results show in full.
 */
export function ipoMetaDescription(ipo: Ipo): string {
  const head = `${ipo.name} ${ipo.board === "sme" ? "SME" : "mainboard"} IPO`;
  const b = band(ipo);
  const lot = ipo.lot_size ? `lot of ${ipo.lot_size.toLocaleString("en-IN")} shares` : null;
  const open = shortDate(ipo.open_date);
  const close = shortDate(ipo.close_date);
  const listedOn = ipo.status === "listed" ? shortDate(ipo.listing_date) : null;
  const gain = ipo.listing_gain_pct;
  const timing = listedOn
    ? `listed ${listedOn}${gain !== null ? ` at ${signedPercent(gain, 1)} vs issue` : ""}`
    : open && close ? `bidding ${open} to ${close}` : null;
  const facts = [b && `price band ${b}`, lot, timing].filter(Boolean);

  let s = facts.length ? `${head}: ${facts.join(", ")}.` : `${head}: dates, price band and lot size.`;
  for (const tail of ["Subscription, issue breakdown and financials.", "Information only, not advice.", "Tracked by Rajat Finance."]) {
    if (s.length >= DESC_MIN && tail !== "Information only, not advice.") continue;
    if (`${s} ${tail}`.length <= DESC_MAX) s = `${s} ${tail}`;
  }
  return s.length > DESC_MAX ? `${s.slice(0, DESC_MAX - 1).replace(/[\s,;:]+\S*$/, "")}…` : s;
}
