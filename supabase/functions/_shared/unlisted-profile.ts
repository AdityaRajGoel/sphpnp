/**
 * Company information for the unlisted company pages, read from two public directories'
 * company pages (both Next.js apps shipping React Server Component "flight" chunks):
 *   A: richer pages carrying the description, strengths and risks, board, shareholding,
 *      reported valuation figures and profit-and-loss / balance-sheet tables.
 *   B: a gap-filler carrying a few company facts (CIN, DRHP status, website, ...).
 *
 * They supply COMPANY INFORMATION ONLY. Neither's name, link, price or lot size is ever
 * stored or shown, and any text naming them or touching on availability is dropped.
 *
 * Pure (no Deno or DOM APIs) so the site's tests exercise exactly what the sync runs.
 */
import { namesPrivateSource } from "./private-sources.ts";
import { decodeFlight, flightTextRow, valueAfter } from "./unlisted-company.ts";
import { capAtSentence, dropPromoSentences } from "./unlisted-text-clean.ts";

export interface ProfileFacts {
  isin: string | null;
  cin: string | null;
  sector: string | null;
  industry: string | null;
  face_value: number | null;
  book_value: number | null;
  shares_outstanding: number | null;
  drhp_status: string | null;
  website: string | null;
  headquarters: string | null;
  founded_year: number | null;
  employees: number | null;
  roe: number | null;
  debt_to_equity: number | null;
  /** Founder names, comma-separated (from the open company register). */
  founders: string | null;
  /** The parent organisation's name. */
  parent: string | null;
}

export interface ProfileValuation {
  /** ₹ crore, as reported. */
  market_cap_cr: number | null;
  pe: number | null;
  pb: number | null;
  eps: number | null;
  sales_cr: number | null;
  pat_cr: number | null;
  /** ISO date the figures were last updated. */
  as_of: string | null;
}

export interface StatementRow {
  title: string;
  values: Array<number | null>;
}

export interface ProfileStatements {
  years: string[];
  profit_loss: StatementRow[];
  balance_sheet: StatementRow[];
}

export interface Profile {
  /** 1 for the richer source, 2 for the gap-filler, 3 for the open register and the company's own site: lower wins when merging. */
  rank: number;
  summary: string[];
  /** A short description from the company's own site or the open register: used only when no source has a summary. */
  web_description?: string | null;
  /** Where a summary paragraph came from when its licence asks for credit (Wikipedia: CC BY-SA). */
  about_source?: { name: string; url: string; licence: string } | null;
  /** The company's own words from its about page, shown as a quotation with a link. */
  site_about?: { paragraphs: string[]; url: string } | null;
  /** The company's own page of annual reports or investor information. */
  investor_page?: string | null;
  strengths: string[];
  weaknesses: string[];
  board: Array<{ name: string; role: string }>;
  management: Array<{ name: string; role: string }>;
  shareholding: Array<{ holder: string; pct: number }>;
  facts: ProfileFacts;
  valuation: ProfileValuation | null;
  statements: ProfileStatements | null;
}

export interface ParsedProfile {
  name: string;
  isin: string | null;
  profile: Profile;
}

const MAX_PARAGRAPH = 1500;
const MAX_PARAGRAPHS = 6;
const MAX_LIST_ITEMS = 8;
/**
 * A line without closing punctuation is a heading unless it runs this long: source B's
 * "Overview of Chennai Super Kings and CSK Unlisted Share Price" is 61 characters.
 */
const MIN_PARAGRAPH = 120;
const MAX_PEOPLE = 20;
const MAX_HOLDERS = 15;
/** A paragraph left after stripping text already shown must still say something. */
const MIN_REMAINDER = 40;
const ISIN = /^IN[A-Z0-9]{10}$/;

/** Text the site never shows, besides the price services' names: the two sources' names and any word on availability. */
export const OFF_LIMITS = /incred|unlisted\s*bazar|unlistedbazar|in stock|out of stock|availab/i;
const offLimits = (text: string) => OFF_LIMITS.test(text) || namesPrivateSource(text);

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

const EMPTY_FACTS: ProfileFacts = {
  isin: null, cin: null, sector: null, industry: null, face_value: null, book_value: null, shares_outstanding: null,
  drhp_status: null, website: null, headquarters: null, founded_year: null, employees: null, roe: null, debt_to_equity: null,
  founders: null, parent: null,
};

/** Plain text: markup, entities and runs of whitespace removed, so nothing can inject into the page. */
export function plain(v: unknown): string {
  if (typeof v !== "string") return "";
  return v
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, (e) => ENTITIES[e] ?? " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A short text field, or null when empty, a placeholder, or touching an off-limits subject. */
export function textOrNull(v: unknown, max = 200): string | null {
  const t = plain(v);
  if (t === "" || /^(-+|n\/?a|null|unknown|not available)$/i.test(t) || offLimits(t)) return null;
  return t.length > max ? t.slice(0, max) : t;
}

/** A number from a figure like "₹9,485.63 Cr", "₹21.50", "72.05" or 12; null for blanks and placeholders. */
export function parseNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const cleaned = v.replace(/[₹,\s%]/g, "").replace(/(cr|crore)$/i, "");
  if (cleaned === "" || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  return Number(cleaned);
}

/** Zero is how these pages write "not available" for ratios and valuation. */
const positive = (v: unknown): number | null => {
  const n = parseNumber(v);
  return n !== null && n > 0 ? n : null;
};

/** Paragraphs from text, with sentences that touch an off-limits subject removed. */
function paragraphs(v: unknown): string[] {
  if (typeof v !== "string") return [];
  return v
    .split(/<\/p>|<br\s*\/?>|<\/li>|<\/h\d>|\n+/i)
    .map(plain)
    .map((p) => dropPromoSentences(p.split(/(?<=[.!?])\s+/).filter((s) => !offLimits(s)).join(" ").trim()))
    .filter((p) => p.length >= MIN_PARAGRAPH || /[.!?]$/.test(p))
    .map((p) => capAtSentence(p, MAX_PARAGRAPH));
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Paragraphs in order, minus text already present: a paragraph contained in a kept one is
 * dropped, and one that repeats a kept one in part keeps only what is new (when substantial).
 */
export function dedupeParagraphs(list: string[]): string[] {
  const kept: string[] = [];
  for (const p of list) {
    const n = norm(p);
    if (n === "" || kept.some((k) => norm(k).includes(n))) continue;
    let rest = p;
    for (const k of kept) rest = rest.split(k).join(" ");
    rest = rest.replace(/\s+/g, " ").trim();
    if (rest !== p && rest.length < MIN_REMAINDER) continue;
    kept.push(rest);
  }
  return kept.slice(0, MAX_PARAGRAPHS);
}

function lines(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((s) => plain(s)).filter((s) => s.length > 1 && !offLimits(s)).slice(0, MAX_LIST_ITEMS);
}

function people(v: unknown): Array<{ name: string; role: string }> {
  if (!Array.isArray(v)) return [];
  const out: Array<{ name: string; role: string }> = [];
  for (const p of v) {
    const r = (p ?? {}) as Record<string, unknown>;
    const name = textOrNull(r.fullName, 120);
    if (name) out.push({ name, role: textOrNull(r.designation, 120) ?? "" });
  }
  return out.slice(0, MAX_PEOPLE);
}

function holders(v: unknown): Array<{ holder: string; pct: number }> {
  if (!Array.isArray(v)) return [];
  const out: Array<{ holder: string; pct: number }> = [];
  for (const h of v) {
    const r = (h ?? {}) as Record<string, unknown>;
    const holder = textOrNull(r.shareHolder, 160);
    const pct = parseNumber(r.percentage);
    if (holder && pct !== null && pct >= 0 && pct <= 100) out.push({ holder, pct });
  }
  return out.slice(0, MAX_HOLDERS);
}

/** Only http(s) links, so a javascript: or data: URL can never reach an href. */
export function safeWebsite(v: unknown): string | null {
  const t = textOrNull(v, 300);
  if (!t) return null;
  try {
    const u = new URL(t);
    if ((u.protocol !== "https:" && u.protocol !== "http:") || offLimits(u.hostname)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** A table row set: percentage and growth rows are dropped, empty rows too; repeated titles are told apart. */
function statementRows(table: unknown, yearCount: number): StatementRow[] {
  const data = (table as { data?: unknown })?.data;
  if (!Array.isArray(data)) return [];
  const seen = new Map<string, number>();
  const out: StatementRow[] = [];
  for (const row of data) {
    const r = (row ?? {}) as Record<string, unknown>;
    const title = textOrNull(r.title, 80);
    if (!title || /^growth|%$/i.test(title) || !Array.isArray(r.values)) continue;
    const values = r.values.slice(0, yearCount).map(parseNumber);
    if (values.every((x) => x === null)) continue;
    const count = (seen.get(title) ?? 0) + 1;
    seen.set(title, count);
    out.push({ title: count === 1 ? title : title === "Borrowings" ? "Short-term borrowings" : `${title} (${count})`, values });
  }
  // The balance sheet lists non-current borrowings first, then current ones.
  return out.some((r) => r.title === "Short-term borrowings") ? out.map((r) => (r.title === "Borrowings" ? { ...r, title: "Long-term borrowings" } : r)) : out;
}

function statements(d: Record<string, unknown>): ProfileStatements | null {
  const pl = d.profitAndLossTable as { fiscalYears?: unknown } | undefined;
  const bs = d.companyFinancials as { fiscalYears?: unknown } | undefined;
  const yearsOf = (t?: { fiscalYears?: unknown }) => (Array.isArray(t?.fiscalYears) ? (t.fiscalYears as unknown[]).map((y) => plain(y)) : []);
  const years = yearsOf(pl).length >= yearsOf(bs).length ? yearsOf(pl) : yearsOf(bs);
  if (years.length === 0) return null;
  const profit_loss = statementRows(pl, years.length);
  const balance_sheet = statementRows(bs, years.length);
  return profit_loss.length || balance_sheet.length ? { years, profit_loss, balance_sheet } : null;
}

function valuation(d: Record<string, unknown>): ProfileValuation | null {
  const dist = (d.distribution ?? {}) as Record<string, unknown>;
  const updated = parseNumber(d.updatedAt);
  const v: ProfileValuation = {
    market_cap_cr: positive(dist.marketCap),
    pe: positive(dist.priceToEarningsRatio),
    pb: positive(dist.priceToBookRatio),
    eps: parseNumber(dist.earningsPerShare),
    sales_cr: parseNumber(dist.sales),
    pat_cr: parseNumber(dist.profitAfterTax),
    as_of: updated !== null && updated > 0 ? new Date(updated).toISOString().slice(0, 10) : null,
  };
  return v.market_cap_cr === null && v.pe === null && v.pb === null && v.eps === null && v.sales_cr === null && v.pat_cr === null ? null : v;
}

function validIsin(v: unknown): string | null {
  return typeof v === "string" && ISIN.test(v.trim()) ? v.trim() : null;
}

/** True when a profile says something beyond the ISIN. */
function hasContent(p: Profile): boolean {
  const { isin: _isin, ...facts } = p.facts;
  return p.summary.length > 0 || p.strengths.length > 0 || p.weaknesses.length > 0 || p.board.length > 0
    || p.management.length > 0 || p.shareholding.length > 0 || p.valuation !== null || p.statements !== null || !!p.web_description
    || Object.values(facts).some((x) => x !== null);
}

/** Source A: the page's "initialStockDetails" object. */
export function parseProfileA(html: string): ParsedProfile | null {
  const d = valueAfter(decodeFlight(html), "initialStockDetails") as Record<string, unknown> | null;
  if (!d || typeof d !== "object" || Array.isArray(d)) return null;
  const c = (d.company ?? {}) as Record<string, unknown>;
  const name = textOrNull(c.displayName, 160);
  if (!name) return null;
  const isin = validIsin(d.ISIN);
  const dist = (d.distribution ?? {}) as Record<string, unknown>;
  const profile: Profile = {
    rank: 1,
    summary: dedupeParagraphs([...paragraphs(c.description), ...paragraphs(c.overview), ...paragraphs(c.whyInvest)]),
    strengths: lines(d.strengths),
    weaknesses: lines(d.weaknesses),
    board: people(d.boardOfDirectors),
    management: people(d.seniorManagement),
    shareholding: holders(c.shareHoldingPattern),
    facts: {
      ...EMPTY_FACTS,
      isin,
      sector: textOrNull(c.sector, 80),
      face_value: positive(dist.faceValue),
      book_value: positive(d.bookValue),
      shares_outstanding: positive(d.shareOutstanding),
      debt_to_equity: parseNumber(d.debtToEquityRatio),
    },
    valuation: valuation(d),
    statements: statements(d),
  };
  return hasContent(profile) ? { name, isin, profile } : null;
}

/** The text of a flight text chunk "id:T<hex length>,<text>", which a record refers to as "$id". */
function flightText(text: string, ref: string): string | null {
  // The row is "<id>:T<UTF-8 byte length>,<text>" with the next row straight after it, no line
  // break: reading to the next line break ran 82 summaries on into page data (Dec 2026).
  const m = ref.match(/^\$([0-9a-f]+)$/);
  return m ? flightTextRow(text, m[1]) : null;
}

/** The stock record: the object under a "stock" key that carries "service_type". */
function stockRecord(text: string): Record<string, unknown> | null {
  for (let at = text.indexOf('"stock":'); at >= 0; at = text.indexOf('"stock":', at + 1)) {
    const v = valueAfter(text, "stock", at);
    if (v && typeof v === "object" && !Array.isArray(v) && "service_type" in v) return v as Record<string, unknown>;
  }
  return null;
}

const wholeNumber = (v: unknown): number | null => {
  const n = parseNumber(v);
  return n !== null && n > 0 && Number.isInteger(n) ? n : null;
};

/** Source B: the stock record; lower trust, so only facts and the description are taken. */
export function parseProfileB(html: string): ParsedProfile | null {
  const text = decodeFlight(html);
  const s = stockRecord(text);
  if (!s) return null;
  const name = textOrNull(s.company_name, 160);
  if (!name) return null;
  const isin = validIsin(s.isin);
  const raw = typeof s.description === "string" && s.description.startsWith("$") ? flightText(text, s.description) : s.description;
  // The page's teaser ends "... Read more": a link label, not part of the description.
  const description = typeof raw === "string" ? raw.replace(/\s*(?:\.{3}|…)?\s*Read more\s*$/i, "") : raw;
  const profile: Profile = {
    rank: 2,
    summary: dedupeParagraphs(paragraphs(description)),
    strengths: [], weaknesses: [], board: [], management: [], shareholding: [],
    facts: {
      isin,
      cin: typeof s.cin === "string" && /^[A-Z0-9]{21}$/.test(s.cin.trim()) ? s.cin.trim() : null,
      sector: textOrNull(s.sector, 80),
      industry: textOrNull(s.industry, 80),
      face_value: positive(s.face_value),
      book_value: positive(s.book_value),
      shares_outstanding: null,
      drhp_status: textOrNull(s.drhp_status, 40),
      website: safeWebsite(s.website),
      headquarters: textOrNull(s.headquarters, 120),
      founded_year: wholeNumber(s.founded_year),
      employees: wholeNumber(s.employees),
      roe: parseNumber(s.roe),
      debt_to_equity: parseNumber(s.debt_to_equity),
      founders: null,
      parent: null,
    },
    valuation: null,
    statements: null,
  };
  return hasContent(profile) ? { name, isin, profile } : null;
}

const firstFilled = <T>(profiles: Profile[], pick: (p: Profile) => T[]): T[] => {
  for (const p of profiles) if (pick(p).length > 0) return pick(p);
  return [];
};

/** One profile from several: the lowest rank leads, later ones fill what it lacks. Lists are not mixed across sources. */
export function mergeProfiles(profiles: Profile[]): Profile {
  const ranked = [...profiles].sort((a, b) => (a.rank ?? 9) - (b.rank ?? 9));
  const facts = { ...EMPTY_FACTS };
  for (const key of Object.keys(facts) as Array<keyof ProfileFacts>) {
    const hit = ranked.find((p) => p.facts?.[key] != null);
    (facts as Record<string, unknown>)[key] = hit ? hit.facts[key] : null;
  }
  return {
    rank: ranked[0]?.rank ?? 9,
    summary: dedupeParagraphs(ranked.flatMap((p) => p.summary ?? [])),
    web_description: ranked.find((p) => p.web_description)?.web_description ?? null,
    about_source: ranked.find((p) => p.about_source)?.about_source ?? null,
    site_about: ranked.find((p) => p.site_about)?.site_about ?? null,
    investor_page: ranked.find((p) => p.investor_page)?.investor_page ?? null,
    strengths: firstFilled(ranked, (p) => p.strengths ?? []),
    weaknesses: firstFilled(ranked, (p) => p.weaknesses ?? []),
    board: firstFilled(ranked, (p) => p.board ?? []),
    management: firstFilled(ranked, (p) => p.management ?? []),
    shareholding: firstFilled(ranked, (p) => p.shareholding ?? []),
    facts,
    valuation: ranked.find((p) => p.valuation)?.valuation ?? null,
    statements: ranked.find((p) => p.statements)?.statements ?? null,
  };
}

/** The slug and ISIN go into a PostgREST filter string, so both are validated first. */
export const SLUG_PATTERN = /^[a-z0-9-]+$/;
export function profileFilter(slug: string, isin?: string | null): string | null {
  if (!SLUG_PATTERN.test(slug)) return null;
  return `name_key.eq.${slug}${isin && ISIN.test(isin) ? `,isin.eq.${isin}` : ""}`;
}

/** Words that differ between spellings of one company name and carry no identity. */
const FILLER = new Set(["and", "the", "of", "company", "co", "ltd", "limited", "pvt", "private"]);

/** Hand-checked spellings no rule can join: slug -> the key a stored profile uses. */
const KEY_ALIASES: Record<string, string> = { bira91: "bira" };
/** A company stored under its legal name, which shares no word with the slug: slug -> those keys. */
const LEGAL_NAMES: Record<string, string[]> = {
  bira91: ["b9-beverages"],
  bigbasket: ["big-basket"],
  // ESL Steel was Electrosteel Steels until Vedanta bought it.
  "esl-steel": ["electrosteel-steels"],
};

const canonKey = (key: string): string => KEY_ALIASES[key] ?? key;

/** A name or slug as lowercase words, filler removed: "Inox Leasing and Finance" -> [inox, leasing, finance]. */
export function keyTokens(text: string): string[] {
  return text.toLowerCase().replace(/&/g, " and ").split(/[^a-z0-9]+/).filter((t) => t !== "" && !FILLER.has(t));
}

/** How closely a stored key names the same company as a slug: 0 exact, 1 equal bar filler words and aliases, 2 a whole-word prefix, null no. */
export function profileKeyRank(slug: string, nameKey: string): number | null {
  if (slug === nameKey) return 0;
  if (LEGAL_NAMES[slug]?.includes(nameKey) || LEGAL_NAMES[nameKey]?.includes(slug)) return 1;
  const a = keyTokens(canonKey(slug));
  const b = keyTokens(canonKey(nameKey));
  if (a.length === 0 || b.length === 0) return null;
  if (a.join("-") === b.join("-")) return 1;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  const longEnough = short.length >= 2 || short[0].length >= 4;
  return longEnough && short.every((t, i) => long[i] === t) ? 2 : null;
}

export const profileKeyMatches = (slug: string, nameKey: string): boolean => profileKeyRank(slug, nameKey) !== null;

/**
 * The PostgREST filter that fetches match candidates: stored keys starting with the slug's
 * first meaningful word, plus the ISIN. profileKeyMatches narrows the result afterwards.
 */
export function profileCandidateFilter(slug: string, isin?: string | null): string | null {
  if (!SLUG_PATTERN.test(slug)) return null;
  const first = keyTokens(canonKey(slug))[0];
  const clauses = [first ? `name_key.like.${first}*` : `name_key.eq.${slug}`, ...(LEGAL_NAMES[slug] ?? []).map((k) => `name_key.eq.${k}`)];
  if (isin && ISIN.test(isin)) clauses.push(`isin.eq.${isin}`);
  return clauses.join(",");
}

/** The candidate rows that are this company, best match first (an ISIN match counts as exact). */
export function rankProfileRows<T extends { isin: string | null; name_key: string }>(slug: string, isin: string | null | undefined, rows: T[]): T[] {
  const scored: Array<{ row: T; rank: number }> = [];
  for (const row of rows) {
    const rank = isin && row.isin === isin ? 0 : profileKeyRank(slug, row.name_key);
    if (rank !== null) scored.push({ row, rank });
  }
  return scored.sort((x, y) => x.rank - y.rank).map((x) => x.row);
}
