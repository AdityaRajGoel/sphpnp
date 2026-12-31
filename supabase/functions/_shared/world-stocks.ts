/**
 * Every sizeable listed company outside India, from Yahoo's ranked lists: one
 * request a market and sector, so the sector comes with the answer. Pure;
 * sync-world does the network. Each company becomes one row of world_stocks,
 * which the screener, movers, sector and results pages read.
 *
 * Checked against one full pass from the VPS on 28 Dec 2026 (319 requests, 19,444 listings):
 *   - a receipt carries its parent's exact name (NVDA80.BK is "NVIDIA Corporation"), which is how
 *     copies of a company are found;
 *   - price to book is wrong whenever the accounts are in another currency than the shares;
 *   - trailingAnnualDividendYield is a hundredth of the truth for London, so dividendYield is read.
 */
import { itemSlug } from "./item-slug.ts";
import { MAJOR_UNIT, UNIT_SLIP } from "./world-markets.ts";
import { saneEps, type Facts } from "./world-company.ts";
import type { Sector } from "./market-companies.ts";

/** Yahoo's sector names, and ours for the page and its address. */
export const WORLD_SECTORS = [
  { slug: "technology", yahoo: "Technology", name: "Technology" },
  { slug: "financials", yahoo: "Financial Services", name: "Financials" },
  { slug: "health-care", yahoo: "Healthcare", name: "Health care" },
  { slug: "consumer-discretionary", yahoo: "Consumer Cyclical", name: "Consumer discretionary" },
  { slug: "industrials", yahoo: "Industrials", name: "Industrials" },
  { slug: "communication-services", yahoo: "Communication Services", name: "Communication services" },
  { slug: "consumer-staples", yahoo: "Consumer Defensive", name: "Consumer staples" },
  { slug: "energy", yahoo: "Energy", name: "Energy" },
  { slug: "materials", yahoo: "Basic Materials", name: "Materials" },
  { slug: "real-estate", yahoo: "Real Estate", name: "Real estate" },
  { slug: "utilities", yahoo: "Utilities", name: "Utilities" },
] as const;
export type WorldSector = (typeof WORLD_SECTORS)[number]["slug"];

/** The world sector of a hand-picked company's line of business, for the few the ranked lists leave out. */
export const SECTOR_OF: Record<Sector, WorldSector> = {
  Software: "technology", Chips: "technology", Electronics: "technology", "Internet and media": "communication-services", Telecom: "communication-services",
  Banks: "financials", Insurance: "financials", "Financial services": "financials", "Health care": "health-care", Cars: "consumer-discretionary",
  "Consumer goods": "consumer-staples", "Luxury and apparel": "consumer-discretionary", Retail: "consumer-discretionary", "Travel and leisure": "consumer-discretionary",
  Energy: "energy", Utilities: "utilities", "Mining and metals": "materials", "Chemicals and materials": "materials", "Industrial goods": "industrials",
  "Aerospace and defence": "industrials", Transport: "industrials", "Property and construction": "real-estate",
};

type Source = { region: string; exchanges: string[]; currency: string; keep: number };
const LARGE = 200;
const OTHER = 100;
/** Yahoo's region and exchange codes by market, and how many companies to keep. Its lists hold nothing for the UAE. */
export const STOCK_SOURCES: Record<string, Source> = {
  us: { region: "us", exchanges: ["NMS", "NYQ", "ASE", "NGM", "NCM"], currency: "USD", keep: 1000 },
  uk: { region: "gb", exchanges: ["LSE"], currency: "GBP", keep: LARGE },
  japan: { region: "jp", exchanges: ["JPX"], currency: "JPY", keep: LARGE },
  china: { region: "cn", exchanges: ["SHH", "SHZ"], currency: "CNY", keep: LARGE },
  "hong-kong": { region: "hk", exchanges: ["HKG"], currency: "HKD", keep: LARGE },
  "south-korea": { region: "kr", exchanges: ["KSC", "KOE"], currency: "KRW", keep: LARGE },
  taiwan: { region: "tw", exchanges: ["TAI", "TWO"], currency: "TWD", keep: LARGE },
  australia: { region: "au", exchanges: ["ASX"], currency: "AUD", keep: LARGE },
  canada: { region: "ca", exchanges: ["TOR"], currency: "CAD", keep: LARGE },
  germany: { region: "de", exchanges: ["GER"], currency: "EUR", keep: LARGE },
  france: { region: "fr", exchanges: ["PAR"], currency: "EUR", keep: LARGE },
  switzerland: { region: "ch", exchanges: ["EBS"], currency: "CHF", keep: OTHER },
  italy: { region: "it", exchanges: ["MIL"], currency: "EUR", keep: OTHER },
  spain: { region: "es", exchanges: ["MCE"], currency: "EUR", keep: OTHER },
  netherlands: { region: "nl", exchanges: ["AMS"], currency: "EUR", keep: OTHER },
  sweden: { region: "se", exchanges: ["STO"], currency: "SEK", keep: OTHER },
  denmark: { region: "dk", exchanges: ["CPH"], currency: "DKK", keep: OTHER },
  norway: { region: "no", exchanges: ["OSL"], currency: "NOK", keep: OTHER },
  turkey: { region: "tr", exchanges: ["IST"], currency: "TRY", keep: OTHER },
  brazil: { region: "br", exchanges: ["SAO"], currency: "BRL", keep: OTHER },
  mexico: { region: "mx", exchanges: ["MEX"], currency: "MXN", keep: OTHER },
  indonesia: { region: "id", exchanges: ["JKT"], currency: "IDR", keep: OTHER },
  malaysia: { region: "my", exchanges: ["KLS"], currency: "MYR", keep: OTHER },
  thailand: { region: "th", exchanges: ["SET"], currency: "THB", keep: OTHER },
  singapore: { region: "sg", exchanges: ["SES"], currency: "SGD", keep: OTHER },
  "new-zealand": { region: "nz", exchanges: ["NZE"], currency: "NZD", keep: OTHER },
  "saudi-arabia": { region: "sa", exchanges: ["SAU"], currency: "SAR", keep: OTHER },
  israel: { region: "il", exchanges: ["TLV"], currency: "ILS", keep: OTHER },
  "south-africa": { region: "za", exchanges: ["JNB"], currency: "ZAR", keep: OTHER },
};
/** The most one answer holds. The US needs it: its lists carry every preferred share beside the ordinary one. */
export const rowsPerList = (market: string): number => (market === "us" ? 250 : 100);

/** The body of one ranked-list request: a market's companies in one sector, largest first. */
export function listRequest(market: string, yahooSector: string): object {
  const { region, exchanges } = STOCK_SOURCES[market];
  const is = (field: string, value: string) => ({ operator: "eq", operands: [field, value] });
  return {
    size: rowsPerList(market), offset: 0, sortField: "intradaymarketcap", sortType: "DESC", quoteType: "EQUITY", userId: "", userIdType: "guid",
    query: { operator: "AND", operands: [is("region", region), { operator: "or", operands: exchanges.map((e) => is("exchange", e)) }, is("sector", yahooSector)] },
  };
}

export type Listing = {
  symbol: string;
  market: string;
  sector: WorldSector;
  /** The registered name, as the source gives it. */
  legal_name: string;
  /** In whole units: pounds, not pence. */
  currency: string;
  reports_in: string | null;
  price: number;
  day: number | null;
  year: number | null;
  high52: number | null;
  low52: number | null;
  /** Percent below the year's high (never above zero) and above its low. */
  off_high: number | null;
  off_low: number | null;
  vs_ma50: number | null;
  vs_ma200: number | null;
  cap_usd: number;
  cap_inr: number | null;
  price_inr: number | null;
  /** Shares changing hands on an average day of the past three months, and what they are worth. */
  avg_volume: number | null;
  turnover_usd: number;
  /** The last session's volume against that average. */
  volume_ratio: number | null;
  pe: number | null;
  pb: number | null;
  eps: number | null;
  dividend_yield: number | null;
  next_results: string | null;
  results_estimated: boolean | null;
  as_of: string;
};

const DAY_MS = 86_400_000;
/** Past any exchange's longest holiday: an older quote belongs to a share that no longer trades. */
const MAX_QUOTE_AGE_DAYS = 14;
const MIN_TURNOVER_USD = 20_000;
/** A share that reports in another currency and hardly trades is a copy whose name we did not match ("Anthropic PBC R" in Frankfurt). */
const MIN_FOREIGN_TURNOVER = 0.00002;
/** Figures outside these come from mixed-up units, not from a company. */
const PE_LIMITS = [0.1, 2000] as const;
const PB_LIMITS = [0.02, 300] as const;
const YIELD_LIMITS = [0, 40] as const;
const MAX_DAY_MOVE = 300;
/** London's order book for other countries' shares: 0R2V.L is Apple. */
const LONDON_FOREIGN = /^0[A-Z0-9]{3}\.L$/;
/** São Paulo's codes for shares, units and receipts. RAIZ55 stood in for Raízen while its shares were being merged, at thirty times its size. */
const BRAZIL_CODE = /^[A-Z0-9]{4}(?:[3-8]|11|3[1-5]|39)\.SA$/;
/** Baskets of shares or metal, which are no company. */
const NOT_A_COMPANY = /\bETF\b|\bPhysical (?:Gold|Silver|Platinum|Palladium|Uranium)\b/i;
/** A quoted market value this many times off the one from the accounts counts the wrong number of shares. */
const VALUES_APART = 6;

const finite = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const positive = (v: unknown): number | null => { const n = finite(v); return n !== null && n > 0 ? n : null; };
const round = (v: number | null, digits = 2): number | null => (v === null ? null : Number(v.toFixed(digits)));
const within = (v: number | null, [low, high]: readonly [number, number]): number | null => (v !== null && v >= low && v <= high ? v : null);
const isSlip = (price: number, other: number | null): boolean => other !== null && Math.max(price / other, other / price) >= UNIT_SLIP;
const against = (price: number, base: number | null): number | null => (base ? round((price / base - 1) * 100) : null);
/** The date at the exchange, which Yahoo gives as so many milliseconds from GMT. */
const isoDay = (seconds: number, offsetMs: number) => new Date(seconds * 1000 + offsetMs).toISOString().slice(0, 10);

/** The quotes in a ranked-list answer, or null when it holds none, which is a refusal and not an empty sector. */
export function listQuotes(json: unknown): unknown[] | null {
  const quotes = (json as { finance?: { result?: { quotes?: unknown }[] } } | null)?.finance?.result?.[0]?.quotes;
  return Array.isArray(quotes) ? quotes : null;
}

/** Whether a market is trading now, when its day's move and volume are only part of a day's. */
export function isInSession(quotes: unknown[]): boolean {
  const open = quotes.filter((q) => (q as { marketState?: unknown } | null)?.marketState === "REGULAR").length;
  return open > quotes.length / 2;
}

/** Calendar days a share must have been listed for a figure over that many sessions to mean it. */
const DAYS_OF_50_SESSIONS = 73;
const DAYS_OF_200_SESSIONS = 290;
const YEAR_DAYS = 360;

/** A sector this small can halve overnight. */
const FEW = 5;
/** Whether an answer holds so much less than we do that it is a fault: an empty list, or a currency without a rate. */
export const isTooFew = (found: number, held: number): boolean => held >= FEW && found < held / 2;

export type ParseWith = {
  /** Units of each currency for a dollar. */
  perUsd: ReadonlyMap<string, number>;
  /** Market values worked out from the accounts, for the few companies quoted without one. */
  caps?: ReadonlyMap<string, number>;
  now?: number;
};
export function parseListings(quotes: unknown[], market: string, sector: WorldSector, { perUsd, caps, now = Date.now() }: ParseWith): Listing[] {
  const inr = perUsd.get("INR") ?? null;
  return (quotes as (Record<string, unknown> | null)[]).flatMap((q): Listing[] => {
    const symbol = q?.symbol;
    const legal = [q?.longName, q?.shortName].find((n): n is string => typeof n === "string" && n.trim() !== "")?.replace(/\s+/g, " ").trim();
    const quoted = typeof q?.currency === "string" ? q.currency : null;
    const last = positive(q?.regularMarketPrice);
    const at = positive(q?.regularMarketTime);
    if (!q || typeof symbol !== "string" || !legal || !quoted || last === null || at === null) return [];
    if (LONDON_FOREIGN.test(symbol) || (symbol.endsWith(".SA") && !BRAZIL_CODE.test(symbol)) || NOT_A_COMPANY.test(legal) || now - at * 1000 > MAX_QUOTE_AGE_DAYS * DAY_MS) return [];

    const currency = MAJOR_UNIT[quoted] ?? quoted;
    const unit = MAJOR_UNIT[quoted] ? 100 : 1;
    const rate = currency === "USD" ? 1 : perUsd.get(currency);
    const quotedCap = positive(q.marketCap);
    const accounted = caps?.get(symbol);
    const listed = quotedCap !== null && rate ? quotedCap / rate : accounted;
    if (!rate || !listed) return [];
    const cap = accounted && Math.max(listed / accounted, accounted / listed) >= VALUES_APART ? accounted : listed;
    const price = last / unit;
    const volume = positive(q.averageDailyVolume3Month);
    const turnover = volume === null ? 0 : (volume * price) / rate;
    const [quotedHigh, quotedLow] = [positive(q.fiftyTwoWeekHigh), positive(q.fiftyTwoWeekLow)];
    const high = isSlip(last, quotedHigh) ? null : quotedHigh;
    const low = isSlip(last, quotedLow) ? null : quotedLow;
    // One end of the year in another unit means the averages and the year's change mix the two.
    const mixed = high !== quotedHigh || low !== quotedLow;
    // Yahoo gives a share listed six weeks ago a "year" and a 200-day average made of those six weeks.
    const firstTrade = finite(q.firstTradeDateMilliseconds);
    const daysListed = firstTrade === null ? Infinity : (now - firstTrade) / DAY_MS;
    const average = (value: unknown, days: number) => (mixed || daysListed < days ? null : against(last, positive(value)));
    const day = finite(q.regularMarketChangePercent);
    const offset = finite(q.gmtOffSetMilliseconds) ?? 0;
    const reports = typeof q.financialCurrency === "string" ? q.financialCurrency : null;
    if (reports !== null && reports !== currency && turnover < cap * MIN_FOREIGN_TURNOVER && !caps?.has(symbol)) return [];
    const next = [q.earningsTimestampStart, q.earningsTimestamp].map(positive).find((t) => t !== null && t * 1000 > now - DAY_MS) ?? null;
    const traded = positive(q.regularMarketVolume);
    return [{
      symbol, market, sector, legal_name: legal, currency, reports_in: reports,
      price: round(price, price < 1 ? 6 : 4)!,
      day: day !== null && Math.abs(day) <= MAX_DAY_MOVE ? round(day) : null,
      year: mixed || daysListed < YEAR_DAYS ? null : round(finite(q.fiftyTwoWeekChangePercent)),
      high52: high && round(high / unit, 4), low52: low && round(low / unit, 4),
      off_high: high === null ? null : Math.min(0, against(last, high)!),
      off_low: low === null ? null : Math.max(0, against(last, low)!),
      vs_ma50: average(q.fiftyDayAverage, DAYS_OF_50_SESSIONS), vs_ma200: average(q.twoHundredDayAverage, DAYS_OF_200_SESSIONS),
      cap_usd: Math.round(cap), cap_inr: inr && Math.round(cap * inr), price_inr: inr && round((price / rate) * inr, 4),
      avg_volume: volume, turnover_usd: Math.round(turnover),
      volume_ratio: volume !== null && traded !== null ? round(traded / volume) : null,
      pe: round(within(positive(q.trailingPE), PE_LIMITS)),
      pb: reports === currency ? round(within(positive(q.priceToBook), PB_LIMITS)) : null,
      eps: round(saneEps(finite(q.epsTrailingTwelveMonths), price), 4),
      dividend_yield: round(within(finite(q.dividendYield), YIELD_LIMITS)),
      next_results: next === null ? null : isoDay(next, offset),
      results_estimated: next !== null ? q.isEarningsDateEstimate !== false : null,
      as_of: isoDay(at, offset),
    }];
  });
}

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

/** Legal forms at the end of a name. The short ones only in capitals, where they cannot be a word. */
const FORMS = [
  /[,\s]+(?:incorporated|inc\.?|corporation|corp\.?|limited|ltd\.?|plc|p\.l\.c\.?|s\.p\.a\.?|kgaa|tbk\.?|berhad|bhd\.?|public|pcl|pbc|\(publ\.?\)|oyj|abp|asa|a\/s|b\.m\.?|n\.v\.?|b\.v\.?|hf\.|s\.a\.?|s\.e\.?|a\.g\.?|a\.ş\.?|a\.s\.?|t\.a\.ş\.?|anonim (?:şirketi|sirketi)|co\.?|co\.ltd\.?|company)$/i,
  /[,\s]+(?:SA|SE|AG|AB|NV|SA\/NV|SpA|AS|PJSC|SCA|L\.P\.|Ord)$/,
  // Mexico's, with or without spaces: "S. A. B. de C. V.", "S.A.P.I. de C.V."
  /[,\s]+s\.\s?a\.\s?(?:b\.\s?|p\.\s?i\.\s?)?de\s?c\.\s?v\.?$/i,
  /[,\s]+(?:aktiengesellschaft|kommanditgesellschaft auf aktien|soci[eé]t[eé] (?:anonyme|coop[eé]rative|en commandite par actions)|joint stock)$/i,
];
const LEADING = /^(?:PT|P\.T\.)\s+/;
const DANGLING = /(?:\band|&|\bof|\bde)$/i;

/** The name people use: "Toyota Motor", "SAP", "Bank Central Asia". Leaves "Eli Lilly and Company" whole. */
export function commonName(legal: string): string {
  const start = legal.replace(LEADING, "").trim();
  const keepCompany = /^the\s/i.test(start);
  let name = start;
  for (;;) {
    const shorter = FORMS.reduce((n, form) => (n === name ? n.replace(form, "") : n), name).replace(/[,\s]+$/, "");
    const tooFar = shorter.length < 2 || DANGLING.test(shorter) || (keepCompany && /company$/i.test(name));
    if (shorter === name || tooFar) return name;
    name = shorter;
  }
}
/** Better known by another name than the registered one. */
const NAMES: Record<string, string> = { SPCX: "SpaceX" };
/** What two listings of one company share. */
export const companyKey = (legal: string): string =>
  commonName(legal.replace(/^the\s+/i, "")).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// ---------------------------------------------------------------------------
// One row a company
// ---------------------------------------------------------------------------

/** What the site already calls a company, and where its page is. */
export type Known = { name: string; slug: string; market: string };
export type StockRow = Omit<Listing, "legal_name" | "reports_in"> & {
  slug: string;
  name: string;
  legal_name: string;
  /** The one listing that stands for the company in lists that cross borders. */
  home: boolean;
  /** Place by market value within its market, from 1. */
  rank: number;
  roe: number | null;
  margin: number | null;
  debt_equity: number | null;
  revenue_growth: number | null;
};

/** Rows we hold as listings again, for a market that did not answer: without them a copy abroad would look like the company's only listing. */
export const standIns = (held: StockRow[]): Listing[] =>
  held.map(({ slug: _slug, name: _name, home, rank: _rank, roe: _roe, margin: _margin, debt_equity: _debt, revenue_growth: _growth, ...figures }) => ({ ...figures, reports_in: home ? figures.currency : null }));

/** A listing abroad belongs in that market's list only if a fair share of the trading happens there. */
const REAL_LISTING_SHARE = 0.05;
/** A company with a page keeps it until it ranks this far past the last place, or its page would come and go with the day's prices. */
const STAY = 1.15;
/** The market a company reports to is its home unless almost nothing trades there. */
const HOME_SHARE = 0.02;

const busiest = (listings: Listing[]): Listing => listings.reduce((a, b) => (b.turnover_usd > a.turnover_usd ? b : a));
function grouped<T>(list: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of list) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return groups;
}

/** Where a company is at home: the listing we already picked by hand, then the one in its reporting currency, then the busiest. */
function homeOf(listings: Listing[], known: ReadonlyMap<string, Known>): Listing {
  const picked = listings.filter((l) => known.has(l.symbol));
  if (picked.length > 0) return busiest(picked);
  const most = busiest(listings);
  const domestic = listings.filter((l) => l.reports_in === l.currency && l.turnover_usd >= most.turnover_usd * HOME_SHARE);
  return domestic.length > 0 ? busiest(domestic) : most;
}

/**
 * Listings from every market as one row a company a market: a second share
 * class, a preferred share or a copy of a foreign share goes. `reserved` are
 * addresses a company may not take; `addresses` are the ones they already have.
 */
export function stockRows(listings: Listing[], known: ReadonlyMap<string, Known>, facts: ReadonlyMap<string, Facts>, reserved: ReadonlySet<string>, addresses: ReadonlyMap<string, string> = new Map()): StockRow[] {
  const traded = listings.filter((l) => l.turnover_usd >= MIN_TURNOVER_USD || known.has(l.symbol));
  // One listing a company in each market: the hand-picked one, else the busiest.
  const perMarket = [...grouped(traded, (l) => `${l.market}|${companyKey(l.legal_name)}`).values()].map((group) => {
    const picked = group.filter((l) => known.get(l.symbol)?.market === l.market);
    return busiest(picked.length > 0 ? picked : group);
  });
  const kept = [...grouped(perMarket, (l) => companyKey(l.legal_name)).values()].flatMap((group) => {
    const home = homeOf(group, known);
    return group
      .filter((l) => l === home || known.has(l.symbol) || l.market === "us" || l.turnover_usd >= home.turnover_usd * REAL_LISTING_SHARE)
      .map((listing) => ({ listing, home: listing === home }));
  });
  return [...grouped(kept, (k) => k.listing.market)].flatMap(([market, group]) => {
    const ranked = [...group].sort((a, b) => b.listing.cap_usd - a.listing.cap_usd);
    const keep = STOCK_SOURCES[market]?.keep ?? OTHER;
    const chosen = ranked.filter(({ listing: { symbol } }, i) => i < (addresses.has(symbol) ? keep * STAY : keep) || known.has(symbol));
    const fixed = new Set([...reserved, ...[...known.values()].filter((k) => k.market === market).map((k) => k.slug)]);
    const heldBy = (symbol: string) => { const slug = addresses.get(symbol); return slug && !known.has(symbol) && !fixed.has(slug) ? slug : null; };
    const taken = new Set([...fixed, ...chosen.flatMap((k) => heldBy(k.listing.symbol) ?? [])]);
    return chosen.map(({ listing, home }, i): StockRow => {
      const { reports_in: _reports, ...figures } = listing;
      const own = known.get(listing.symbol);
      const deep = facts.get(listing.symbol);
      const name = own?.name ?? NAMES[listing.symbol] ?? commonName(listing.legal_name);
      const plain = itemSlug(name) || itemSlug(listing.symbol);
      const slug = own?.slug ?? heldBy(listing.symbol) ?? (taken.has(plain) ? `${plain}-${itemSlug(listing.symbol)}` : plain);
      taken.add(slug);
      return {
        ...figures, name, slug, home, rank: i + 1,
        // Seoul is quoted without a P/E; the one from the accounts moves with the market value since.
        pe: listing.pe ?? (deep?.pe && deep.cap_usd ? round(within(deep.pe * (listing.cap_usd / deep.cap_usd), PE_LIMITS)) : null),
        // Worked out from the accounts with both currencies known, so it beats the quoted one.
        pb: deep?.pb ?? listing.pb,
        roe: deep?.roe ?? null, margin: deep?.margin ?? null, debt_equity: deep?.debt_equity ?? null, revenue_growth: deep?.revenue_growth ?? null,
      };
    });
  });
}
