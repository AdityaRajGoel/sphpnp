// Parsing for the three independent IPO data sources (IPO Watch, InvestorGain,
// Chittorgarh), split out of sync-ipos/index.ts so it can be tested directly:
// that file calls Deno.serve() at module scope and so cannot be imported by
// the Node test runner. Same arrangement as screener-row.ts, ratios.ts and
// period.ts.
//
// Each parser reads only what its own source can state with confidence and
// returns plain rows keyed by slug. Reconciling those rows into one catalogue
// entry (ipo-reconcile.ts) is a separate, independently tested step: a single
// wrong column mapping here must never silently corrupt every field the way
// the previous single-source parser did (name/GMP/price-band/dates/type/status
// were read from a fixed column order that no longer matched IPO Watch's live
// table - see the module comment in ipo-reconcile.ts for the full account).

export type Board = "mainboard" | "sme";
export type IpoStatus = "upcoming" | "open" | "closed" | "listed";

export type CollectedIpo = {
  slug: string;
  name: string;
  board: Board;
  status: IpoStatus;
  price_band_min: number | null;
  price_band_max: number | null;
  open_date: string | null;
  close_date: string | null;
};

export type SourceName = "ipowatch" | "investorgain" | "chittorgarh";

const MONTHS = [
  "jan", "feb", "mar", "apr", "may", "jun",
  "jul", "aug", "sep", "oct", "nov", "dec",
];

const monthNumber = (name: string): number | null => {
  const index = MONTHS.indexOf(name.slice(0, 3).toLowerCase());
  return index === -1 ? null : index + 1;
};

const iso = (year: string, month: number, day: string) =>
  `${year}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`;

/**
 * Reads an IPO subscription window.
 *
 * IPO Watch writes these three ways, and all three occur in practice:
 *   "10 - 14 Sep 2026"          both dates in one month
 *   "29 Sep - 3 Oct 2026"       crossing a month boundary
 *   "30 Dec 2026 - 2 Jan 2027"  crossing a year boundary
 *
 * A window with no year is left null rather than guessed: assuming the current
 * year is wrong for exactly the December/January issues where being wrong
 * matters most.
 */
export function parseDateRange(value: string): [string | null, string | null] {
  const text = value.replace(/–|—/g, "-").trim();
  if (!text) return [null, null];

  // Longest form first: each side carries its own month and year.
  const bothFull = text.match(
    /(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})\s*-\s*(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/,
  );
  if (bothFull) {
    const from = monthNumber(bothFull[2]);
    const to = monthNumber(bothFull[5]);
    if (from === null || to === null) return [null, null];
    return [iso(bothFull[3], from, bothFull[1]), iso(bothFull[6], to, bothFull[4])];
  }

  // Each side carries a month, one shared year at the end.
  const bothMonths = text.match(
    /(\d{1,2})\s+([A-Za-z]{3,9})\s*-\s*(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/,
  );
  if (bothMonths) {
    const from = monthNumber(bothMonths[2]);
    const to = monthNumber(bothMonths[4]);
    if (from === null || to === null) return [null, null];
    // A range that runs backwards by month has crossed into the next year.
    const year = Number(bothMonths[5]);
    const closeYear = to < from ? String(year + 1) : bothMonths[5];
    return [iso(bothMonths[5], from, bothMonths[1]), iso(closeYear, to, bothMonths[3])];
  }

  // Both days in the same month.
  const sameMonth = text.match(/(\d{1,2})\s*-\s*(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/);
  if (sameMonth) {
    const month = monthNumber(sameMonth[3]);
    if (month === null) return [null, null];
    return [iso(sameMonth[4], month, sameMonth[1]), iso(sameMonth[4], month, sameMonth[2])];
  }

  return [null, null];
}

/**
 * Reads a chittorgarh-style single date, e.g. "17-Sep-2026". Blank or
 * unparseable cells (issue dates not yet confirmed) return null.
 */
export function parseSingleDate(value: string): string | null {
  const match = value.trim().match(/^(\d{1,2})-([A-Za-z]{3,9})-(\d{4})$/);
  if (!match) return null;
  const month = monthNumber(match[2]);
  if (month === null) return null;
  return iso(match[3], month, match[1]);
}

/**
 * Reads a grey-market premium, which may legitimately be a discount.
 *
 * Only a minus directly attached to the number counts as negative. Testing the
 * whole cell for a dash - as this originally did - turns a quoted range like
 * "12-15" into a 12 rupee discount, inverting the signal the page exists to
 * show.
 */
export function parseGmp(value: string): number | null {
  const match = value.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

export const stripTags = (value: string): string => {
  let previous = "";
  let text = value;
  while (text !== previous) {
    previous = text;
    text = text.replace(/<[^>]*>/g, "");
  }
  return text.replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/\s+/g, " ").trim();
};

/**
 * A slug is how the same IPO is matched across three sites that never spell
 * its name the same way ("Tata Technologies Ltd" vs "Tata Technologies
 * Limited" vs "Tata Technologies IPO"). Company/registrar/IPO/limited/private
 * are noise words for matching purposes only - never for display.
 */
export const slugify = (value: string): string => value
  .toLowerCase()
  .replace(/\b(ipo|limited|ltd\.?|private|inc\.?)\b/g, " ")
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/(^-|-$)/g, "")
  .slice(0, 96);

export const cleanIpoName = (value: string): string =>
  collapseRepeatedBase(
    value.replace(/\s*(IPO|Limited|Ltd\.?)\s*/gi, " ").replace(/\s+/g, " ").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").trim(),
  );

/**
 * "Oravel Stays (Oravel Stays (OYO))" -> "Oravel Stays (OYO)". A source
 * repeated the base name inside its own bracket (11 Dec 2026); the nested
 * bracket hid the abbreviation from ipoAbbreviationKey and OYO was listed twice.
 */
function collapseRepeatedBase(name: string): string {
  const match = /^(.+?)\s*\((.+)\)$/.exec(name);
  if (!match) return name;
  const [, base, inner] = match;
  const baseWords = base.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const innerWords = inner.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!baseWords || !innerWords.startsWith(baseWords)) return name;
  return inner.includes("(") ? collapseRepeatedBase(inner.trim()) : base.trim();
}

/**
 * Status markers the list sites glue to the end of a name with no separator:
 * O(pen), U(pcoming), C(losed), L(isted), P, CT (closing today) and LT
 * (listing today - NSE's own IPO was stored as "... (NSE) LT" on 2026-09-24).
 */
const STATUS_MARKER = /\s+(?:CT|LT|[OUCLP])$/;

/**
 * The status word IPO Watch prints under the name since Oct 2026 ("HD Fire
 * Protect<br><span>Open</span>"). Read as one cell it glued onto the name, with
 * or without a space ("Paras HealthcareUpcoming"), and every status change made
 * the issue a new row. Capitalised only: it is a badge, not part of a name.
 */
export const STATUS_WORD = /\s*(?:Upcoming|Open|Closed|Listed)$/;

/**
 * The key two sources' names for one issue have in common.
 *
 * A slug of the printed name is not an identity: the sites decorate names
 * differently - "Glass Wall Systems (India) CT" on Chittorgarh is "Glass Wall
 * Systems" on IPO Watch, "Steamhouse India" is "Steamhouse" on InvestorGain -
 * and every difference split one issue into two half-complete rows. This drops
 * what the sources disagree about: parentheticals, status markers, legal
 * suffixes, a trailing "India", punctuation and "&" versus "and".
 *
 * A trailing "India" only, deliberately: "India Glycols" must not collapse onto
 * some "Glycols". The key only ever groups rows - a false match is still
 * refused downstream when the two rows' open dates disagree.
 */
/**
 * The abbreviation a name spells out in brackets - "National Stock Exchange of
 * India (NSE )" -> the key of "NSE" - or null. Only an all-capitals token
 * counts: "(India)" describes, it does not abbreviate.
 */
export function ipoAbbreviationKey(name: string): string | null {
  // Cleaned first: a stored "Oravel Stays (Oravel Stays (OYO))" nests the abbreviation.
  const inner = /\(\s*([^)]*?)\s*\)/.exec(cleanIpoName(name))?.[1] ?? "";
  return /^[A-Z][A-Z0-9&]{1,9}$/.test(inner) ? ipoMatchKey(inner) || null : null;
}

export type AliasEntry = { name: string; open_date?: string | null; price_band_max?: number | null; lot_size?: number | null };

/**
 * Short key -> full-name key, for the two ways one source names an issue
 * differently from another:
 *
 * - by the abbreviation the full name spells out in brackets (IPO Watch's
 *   "NSE" for "National Stock Exchange of India (NSE)");
 * - by a truncated name ("Manipal Payment" for "Manipal Payment and Identity
 *   Solutions"). A prefix alone is not an identity - "Tata Capital" and "Tata
 *   Capital Housing Finance" are different issuers - so the shorter name must
 *   be the prefix of exactly one other name, at the same known upper price
 *   band, with open dates that do not disagree; a one-word name also needs the
 *   same known lot size.
 */
export function ipoAliases(entries: (string | AliasEntry)[]): Map<string, string> {
  const aliases = new Map<string, string>();
  const rows = entries.map((e) => (typeof e === "string" ? { name: e } : e));
  for (const { name } of rows) {
    const abbreviation = ipoAbbreviationKey(name);
    const full = ipoMatchKey(name);
    if (abbreviation && full && abbreviation !== full) aliases.set(abbreviation, full);
  }

  const known = rows
    .filter((r) => typeof r.price_band_max === "number" && r.price_band_max > 0)
    .map((r) => ({ ...r, words: ipoMatchWords(r.name) }))
    .filter((r) => r.words.length > 0);
  for (const short of known) {
    if (aliases.has(short.words.join(""))) continue;
    // One word ("Zetwerk") is too common a prefix on its own; it names the longer
    // issue only when the lot size agrees as well as the price band - or, for a
    // bare GMP-table stub with no lot and no dates, when the longer issue is the
    // one dated record at that price (the stub otherwise returned after every
    // merge, 19 Oct 2026). A one-word row with dates but no lot still stays apart.
    const oneWord = short.words.length < 2;
    const bareStub = oneWord && !short.lot_size && !short.open_date;
    if (oneWord && !short.lot_size && !bareStub) continue;
    const longer = new Set(
      known
        .filter((long) =>
          long.words.length > short.words.length &&
          short.words.every((w, i) => long.words[i] === w) &&
          long.price_band_max === short.price_band_max &&
          (!oneWord || (bareStub ? Boolean(long.open_date) : long.lot_size === short.lot_size)) &&
          (!short.open_date || !long.open_date || short.open_date === long.open_date))
        .map((long) => long.words.join("")),
    );
    if (longer.size === 1) aliases.set(short.words.join(""), [...longer][0]);
  }
  return aliases;
}

/** ipoMatchKey, with an abbreviation resolved to the full name it stands for. */
export function canonicalIpoKey(name: string, aliases: Map<string, string>): string {
  const key = ipoMatchKey(name);
  return aliases.get(key) ?? key;
}

export function ipoMatchKey(name: string): string {
  return ipoMatchWords(name).join("");
}

/** ipoMatchKey before its spaces are dropped: the name's words, normalised. */
function ipoMatchWords(name: string): string[] {
  const words = name
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(STATUS_MARKER, "")
    .replace(STATUS_WORD, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\b(?:ipo|limited|ltd|private|pvt)\b\.?/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    // Trailing "India", "Co." and "Company" are how different sources write the
    // same issuer: "Asset Reconstruction Co.(India)" is "Asset Reconstruction".
    .replace(/(?:\s+(?:india|co|company))+$/, "");
  if (!words) return [];
  const list = words.split(" ");
  // A plural on the last word is the same issuer: the sources renamed "Jio
  // Platform" to "Jio Platforms" mid-cycle and it became two rows (5 Oct 2026).
  // Not "-ss" words (Glass, Express) and not words of three letters or fewer.
  const last = list.length - 1;
  if (list[last].length > 3 && list[last].endsWith("s") && !list[last].endsWith("ss")) list[last] = list[last].slice(0, -1);
  return list;
}

export const amount = (value: string): number | null => {
  const match = value.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
};

/** A non-zero reading, or null when the cell is a "not yet disclosed" placeholder. */
const positiveAmount = (value: string): number | null => {
  const value_ = amount(value);
  return value_ !== null && value_ > 0 ? value_ : null;
};

export const priceBand = (value: string): [number | null, number | null] => {
  const values = [...value.replace(/,/g, "").matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
  if (values.length === 0) return [null, null];
  return [values[0], values[values.length - 1]];
};

const statusFromLabel = (text: string): IpoStatus => {
  if (text.includes("open") || text.includes("live")) return "open";
  if (text.includes("listed")) return "listed";
  if (text.includes("closed") || text.includes("allotment")) return "closed";
  return "upcoming";
};

/** Finds every `<table>` in the document along with the nearest heading above it. */
function tablesWithHeadings(html: string): { tableHtml: string; heading: string }[] {
  const results: { tableHtml: string; heading: string }[] = [];
  const tableRe = /<table[^>]*>[\s\S]*?<\/table>/gi;
  let match: RegExpExecArray | null;
  while ((match = tableRe.exec(html))) {
    const start = match.index;
    const before = html.slice(Math.max(0, start - 2000), start);
    const headingMatches = before.match(/<h[1-4][^>]*>[\s\S]*?<\/h[1-4]>/gi) ?? [];
    const heading = headingMatches.length ? stripTags(headingMatches[headingMatches.length - 1]) : "";
    results.push({ tableHtml: match[0], heading });
  }
  return results;
}

const tableRows = (tableHtml: string): string[] => tableHtml.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? [];
const rowCells = (row: string): string[] | null => {
  const cells = row.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/gi);
  return cells ? cells.map(stripTags) : null;
};

// ---------------------------------------------------------------------------
// IPO Watch
// ---------------------------------------------------------------------------

/**
 * IPO Watch's live GMP tables (as of 2026-09) have exactly eight columns, in
 * this order:
 *
 *   IPO Name | IPO GMP* | Trend | Price Band | Est. Listing | Date | Status | Last Updated
 *
 * There is no "Type" column - mainboard vs SME is which of the two tables a
 * row sits in ("Mainboard IPO GMP" / "SME IPO GMP" headings), not a cell. The
 * previous parser assumed a nine-field layout ending "...dates, type, status,
 * last updated" and read values[6] as type and values[7] as status. Against
 * the real table that reads the actual Status cell ("Upcoming"/"Open"/
 * "Closed") as the board type - which never contains "sme", so every SME row
 * was silently filed as mainboard - and reads the Last Updated cell (e.g. "9
 * Sept, 18:01") as the status text, which never matches "open"/"closed"/
 * "listed", so every row fell through to the "upcoming" default regardless of
 * its real status. That one off-by-one in the assumed column count is why the
 * tracker showed IPOs that had already opened, closed or listed as
 * perpetually "upcoming", and filed SME issues as mainboard.
 */
export type IpoWatchGmpRow = {
  slug: string;
  name: string;
  board: Board;
  status: IpoStatus;
  price_band_min: number | null;
  price_band_max: number | null;
  open_date: string | null;
  close_date: string | null;
  gmp: number | null;
  est_listing_price: number | null;
};

export type IpoWatchListingRow = {
  slug: string;
  name: string;
  listing_price: number | null;
};

export type IpoWatchParseResult = {
  rows: IpoWatchGmpRow[];
  listings: IpoWatchListingRow[];
  tablesMatched: number;
};

/**
 * Since 2026-10 IPO Watch runs one table for both boards, six columns:
 *
 *   Company | GMP* | Trend | Price Band | Est. Gain | Date
 *
 * with the status code and board glued to the name - "TNA Solutions (O) SME",
 * "Jio Platform (U) Mainboard" - and dates with no year ("30-6 Oct"), which
 * parseDateRange leaves null (Chittorgarh carries the dates). Columns are found by
 * header text, not position, so either layout reads correctly.
 */
const NAME_TAG = /\s*\((CT|[OUCLP])\)\s*(SME|Mainboard)?\s*$/i;
const STATUS_CODE: Record<string, IpoStatus> = { O: "open", CT: "open", C: "closed", L: "listed" };

/** The text of a Next.js page's flight data: every `self.__next_f.push([1,"..."])` string, joined. */
function nextFlightText(html: string): string {
  const parts: string[] = [];
  for (const match of html.matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g)) {
    try {
      parts.push(JSON.parse(`"${match[1]}"`));
    } catch {
      // Not a plain string literal; nothing an IPO record could be in.
    }
  }
  return parts.join("");
}

/** The JSON object that opens at `start`, braces inside strings ignored; null if it never closes. */
function balancedJsonObject(text: string, start: number): string | null {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}

type IpoWatchRecord = Record<string, unknown>;

/**
 * IPO Watch's Next.js rebuild (Dec 2026) dropped the GMP column from its table; each
 * IPO is now a JSON object in the flight data: {"id":2464,"slug":"...","name":...,
 * "type":"BSE SME","issueStatus":"Closed","priceBand":"₹77.00","dates":"15 Dec 2026 –
 * 17 Dec 2026","gmp":8,"estPrice":85,"issuePrice":77,...}. The same IPO can appear in
 * several lists on the page; the first copy is kept.
 */
function ipoWatchRecords(html: string): IpoWatchRecord[] {
  const flight = nextFlightText(html);
  const bySlug = new Map<string, IpoWatchRecord>();
  for (const match of flight.matchAll(/\{"id":\d+,"slug":"/g)) {
    const text = balancedJsonObject(flight, match.index ?? 0);
    if (!text) continue;
    try {
      const record: unknown = JSON.parse(text);
      if (!record || typeof record !== "object") continue;
      const rec = record as IpoWatchRecord;
      if (typeof rec.slug === "string" && typeof rec.name === "string" && "gmp" in rec && !bySlug.has(rec.slug)) bySlug.set(rec.slug, rec);
    } catch {
      // A truncated or non-JSON fragment; the rest of the page still parses.
    }
  }
  return [...bySlug.values()];
}

const finiteNumber = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

function rowFromIpoWatchRecord(rec: IpoWatchRecord): IpoWatchGmpRow | null {
  const name = cleanIpoName(String(rec.name));
  if (name.length < 2) return null;
  const type = String(rec.type ?? "").toLowerCase();
  const [min, max] = priceBand(String(rec.priceBand ?? ""));
  const dates = typeof rec.dates === "string" ? rec.dates
    : typeof rec.openDate === "string" && typeof rec.closeDate === "string" ? `${rec.openDate} - ${rec.closeDate}` : "";
  const [openDate, closeDate] = parseDateRange(dates);
  const issuePrice = finiteNumber(rec.issuePrice);
  const estPrice = finiteNumber(rec.estPrice);
  return {
    slug: slugify(name),
    name,
    board: type.includes("sme") || type.includes("emerge") ? "sme" : "mainboard",
    status: statusFromLabel(String(rec.issueStatus ?? "").toLowerCase()),
    price_band_min: min,
    price_band_max: max,
    open_date: openDate,
    close_date: closeDate,
    gmp: finiteNumber(rec.gmp),
    // Before the price is set ("TBA", issuePrice 0) the estimate is just the GMP itself.
    est_listing_price: issuePrice !== null && issuePrice > 0 && estPrice !== null && estPrice > 0 ? estPrice : null,
  };
}

export function parseIpoWatch(html: string): IpoWatchParseResult {
  const records = ipoWatchRecords(html);
  const rows: IpoWatchGmpRow[] = records.map(rowFromIpoWatchRecord).filter((row): row is IpoWatchGmpRow => row !== null);
  const listings: IpoWatchListingRow[] = [];
  let tablesMatched = records.length > 0 ? 1 : 0;

  for (const { tableHtml, heading } of tablesWithHeadings(html)) {
    const allRows = tableRows(tableHtml);
    if (allRows.length < 2) continue;
    const headers = (rowCells(allRows[0]) ?? []).map((h) => h.toLowerCase());
    const header = headers.join(" ");
    const col = (test: (h: string) => boolean) => headers.findIndex(test);

    const isGmpTable = header.includes("gmp") && header.includes("price band");
    // Before Dec 2026: "... GMP ... Listing Price ..."; the Next.js rebuild:
    // "Company | List Date | Issue Price | List Price | List Gain | Returns".
    const isPerformanceTable = !header.includes("status") &&
      ((header.includes("gmp") && header.includes("listing price")) || (header.includes("issue price") && headers.includes("list price")));
    if (!isGmpTable && !isPerformanceTable) continue;
    tablesMatched++;
    const listingCol = headers.indexOf("list price"); // -1 for the old layout, which used column 3

    const headingBoard: Board = heading.toLowerCase().includes("sme") ? "sme" : "mainboard";
    const gmpCol = col((h) => h.includes("gmp"));
    const priceCol = col((h) => h.includes("price band"));
    const estCol = col((h) => h.startsWith("est"));
    const dateCol = col((h) => h.includes("date"));
    const statusCol = col((h) => h.includes("status"));

    for (const row of allRows.slice(1)) {
      const values = rowCells(row);
      if (!values) continue;
      const rawName = values[0] ?? "";
      const tag = rawName.match(NAME_TAG);
      // Untagged, the cell is "Name<br><span>Open</span>" (since 15 Oct 2026): the
      // name is before the break and the status word after it. (The tagged layout
      // put the board after its break: "TNA Solutions (O)<br> SME".)
      const [nameHtml, ...below] = tag ? [] : (row.match(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/i)?.[1] ?? "").split(/<br\s*\/?>/i);
      const statusWord = stripTags(below.join(" "));
      const name = cleanIpoName(tag ? rawName.slice(0, tag.index) : stripTags(nameHtml ?? rawName));
      if (name.length < 2 || name === "-" || name === "--") continue;

      if (isPerformanceTable) {
        if (values.length < 4) continue;
        listings.push({ slug: slugify(name), name, listing_price: amount(values[listingCol >= 0 ? listingCol : 3] ?? "") });
        continue;
      }

      if (values.length < headers.length) continue;
      const [min, max] = priceBand(values[priceCol] ?? "");
      // "₹76 (8.57%)": the price before the bracket; "₹- (0.00%)" is no estimate.
      const estimated = estCol >= 0 ? amount((values[estCol] ?? "").split("(")[0]) : null;
      const [openDate, closeDate] = dateCol >= 0 ? parseDateRange(values[dateCol] ?? "") : [null, null];
      const board: Board = tag?.[2] ? (tag[2].toLowerCase() === "sme" ? "sme" : "mainboard") : headingBoard;
      const status = tag
        ? STATUS_CODE[tag[1].toUpperCase()] ?? "upcoming"
        : statusFromLabel((statusWord || values[statusCol] || "").toLowerCase());

      rows.push({
        slug: slugify(name), name, board, status,
        price_band_min: min, price_band_max: max, open_date: openDate, close_date: closeDate,
        gmp: parseGmp(values[gmpCol] ?? ""), est_listing_price: estimated,
      });
    }
  }

  const seen = new Set<string>();
  return {
    rows: rows.filter((row) => row.slug && !seen.has(row.slug) && (seen.add(row.slug), true)),
    listings,
    tablesMatched,
  };
}

// ---------------------------------------------------------------------------
// InvestorGain
// ---------------------------------------------------------------------------

/**
 * InvestorGain's live-GMP table columns (2026-09):
 *
 *   Name | GMP | Rating | Sub | Price (Rs.) | IPO Size | Lot | Open | Close | BoA Dt | Listing | Updated-On | Anchor
 *
 * Only Name, GMP, IPO Size and Lot are read here. Price is a single number
 * (the upper price-band edge for book-built issues, or the fixed price) with
 * no reliable way to recover the lower edge, so it is left to Chittorgarh /
 * IPO Watch. Open/Close/BoA/Listing are day-and-month only with no year
 * anywhere in the row - guessing a year for a Dec/Jan-adjacent issue is
 * exactly the mistake parseDateRange already refuses to make for IPO Watch,
 * so those columns are not used for dates either.
 *
 * The Name column itself carries the board and status as a suffix with no
 * separator, e.g. "Axiom Gas Engineering NSE SMEU", "Steamhouse IPOO",
 * "Qualiance International NSE SMECAllotted". The last letter is the status
 * code (U=upcoming, O=open, C=closed/allotment pending), optionally followed
 * by "Allotted".
 */
export type InvestorGainRow = {
  slug: string;
  name: string;
  board: Board;
  status: IpoStatus;
  gmp: number | null;
  lot_size: number | null;
  issue_size_crore: number | null;
  /** Only the JSON source (parseInvestorGainApi) carries these; the rendered table's are unreliable. */
  open_date?: string | null;
  close_date?: string | null;
  /** The issue price, or a book-built band's upper end. */
  price_band_max?: number | null;
};

const INVESTORGAIN_SUFFIX = /\s*(NSE SME|BSE SME|NSE|BSE|IPO)([UOC])(Allotted)?\s*$/i;

function splitInvestorGainName(raw: string): { name: string; board: Board; status: IpoStatus } | null {
  const match = raw.match(INVESTORGAIN_SUFFIX);
  if (!match) return null;
  const marker = match[1].toUpperCase();
  const board: Board = marker.includes("SME") ? "sme" : "mainboard";
  const letter = match[2].toUpperCase();
  const status: IpoStatus = letter === "U" ? "upcoming" : letter === "O" ? "open" : "closed";
  const name = cleanIpoName(raw.slice(0, match.index));
  return { name, board, status };
}

const parseInvestorGainGmp = (raw: string): number | null => {
  const match = raw.match(/₹\s*(--|-?\d+(?:\.\d+)?)/);
  if (!match || match[1] === "--") return null;
  return Number(match[1]);
};

export function parseInvestorGain(html: string): { rows: InvestorGainRow[]; tablesMatched: number } {
  const rows: InvestorGainRow[] = [];
  let tablesMatched = 0;

  for (const { tableHtml } of tablesWithHeadings(html)) {
    const allRows = tableRows(tableHtml);
    if (allRows.length < 2) continue;
    const header = stripTags(allRows[0]).toLowerCase();
    if (!header.includes("gmp") || !header.includes("lot") || !header.includes("open")) continue;
    tablesMatched++;

    for (const row of allRows.slice(1)) {
      const values = rowCells(row);
      if (!values || values.length < 7) continue;
      if ((values[0] ?? "").toLowerCase() === "name") continue; // repeated header row

      const split = splitInvestorGainName(values[0] ?? "");
      if (!split || split.name.length < 2) continue;

      rows.push({
        slug: slugify(split.name), name: split.name, board: split.board, status: split.status,
        gmp: parseInvestorGainGmp(values[1] ?? ""),
        issue_size_crore: positiveAmount(values[5] ?? ""),
        lot_size: positiveAmount(values[6] ?? "") !== null ? Math.round(Number((values[6] ?? "").replace(/,/g, "").match(/\d+/)?.[0] ?? "0")) || null : null,
      });
    }
  }

  const seen = new Set<string>();
  return { rows: rows.filter((row) => row.slug && !seen.has(row.slug) && (seen.add(row.slug), true)), tablesMatched };
}

// ---------------------------------------------------------------------------
// Chittorgarh
// ---------------------------------------------------------------------------

/**
 * Chittorgarh's mainboard/SME issue lists are fetched from two separate URLs
 * (one per board), so board is known from which page was requested rather
 * than parsed out of the row. Columns (2026-09):
 *
 *   Company | Pricing Method | Opening Date | Closing Date | Listing Date |
 *   Issue Price (Rs.) | Total Issue Amount (Rs.cr.) | Fresh Capital (Rs.cr.) |
 *   Offer for sale (Rs.cr.) | Issue Amount (Rs.cr.) | Listing at | Left Lead Manager | Compare
 *
 * The list has a blank spacer row and, like InvestorGain, occasionally
 * appends a bare status letter to the company name (e.g. "Rentomojo Ltd. O")
 * with no separator - stripped the same way before slugifying so it still
 * matches the same IPO on the other two sites. A "0.00" issue amount is this
 * source's placeholder for "not yet disclosed", not a real zero, so it is
 * treated as absent.
 */
export type ChittorgarhRow = {
  slug: string;
  name: string;
  board: Board;
  price_band_min: number | null;
  price_band_max: number | null;
  open_date: string | null;
  close_date: string | null;
  listing_date: string | null;
  issue_size_crore: number | null;
  /** The issue's own page, where the minimum investment and the rest live (see ipo-detail.ts). */
  detail_url: string | null;
};

/** Only Chittorgarh's own issue pages are followed - a link is data from a third party. */
export const CHITTORGARH_ISSUE_URL = /^https:\/\/www\.chittorgarh\.com\/ipo\/[a-z0-9-]+\/\d+\/$/;

const issueLink = (rowHtml: string): string | null => {
  const href = /href="([^"]+)"/i.exec(rowHtml)?.[1] ?? null;
  return href && CHITTORGARH_ISSUE_URL.test(href) ? href : null;
};

const cleanChittorgarhName = (raw: string): string =>
  cleanIpoName(raw).replace(STATUS_MARKER, "").trim();

export function parseChittorgarh(html: string, board: Board): { rows: ChittorgarhRow[]; tablesMatched: number } {
  const rows: ChittorgarhRow[] = [];
  let tablesMatched = 0;

  for (const { tableHtml } of tablesWithHeadings(html)) {
    const allRows = tableRows(tableHtml);
    if (allRows.length < 2) continue;
    const header = stripTags(allRows[0]).toLowerCase();
    if (!header.includes("opening date") || !header.includes("closing date") || !header.includes("issue")) continue;
    tablesMatched++;

    for (const row of allRows.slice(1)) {
      const values = rowCells(row);
      if (!values || values.length < 10) continue;
      const name = cleanChittorgarhName(values[0] ?? "");
      const firstCell = /<td[^>]*>([\s\S]*?)<\/td>/i.exec(row)?.[1] ?? "";
      if (name.length < 2) continue;

      const [min, max] = priceBand(values[5] ?? "");
      rows.push({
        slug: slugify(name), name, board,
        price_band_min: min, price_band_max: max,
        open_date: parseSingleDate(values[2] ?? ""),
        close_date: parseSingleDate(values[3] ?? ""),
        listing_date: parseSingleDate(values[4] ?? ""),
        issue_size_crore: positiveAmount(values[9] ?? ""),
        detail_url: issueLink(firstCell),
      });
    }
  }

  const seen = new Set<string>();
  return { rows: rows.filter((row) => row.slug && !seen.has(row.slug) && (seen.add(row.slug), true)), tablesMatched };
}

// ---------------------------------------------------------------------------
// The JSON behind both lists
// ---------------------------------------------------------------------------

/*
 * InvestorGain and Chittorgarh fill their tables from a JSON API on
 * webnodejs.<site>.com (found 2026-10-27 by recording the pages' own requests,
 * scripts/discover-endpoints.mts). It answers a plain fetch from the VPS, so
 * sync-ipos reads it directly and no browser is needed. Each row holds the
 * table's cells as HTML strings plus "~"-prefixed raw fields; cells are read
 * with the same helpers as the rendered table, so slugs stay identical.
 *
 * Money cells carry the rupee sign as "&#8377;", whose digits amount() would
 * take as the value, so numeric entities are removed before reading.
 */
type ApiRow = Record<string, unknown>;

const apiTable = (body: unknown): ApiRow[] | null => {
  const rows = (body as { reportTableData?: unknown } | null)?.reportTableData;
  return Array.isArray(rows) ? rows.filter((row): row is ApiRow => !!row && typeof row === "object") : null;
};

const apiCell = (row: ApiRow, key: string): string =>
  typeof row[key] === "string" ? stripTags((row[key] as string).replace(/&#\d+;/g, "")) : "";

const isoDay = (value: string): string | null => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);

const uniqueBySlug = <T extends { slug: string }>(rows: T[]): T[] => {
  const seen = new Set<string>();
  return rows.filter((row) => row.slug && !seen.has(row.slug) && (seen.add(row.slug), true));
};

/**
 * InvestorGain status codes: U upcoming, O open; C, CT, LP and LN are all past
 * the subscription window and stored as closed - deriveIpoStatus moves an issue
 * to listed from its calendar, not from this label.
 */
export function parseInvestorGainApi(body: unknown): { rows: InvestorGainRow[]; tablesMatched: number } {
  const table = apiTable(body);
  const rows: InvestorGainRow[] = [];
  for (const row of table ?? []) {
    const name = cleanIpoName(apiCell(row, "~ipo_name"));
    if (name.length < 2) continue;
    const code = apiCell(row, "~ipo_status1");
    // "<b>14</b>" is a quote; "<b>--</b>" is none yet, not a zero premium.
    const gmp = /<b>\s*(-?\d+(?:\.\d+)?)\s*<\/b>/.exec(String(row.GMP ?? ""))?.[1];
    const lot = positiveAmount(apiCell(row, "Lot"));
    rows.push({
      slug: slugify(name), name,
      board: apiCell(row, "~ipo_category1").toUpperCase().includes("SME") ? "sme" : "mainboard",
      status: code === "U" ? "upcoming" : code === "O" ? "open" : "closed",
      gmp: gmp === undefined ? null : Number(gmp),
      lot_size: lot === null ? null : Math.round(lot),
      issue_size_crore: positiveAmount(apiCell(row, "IPO Size")),
      price_band_max: positiveAmount(apiCell(row, "Price (₹)")),
      open_date: isoDay(apiCell(row, "~Srt_Open")),
      close_date: isoDay(apiCell(row, "~Srt_Close")),
    });
  }
  return { rows: uniqueBySlug(rows), tablesMatched: table ? 1 : 0 };
}

export function parseChittorgarhApi(body: unknown, board: Board): { rows: ChittorgarhRow[]; tablesMatched: number } {
  const table = apiTable(body);
  const rows: ChittorgarhRow[] = [];
  for (const row of table ?? []) {
    const company = typeof row.Company === "string" ? row.Company : "";
    const name = cleanChittorgarhName(stripTags(company));
    if (name.length < 2) continue;
    const [min, max] = priceBand(apiCell(row, "Issue Price (Rs.)"));
    rows.push({
      slug: slugify(name), name, board,
      price_band_min: min, price_band_max: max,
      open_date: parseSingleDate(apiCell(row, "Opening Date")),
      close_date: parseSingleDate(apiCell(row, "Closing Date")),
      listing_date: parseSingleDate(apiCell(row, "Listing Date")),
      issue_size_crore: positiveAmount(apiCell(row, "Issue Amount (Rs.cr.)")),
      detail_url: issueLink(company),
    });
  }
  return { rows: uniqueBySlug(rows), tablesMatched: table ? 1 : 0 };
}

// ---------------------------------------------------------------------------
// Catalogue row assembly
// ---------------------------------------------------------------------------

export type ReconciledIpo = CollectedIpo & {
  listing_date: string | null;
  issue_size_crore: number | null;
  lot_size: number | null;
  est_listing_price: number | null;
  listing_price: number | null;
  listing_gain_pct: number | null;
  detail_url: string | null;
  field_sources: Partial<Record<string, SourceName>>;
};

/**
 * Builds the row upserted into `ipos`, omitting anything this collection did
 * not actually observe.
 *
 * The catalogue is upserted on `slug`, so a key present with a null value is an
 * UPDATE ... SET col = NULL. A single run that fails to read a price band or a
 * date range would then destroy a value an earlier run read correctly, and the
 * public IPO page would lose data it had already shown. Omitting the key leaves
 * the stored value untouched. This is the same rule buildStockRow follows in
 * screener-row.ts, for the same reason.
 *
 * `sourcesLabel` and `field_sources` are the exception worth calling out:
 * `source`/`source_url` are a human-readable summary of which sources
 * contributed to *this run*, and `field_sources` (merged against whatever was
 * already stored, by the caller) is what the UI reads to show "GMP: source"
 * on each field. Neither is a value a visitor could mistake for observed IPO
 * data, so overwriting them each run is fine.
 */
export function toCatalogueRow(
  ipo: CollectedIpo | ReconciledIpo,
  sourcesLabel: string,
  sourceUrl: string,
  capturedAt: string,
): Record<string, unknown> {
  const row: Record<string, unknown> = {
    slug: ipo.slug,
    name: ipo.name,
    board: ipo.board,
    status: ipo.status,
    source: sourcesLabel,
    source_url: sourceUrl,
    data_as_of: capturedAt,
    updated_at: capturedAt,
  };

  const reconciled = ipo as Partial<ReconciledIpo>;
  const optional: Record<string, unknown> = {
    price_band_min: ipo.price_band_min,
    price_band_max: ipo.price_band_max,
    open_date: ipo.open_date,
    close_date: ipo.close_date,
    listing_date: reconciled.listing_date,
    issue_size_crore: reconciled.issue_size_crore,
    lot_size: reconciled.lot_size,
    listing_price: reconciled.listing_price,
    listing_gain_pct: reconciled.listing_gain_pct,
    detail_url: reconciled.detail_url,
  };
  for (const [column, value] of Object.entries(optional)) {
    if (value !== null && value !== undefined) row[column] = value;
  }

  if (reconciled.field_sources && Object.keys(reconciled.field_sources).length > 0) {
    row.field_sources = reconciled.field_sources;
  }

  return row;
}
