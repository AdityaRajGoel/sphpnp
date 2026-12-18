// Parser for Chittorgarh's per-issue IPO page (chittorgarh.com/ipo/<slug>/<id>/).
//
// The list pages sync-ipos reads give a lot size and a price band but no
// minimum investment, and lot x upper band is NOT the minimum: an SME
// application must be at least two lots, so the one-lot figure understates it
// by half. The issue page publishes the minimum per investor category, along
// with the timetable, registrar, lead managers, issue structure, company
// financials, KPIs, valuation, shareholding and objects of the issue.
//
// Two outputs:
//   facts    - the handful of fields worth a column (min investment, dates,
//              registrar, issue structure) for filtering and cards
//   sections - every section of the page as the page prints it (tables as
//              rows of cells, text as lines), so the detail page can show all
//              of it without this parser having to understand each one
//
// Pure: no fetch, no Deno APIs. The sync fetches; vitest runs these directly.

/** A character from an entity's code point; nothing for a code point no character has (String.fromCodePoint would throw). */
const codePoint = (n: number): string => (Number.isInteger(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "");

export type DetailSection = { title: string; tables: string[][][]; lines: string[] };

export type MinInvestment = { category: string; lots: number; shares: number; amount: number };

export type IpoDetailFacts = {
  min_investment: MinInvestment | null;
  face_value: number | null;
  lot_size: number | null;
  price_band_min: number | null;
  price_band_max: number | null;
  issue_type: string | null;
  sale_type: string | null;
  listing_exchanges: string | null;
  issue_size_crore: number | null;
  fresh_issue_crore: number | null;
  ofs_crore: number | null;
  open_date: string | null;
  close_date: string | null;
  allotment_date: string | null;
  refund_date: string | null;
  credit_date: string | null;
  listing_date: string | null;
  registrar: string | null;
  lead_managers: string[];
  promoter_holding_pre: number | null;
  promoter_holding_post: number | null;
};

export type IpoDetail = { facts: IpoDetailFacts; sections: DetailSection[] };

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

const ENTITIES: Record<string, string> = { amp: "&", nbsp: " ", quot: '"', "#39": "'", apos: "'", lt: "<", gt: ">", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', ndash: "-", mdash: "-", minus: "-", times: "x", hellip: "...", bull: "-", middot: "-" };

const decodeOnce = (text: string): string =>
  text.replace(/&(#x?[0-9a-f]+|[a-z]+\d*);/gi, (whole, name: string) => {
    if (name.startsWith("#x") || name.startsWith("#X")) return codePoint(parseInt(name.slice(2), 16));
    if (name.startsWith("#") && /^#\d+$/.test(name) && !ENTITIES[name]) return codePoint(Number(name.slice(1)));
    return ENTITIES[name.toLowerCase()] ?? whole;
  });

/** Entities decoded, twice over: Chittorgarh encodes some twice ("&amp;minus;"). */
const decode = (text: string): string => decodeOnce(decodeOnce(text));

/**
 * Visible text of an HTML fragment, whitespace collapsed. React's empty "<!-- -->" markers
 * render as nothing in a browser, so they go before tags become spaces ("₹<!-- -->14,742"
 * is "₹14,742", not "₹ 14,742").
 */
const text = (html: string): string =>
  decode(html.replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .replace(/₹\s+(?=\d)/g, "₹")
    .replace(/\s+([.,;:])(?=\s|$)/g, "$1")
    .trim();

/** "Wed, Sep 16, 2026" (optionally trailed by the site's "T" marker) -> "2026-09-16". */
export function parseIndianDate(value: string): string | null {
  const match = /([A-Za-z]{3})[a-z]*\s+(\d{1,2}),\s*(\d{4})/.exec(value);
  if (!match) return null;
  const month = MONTHS[match[1].toLowerCase()];
  return month ? `${match[3]}-${month}-${match[2].padStart(2, "0")}` : null;
}

/** The "agg. up to ₹ 125 Cr" figure in a share-count cell, in crore. */
export function parseCroreAmount(value: string): number | null {
  const match = /₹\s*([\d,]+(?:\.\d+)?)\s*Cr/i.exec(value);
  return match ? Number(match[1].replace(/,/g, "")) : null;
}

const firstNumber = (value: string): number | null => {
  const match = /-?[\d,]+(?:\.\d+)?/.exec(value);
  return match ? Number(match[0].replace(/,/g, "")) : null;
};

/** Sections that are the site talking about itself, not about the issue. */
const STOP_SECTION = /^(IPO FAQs|Compare:?|IPO Message Board)$/i;

/**
 * Lines a text section carries that are the site's own navigation - links to
 * its reports, "Visit Website", "Read More" - rather than facts.
 */
const BOILERPLATE = /^(IPOs Timetable|Lead Manager Reports|Lead Manager Performance (Summary|Tracker)|Visit Website|\+ Read More|Read More|Updated on .*|Reload|Check IPO Peer Comparison here\.?|IPO Anchor Investors List|\W*Anchor Investors Letter \(PDF\)|Show issue size, P\/E and all figures in a table|What is the issue date\?)$/i;

/** A link the site appends to a sentence: "... in the NII category. Check Day by Day Subscription Details (Live Status)". */
const TRAILING_LINK = /\s*Check Day by Day Subscription Details(?: \(Live Status\))?\s*$/i;

/** Where a section turns into the site's own news feed: nothing from here on is about the issue's facts. */
const NEWS_FEED = /^News Updates$/i;

/** The site's peer-performance widget: its table is kept, with its summary (peerSummary); its cards were charts. */
export const PEER_WIDGET = /^Recently Listed IPOs\b/i;

const PEER_STAT = /^(IPOs compared|Median [a-z -]{3,40})$/i;
const PEER_VALUE = /^[+\-−]?[\d,]+(?:\.\d+)?%?$/;

export type PeerSummary = {
  summary: string | null;
  stats: [string, string][];
  pe: string | null;
  note: string | null;
  /** The section's other tables (the peer table itself), without the one the figures came from. */
  tables: string[][][];
};

const isStatsTable = (rows: string[][]) =>
  rows.length > 0 && rows.every((row) => row.length === 2 && PEER_STAT.test(row[0]) && PEER_VALUE.test(row[1]));

/**
 * What the peer widget says in words: its summary sentence, its headline figures ("IPOs
 * compared 26", "Median listing-day gain +16.63%"), its P/E comparison and its caveat. The
 * per-company "price journey" cards were drawings and are left out: the peer table holds
 * each company's issue, listing-day and current price. The figures are a <dl> on the page,
 * so a fresh parse has them as a two-column table; a section stored before that has them as
 * label/value lines. Either reads the same.
 */
export function peerSummary(section: Pick<DetailSection, "lines" | "tables">): PeerSummary {
  const { lines } = section;
  const statsTable = section.tables.find(isStatsTable);
  const stats: [string, string][] = statsTable ? statsTable.map(([label, value]) => [label, value]) : [];
  if (!statsTable) {
    lines.forEach((line, i) => {
      const value = lines[i + 1];
      if (PEER_STAT.test(line) && value !== undefined && PEER_VALUE.test(value)) stats.push([line, value]);
    });
  }
  const multiple = (line: string) => line.replace(/(\d)\s+x\b/g, "$1x");
  const pe = lines.find((line) => /^P\/E at issue\b/i.test(line));
  const caveat = lines.find((line) => /^Returns are not adjusted/i.test(line));
  const note = caveat
    ?.replace(/\s*Showing \d+ of \d+;[^.]*\.\s*/i, " ")
    .replace(/\s*All [A-Za-z0-9 &,-]+ IPOs\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
  const summary = lines[0] && /\bIPOs?\b/.test(lines[0]) && !PEER_STAT.test(lines[0]) ? lines[0] : null;
  return { summary, stats, pe: pe ? multiple(pe) : null, note: note || null, tables: section.tables.filter((t) => t !== statsTable) };
}

/** The labels of the issue's facts (December 2026 layout), as the page prints them. */
const FACT_LABELS = [
  "Price Band", "Lot Size", "Min. Investment", "Issue Size", "Total Issue Size", "Market Cap", "Face Value", "Issue Price", "Sale Type", "Issue Type",
  "Listing At", "Fresh Issue", "Offer for Sale", "Share Holding Pre Issue", "Share Holding Post Issue", "Employee Discount", "Retail Discount",
  "Reserved for Market Maker", "Net Offered to Public",
];
/** The group headings between them ("Issue", "Size & structure"), which say nothing on their own. */
const FACT_GROUP = /^(Issue|Size & structure|Structure|Pricing|Size)$/i;
/** A headline figure followed by its note: "₹14,742 1 lot at upper price ₹819" -> "₹14,742 (1 lot at upper price ₹819)". */
const FIGURE_THEN_NOTE = /^(₹\s?[\d,]+(?:\.\d+)?(?:\s*Cr)?)\s+(?!\()(.+)$/;

const tidyFact = (value: string) => {
  const joined = value.replace(/₹\s+(?=\d)/g, "₹").trim();
  const note = FIGURE_THEN_NOTE.exec(joined);
  if (!note || /^(to|per|each)\b/i.test(note[2])) return joined;
  return `${note[1]} (${note[2].replace(/^on Upper Price$/i, "on upper price")})`;
};

/**
 * An "IPO Details" section stored as loose lines (parsed before the stats-list layout was
 * read): "Price Band ₹774 to ₹819" on one line, or "Face Value" then "₹ 10 per share" on two,
 * with group headings between. Returns label/value rows and any line it did not recognise.
 */
export function factRowsFromLines(lines: string[]): { rows: [string, string][]; rest: string[] } {
  const rows: [string, string][] = [];
  const rest: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (FACT_GROUP.test(line)) continue;
    const exact = FACT_LABELS.find((label) => label.toLowerCase() === line.toLowerCase());
    const next = lines[i + 1]?.trim();
    if (exact && next && !FACT_LABELS.some((label) => label.toLowerCase() === next.toLowerCase())) {
      rows.push([exact, tidyFact(next)]);
      i++;
      continue;
    }
    const prefix = FACT_LABELS.find((label) => line.toLowerCase().startsWith(`${label.toLowerCase()} `));
    if (prefix) rows.push([prefix, tidyFact(line.slice(prefix.length))]);
    else rest.push(line);
  }
  return { rows, rest };
}

/** The peer widget's text as stored: the lines peerSummary reads, in order, and nothing else. */
function peerLines(lines: string[]): string[] {
  const { summary, stats, pe, note } = peerSummary({ lines, tables: [] });
  return [summary, ...stats.flat(), pe, note].filter((line): line is string => Boolean(line));
}

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAME = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Timeline keys -> the labels the timetable has always used (timetableDates and the page read these). */
const STEP_LABEL: Record<string, string> = { open: "IPO Open", close: "IPO Close", allotment: "Allotment", refund: "Refund", credit: "Credit of Shares", listing: "Listing" };

/** "2026-12-17" -> "Thu, Dec 17, 2026", the timetable's long-standing form. */
function stepDate(iso: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return `${WEEKDAY[d.getUTCDay()]}, ${MONTH_NAME[d.getUTCMonth()]} ${Number(m[3])}, ${m[1]}`;
}

/**
 * Markup that never carries facts, removed before parsing: styles and scripts (their text
 * leaked in as "...{ display: none; }"), icons, and the December 2026 timeline's relative
 * status lines ("In 3 days", "Bidding is open...") which are stale the moment they are read.
 * Each timeline step becomes one "<label> <date>" line from its machine-readable date.
 */
function normaliseMarkup(html: string): string {
  return html
    .replace(/<(style|script|noscript|svg)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<p[^>]*class="[^"]*\bipo-timeline__(?:message|foot)\b[^"]*"[^>]*>[\s\S]*?<\/p>/gi, " ")
    .replace(/<li[^>]*class="[^"]*\bipo-tl__item\b[^"]*"[^>]*data-key="(\w+)"[^>]*>([\s\S]*?)<\/li>/gi, (whole, key: string, body: string) => {
      const iso = /<time[^>]*dateTime="(\d{4}-\d{2}-\d{2})"/i.exec(body)?.[1];
      const date = iso ? stepDate(iso) : null;
      const label = STEP_LABEL[key.toLowerCase()];
      return label && date ? `<p>${label} ${date}</p>` : " ";
    });
}

/**
 * Since December 2026 the page prints its headline facts as a stats list
 * (<ul class="ipo-stats">: label, value, optional note) and the rest as <dl> groups of
 * <dt>/<dd> pairs, not tables. Both become label/value tables, a note in brackets after
 * the value, so the facts and the page read them like any table.
 */
const STATS_LIST = /<ul[^>]*class="[^"]*\bipo-stats\b[^"]*"[^>]*>([\s\S]*?)<\/ul>/gi;
const DEF_LIST = /<dl[^>]*>([\s\S]*?)<\/dl>/gi;
const GROUP_TITLE = /<h3[^>]*class="[^"]*\bipo-group-title\b[^"]*"[^>]*>[\s\S]*?<\/h3>/gi;

const withNote = (value: string, note: string) => (note ? `${value} (${note.replace(/^\((.*)\)$/, "$1")})` : value);

function factListsIn(html: string): string[][][] {
  const stats = [...html.matchAll(STATS_LIST)].map((list) =>
    [...list[1].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((item) => {
      const part = (name: string) => text(new RegExp(`<span[^>]*class="[^"]*ipo-stat__${name}[^"]*"[^>]*>([\\s\\S]*?)</span>(?=<span[^>]*class="[^"]*ipo-stat__|$)`, "i").exec(item[1])?.[1] ?? "");
      return [part("label"), withNote(part("value"), part("sub"))];
    }).filter(([label, value]) => label && value),
  );
  const groups = [...html.matchAll(DEF_LIST)].map((list) =>
    [...list[1].matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/gi)].map((pair) => {
      const note = /<span[^>]*class="[^"]*ipo-fact__sub[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(pair[2]);
      const value = note ? pair[2].replace(note[0], "") : pair[2];
      return [text(pair[1]), withNote(text(value), note ? text(note[1]) : "")];
    }).filter(([label, value]) => label && value),
  );
  return [...stats, ...groups].filter((rows) => rows.length > 0);
}

function tablesIn(html: string): string[][][] {
  const tables = [...html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)].map((table) =>
    [...table[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)]
      .map((row) => [...row[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((cell) => text(cell[1])))
      .filter((cells) => cells.some(Boolean)),
  ).filter((rows) => rows.length > 0);
  return [...factListsIn(html), ...tables];
}

/** The text of a section outside its tables, one line per block element. */
function linesIn(html: string): string[] {
  const withoutTables = html
    .replace(/<table[\s\S]*?<\/table>/gi, " ")
    .replace(STATS_LIST, " ")
    .replace(DEF_LIST, " ")
    .replace(GROUP_TITLE, " ");
  const lines = withoutTables
    .split(/<\/?(?:p|li|div|br|dt|dd|h3|h4|h5|ul|ol|tr)[^>]*>/i)
    .map((piece) => text(piece).replace(TRAILING_LINK, ""))
    .filter((line) => line && !BOILERPLATE.test(line));
  const news = lines.findIndex((line) => NEWS_FEED.test(line));
  return news === -1 ? lines : lines.slice(0, news);
}

/**
 * The issue's own <h2> chunks, from "IPO Details" up to the site's FAQ, as raw
 * HTML. The page's navigation menu is built from <h2>s too ("IPO Insights",
 * "Stock Broker Reviews", "About Chittorgarh City"), so nothing before the
 * issue's first section is kept.
 */
function sectionChunks(html: string): { title: string; body: string }[] {
  const chunks: { title: string; body: string }[] = [];
  let started = false;
  for (const chunk of html.split(/(?=<h2[\s>])/i)) {
    const heading = /^<h2[^>]*>([\s\S]*?)<\/h2>/i.exec(chunk);
    if (!heading) continue;
    const title = text(heading[1]);
    if (!started && !/^IPO Details$/i.test(title)) continue;
    started = true;
    if (STOP_SECTION.test(title)) break;
    chunks.push({ title, body: chunk.slice(heading[0].length) });
  }
  return chunks;
}

/** Every section of the issue page, in page order, as tables and lines of text. */
export function detailSections(html: string): DetailSection[] {
  const sections: DetailSection[] = [];
  for (const { title, body } of sectionChunks(normaliseMarkup(html))) {
    const lines = linesIn(body);
    const section = { title, tables: tablesIn(body), lines: PEER_WIDGET.test(title) ? peerLines(lines) : lines };
    // The page splits "IPO Details" across two headings, the second untitled.
    const previous = sections[sections.length - 1];
    if (!title && previous) {
      previous.tables.push(...section.tables);
      previous.lines.push(...section.lines);
      continue;
    }
    if (title) sections.push(section);
  }
  return sections;
}

export type DocumentKind = "rhp" | "drhp" | "anchor" | "allotment" | "company";
export type IpoDocument = { kind: DocumentKind; label: string; url: string };

const DOCUMENT_LABEL: Record<DocumentKind, string> = {
  rhp: "Red Herring Prospectus (RHP)",
  drhp: "Draft Red Herring Prospectus (DRHP)",
  anchor: "Anchor investors letter",
  allotment: "Check allotment status",
  company: "Company website",
};

/** Links that are the site's own business, never a document about the issue. */
const NOT_A_DOCUMENT = /tinyurl\.com|investorgain\.com|chittorgarh\.com\/(?!.*\.pdf)/i;

/**
 * The offer documents and useful links the issue page carries: the RHP or DRHP
 * (hosted by SEBI, the lead manager or the company itself), the anchor
 * investors letter, the registrar's allotment-status page and the company's
 * website. One of each, the first the page gives.
 */
export function detailDocuments(html: string): IpoDocument[] {
  const found = new Map<DocumentKind, IpoDocument>();
  // The RHP link sits in the page's introduction, above the first section
  // heading, so the whole page is scanned; links whose meaning depends on the
  // section (a registrar's or a company's "Visit Website") are then read from
  // their own sections only.
  const scopes = [{ title: "", body: html }, ...sectionChunks(html)];
  for (const { title, body } of scopes) {
    for (const link of body.matchAll(/<a\b[^>]*href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      const url = decode(link[1]);
      const label = text(link[2]);
      if (NOT_A_DOCUMENT.test(url)) continue;
      // A document hosted by the site the page came from would name that site on ours.
      if (/chittorgarh|ipowatch|investorgain/i.test(url)) continue;
      let kind: DocumentKind | null = null;
      if (/\bDRHP\b|Draft Red Herring/i.test(label)) kind = "drhp";
      else if (/\bRHP\b|Red Herring/i.test(label)) kind = "rhp";
      else if (/Anchor Investors?/i.test(label) && /\.pdf($|\?)/i.test(url)) kind = "anchor";
      else if (/Visit Website/i.test(label) && /Registrar/i.test(title)) kind = "allotment";
      else if (/Visit Website/i.test(label) && /Contact/i.test(title)) kind = "company";
      if (kind && !found.has(kind)) found.set(kind, { kind, label: DOCUMENT_LABEL[kind], url });
    }
  }
  return [...found.values()];
}

const findSection = (sections: DetailSection[], pattern: RegExp) => sections.find((s) => pattern.test(s.title));

/** Label -> value for every two-cell row across a section's tables. */
function keyValues(section: DetailSection | undefined): Map<string, string> {
  const map = new Map<string, string>();
  for (const table of section?.tables ?? []) for (const row of table) if (row.length >= 2) map.set(row[0], row[1]);
  return map;
}

/**
 * Label -> date for the timetable, which prints each step as one line:
 * "IPO Open Wed, Sep 16, 2026". The label is whatever precedes the date.
 */
function timetableDates(lines: string[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of lines) {
    const match = /^(.*?)\s*((?:[A-Za-z]{3},\s*)?[A-Za-z]{3}\s+\d{1,2},\s*\d{4})/.exec(line);
    const date = match ? parseIndianDate(match[2]) : null;
    if (match && date && match[1]) map.set(match[1].trim(), date);
  }
  return map;
}

/**
 * The lowest application size the page lists: the first "(Min)" row of the
 * lot-size table - "Retail (Min)" on a mainboard issue, "Individual investors
 * (IND) (Min)" on an SME issue. Taken as published, lots, shares and amount.
 */
function minInvestment(section: DetailSection | undefined): MinInvestment | null {
  for (const table of section?.tables ?? []) {
    const row = table.find((cells) => /\(Min\)/i.test(cells[0] ?? "") && cells.length >= 4);
    if (!row) continue;
    const lots = firstNumber(row[1]);
    const shares = firstNumber(row[2]);
    const amount = firstNumber(row[3]);
    if (lots === null || shares === null || amount === null) continue;
    return { category: row[0].replace(/\s*\(Min\)\s*$/i, "").trim(), lots, shares, amount };
  }
  return null;
}

/** "₹88 to ₹93" -> both ends; a fixed-price "₹93" -> the same figure twice. */
function priceBand(value: string | null): { price_band_min: number | null; price_band_max: number | null } {
  const numbers = [...(value ?? "").matchAll(/₹\s*([\d,]+(?:\.\d+)?)/g)].map((m) => Number(m[1].replace(/,/g, "")));
  if (numbers.length === 0) return { price_band_min: null, price_band_max: null };
  return { price_band_min: Math.min(...numbers), price_band_max: Math.max(...numbers) };
}

function promoterHolding(section: DetailSection | undefined): [number | null, number | null] {
  for (const table of section?.tables ?? []) {
    const row = table.find((cells) => /^Promoter/i.test(cells[0] ?? ""));
    if (row) return [firstNumber(row[1] ?? ""), firstNumber(row[2] ?? "")];
  }
  return [null, null];
}

export function parseChittorgarhDetail(html: string): IpoDetail {
  const sections = detailSections(html);
  const details = keyValues(findSection(sections, /^IPO Details$/i));
  const timetable = timetableDates(findSection(sections, /^IPO Timetable/i)?.lines ?? []);
  const registrar = findSection(sections, /^IPO Registrar$/i)?.lines[0] ?? null;
  const leadManagers = findSection(sections, /^IPO Lead Manager/i)?.lines ?? [];
  const [promoterPre, promoterPost] = promoterHolding(findSection(sections, /^Shareholding Structure$/i));

  const dateOf = (label: string) => timetable.get(label) ?? null;
  const detail = (label: string) => details.get(label) ?? null;
  const crore = (label: string) => {
    const value = detail(label);
    return value ? parseCroreAmount(value) : null;
  };

  return {
    sections,
    facts: {
      min_investment: minInvestment(findSection(sections, /^IPO Lot Size$/i)),
      face_value: detail("Face Value") ? firstNumber(detail("Face Value")!) : null,
      lot_size: detail("Lot Size") ? firstNumber(detail("Lot Size")!) : null,
      ...priceBand(detail("Price Band")),
      issue_type: detail("Issue Type"),
      sale_type: detail("Sale Type"),
      listing_exchanges: detail("Listing At"),
      issue_size_crore: crore("Total Issue Size") ?? crore("Issue Size"),
      fresh_issue_crore: crore("Fresh Issue"),
      ofs_crore: crore("Offer for Sale"),
      open_date: dateOf("IPO Open"),
      close_date: dateOf("IPO Close"),
      allotment_date: dateOf("Allotment"),
      refund_date: dateOf("Refund"),
      credit_date: dateOf("Credit of Shares"),
      listing_date: dateOf("Listing"),
      registrar,
      lead_managers: leadManagers,
      promoter_holding_pre: promoterPre,
      promoter_holding_post: promoterPost,
    },
  };
}

// ---------------------------------------------------------------------------
// Subscription (chittorgarh.com/ipo_subscription/<slug>/<id>/)
// ---------------------------------------------------------------------------

export type IpoSubscription = {
  total: number | null;
  qib: number | null;
  nii: number | null;
  retail: number | null;
  employee: number | null;
  categories: { category: string; times: number }[];
  /** When Chittorgarh took the figures, as an ISO instant. */
  as_of: string | null;
};

/** The issue page's subscription counterpart, only for Chittorgarh's own issue pages. */
export function subscriptionUrl(detailUrl: string): string | null {
  return /^https:\/\/www\.chittorgarh\.com\/ipo\/[a-z0-9-]+\/\d+\/$/.test(detailUrl)
    ? detailUrl.replace("/ipo/", "/ipo_subscription/")
    : null;
}

/** "as of Sep 10, 2026 17:09" (Indian time) -> the instant in UTC. */
function asOfInstant(text: string): string | null {
  const match = /as of\s+([A-Za-z]{3})[a-z]*\s+(\d{1,2}),\s*(\d{4})\s+(\d{1,2}):(\d{2})/i.exec(text);
  if (!match) return null;
  const month = MONTHS[match[1].toLowerCase()];
  if (!month) return null;
  const iso = `${match[3]}-${month}-${match[2].padStart(2, "0")}T${match[4].padStart(2, "0")}:${match[5]}:00+05:30`;
  const instant = new Date(iso);
  return Number.isNaN(instant.getTime()) ? null : instant.toISOString();
}

/**
 * The "Investor Category | Subscription (times)" table the subscription page
 * carries once bidding has opened. Null before then - an issue nobody has bid
 * on yet has no subscription, which is not the same as a subscription of zero.
 */
export function parseChittorgarhSubscription(html: string): IpoSubscription | null {
  const table = [...html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)]
    .map((m) => m[1])
    .find((body) => /Subscription \(times\)/i.test(text(body.match(/<thead[\s\S]*?<\/thead>/i)?.[0] ?? body.slice(0, 800))));
  if (!table) return null;

  const categories = [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)]
    .map((row) => [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) => text(cell[1])))
    .filter((cells) => cells.length >= 2)
    .map((cells) => ({ category: cells[0], times: firstNumber(cells[1]) }))
    .filter((row): row is { category: string; times: number } => Boolean(row.category) && row.times !== null);
  if (categories.length === 0) return null;

  const find = (pattern: RegExp) => categories.find((c) => pattern.test(c.category))?.times ?? null;
  return {
    total: find(/^Total/i),
    qib: find(/^Qualified Institutional|^QIB/i),
    nii: find(/^Non[- ]Institutional|^NII/i),
    retail: find(/^Retail|^Individual/i),
    employee: find(/^Employee/i),
    categories,
    as_of: asOfInstant(text(html.slice(Math.max(0, html.indexOf(table) - 3000), html.indexOf(table)))),
  };
}
