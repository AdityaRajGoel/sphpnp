/**
 * Company facts from two open places, for the unlisted company pages:
 *   - Wikidata (CC0): website, founding year, headquarters, founders, employees, industry,
 *     parent organisation and ISIN, for a company it can name without doubt.
 *   - the company's own homepage: its schema.org Organization block and meta description.
 * Company information only; no dealer's name, price or availability text ever passes.
 *
 * Pure (no Deno or DOM APIs) so the site's tests exercise exactly what the sync runs.
 */
import { decodeEntities } from "./html-entities.ts";
import { namesPrivateSource } from "./private-sources.ts";
import { keyTokens, safeWebsite, textOrNull, type Profile, type ProfileFacts } from "./unlisted-profile.ts";

const ISIN = /^IN[A-Z0-9]{10}$/;
const MAX_LIST = 6;
const MIN_DESCRIPTION = 60;
const MAX_DESCRIPTION = 600;

/** Dealers whose names never reach the site, in any text; the price services' are in private-sources.ts. */
const DEALER_NAMES = /incred|unlisted\s*bazar|unlistedbazar|share\s*scart|sharescart|planify|precize|altius|availab/i;
/** Text a site shows to everyone but says nothing about the company. */
const BOILERPLATE = /cookie|we use cookies|log\s?in|sign\s?in|sign\s?up|coming soon|under construction|lorem ipsum|just another wordpress|default web site|page not found|access denied|javascript is (?:disabled|required)|enable javascript/i;

/** Wikidata classes a company can be an instance of (business, company, enterprise, public/private company, organization, corporation). */
const COMPANY_CLASSES = new Set(["Q4830453", "Q783794", "Q6881511", "Q891723", "Q1589009", "Q43229", "Q167037"]);
/** Instance-of classes that rule an entity out whatever else it carries: a person, a place, a country. */
const NOT_A_COMPANY = new Set(["Q5", "Q515", "Q486972", "Q532", "Q3957", "Q6256", "Q1549591", "Q15284", "Q82794", "Q56061"]);
/** Search hits described as people, places or works are never the company. */
const NOT_A_COMPANY_DESCRIPTION = /\b(born|politician|footballer|cricketer|actor|actress|singer|poet|village|city|town|district|river|mountain|film|album|novel|song|surname|given name)\b/i;

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});

// ---------- Wikidata ----------

export interface WikidataHit {
  id: string;
  label: string;
  description: string | null;
}

/** Words of a company name, filler (and, the, of, company, ltd, ...) dropped and joined, so "Bira 91" equals "Bira91" and "Tata Capital Ltd" equals "Tata Capital". */
const compact = (name: string): string => keyTokens(name).join("");

/** The hits array of a wbsearchentities answer (or the array itself). */
function hitsOf(searchResults: unknown): Json[] {
  const list = Array.isArray(searchResults) ? searchResults : obj(searchResults).search;
  return Array.isArray(list) ? list.filter((h): h is Json => !!h && typeof h === "object") : [];
}

/**
 * The search hit whose label or alias is this company's name (filler words ignored), or null.
 * Never a guess: a near name, or a hit described as a person or place, is not taken.
 */
/**
 * The names to search Wikidata for, best first: the name without its legal suffix or a
 * bracketed note ("ANI Technologies Pvt Ltd" -> "ANI Technologies", "Bira91 (B9 Beverages
 * Pvt Ltd)" -> "Bira91"), then the name as the dealer wrote it. Wikidata's search is literal,
 * so "ANI Technologies Pvt Ltd" finds nothing while "ANI Technologies" finds Ola.
 */
export function wikidataSearchNames(name: string): string[] {
  const raw = name.replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  // Dealer names carry page titles ("Airtel Payments Bank Unlisted Share Price"): the same
  // trimming as the site's unlistedDisplayName (src/lib/unlisted.ts), which this cannot import.
  const bare = raw
    .replace(/\b(unlisted|pre-?ipo)\b.*$/i, "")
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/(?:[\s,]+(?:limited|ltd\.?|private|pvt\.?|\(india\)))+\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return [...new Set([bare, raw].filter((n) => n.length >= 3))];
}

export function pickWikidataEntity(searchResults: unknown, companyName: string): WikidataHit | null {
  const want = compact(companyName);
  if (want.length < 3) return null;
  for (const hit of hitsOf(searchResults)) {
    const id = typeof hit.id === "string" && /^Q\d+$/.test(hit.id) ? hit.id : null;
    const label = typeof hit.label === "string" ? hit.label : "";
    const description = typeof hit.description === "string" ? hit.description : null;
    if (!id || (description && NOT_A_COMPANY_DESCRIPTION.test(description))) continue;
    const aliases = Array.isArray(hit.aliases) ? hit.aliases.filter((a): a is string => typeof a === "string") : [];
    const matched = obj(hit.match).text;
    const names = [label, ...aliases, ...(typeof matched === "string" ? [matched] : [])];
    if (names.some((n) => compact(n) === want)) return { id, label, description };
  }
  return null;
}

/** The claims of one property, deprecated statements left out. */
function claimsOf(entity: Json, prop: string): Json[] {
  const list = obj(entity.claims)[prop];
  if (!Array.isArray(list)) return [];
  return list.map(obj).filter((c) => c.rank !== "deprecated");
}

const snakValue = (claim: Json): unknown => obj(obj(claim.mainsnak).datavalue).value;
const entityIds = (entity: Json, prop: string): string[] =>
  claimsOf(entity, prop).map((c) => obj(snakValue(c)).id).filter((id): id is string => typeof id === "string" && /^Q\d+$/.test(id));
/** Ids from claims still in force: a claim with an end time (P582) is history, and "preferred" claims win when present. */
const currentEntityIds = (entity: Json, prop: string): string[] => {
  const live = claimsOf(entity, prop).filter((c) => !Array.isArray(obj(c.qualifiers).P582));
  const preferred = live.filter((c) => c.rank === "preferred");
  return (preferred.length ? preferred : live).map((c) => obj(snakValue(c)).id).filter((id): id is string => typeof id === "string" && /^Q\d+$/.test(id));
};
const stringValues = (entity: Json, prop: string): string[] =>
  claimsOf(entity, prop).map(snakValue).filter((v): v is string => typeof v === "string");

/** The entity object inside a wbgetentities answer (the first one), or the object itself when already unwrapped. */
function entityOf(json: unknown): Json {
  const root = obj(json);
  const entities = obj(root.entities);
  const first = Object.values(entities)[0];
  return first ? obj(first) : root;
}

/** True when the entity is a company or organisation, never a person or place. */
export function isCompanyEntity(entityJson: unknown): boolean {
  const entity = entityOf(entityJson);
  const classes = entityIds(entity, "P31");
  if (classes.some((c) => NOT_A_COMPANY.has(c))) return false;
  if (classes.some((c) => COMPANY_CLASSES.has(c))) return true;
  return claimsOf(entity, "P452").length > 0 || claimsOf(entity, "P856").length > 0 || claimsOf(entity, "P1128").length > 0;
}

/** The Wikidata ids whose labels wikidataFacts needs (headquarters, founders, industry, parent). */
export function wikidataLabelIds(entityJson: unknown): string[] {
  const entity = entityOf(entityJson);
  const ids = [
    ...entityIds(entity, "P159").slice(0, 1), ...entityIds(entity, "P112").slice(0, MAX_LIST), ...entityIds(entity, "P452").slice(0, MAX_LIST),
    ...entityIds(entity, "P749").slice(0, 1), ...currentEntityIds(entity, "P169").slice(0, 1), ...currentEntityIds(entity, "P488").slice(0, 1),
  ];
  return [...new Set(ids)];
}

/** Labels from a wbgetentities (props=labels) answer: { Q1156: "Mumbai" }. */
export function wikidataLabels(json: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [id, e] of Object.entries(obj(obj(json).entities))) {
    const value = obj(obj(obj(e).labels).en).value;
    if (typeof value === "string" && value.trim() !== "") out[id] = value.trim();
  }
  return out;
}

const yearOf = (time: unknown): number | null => {
  const m = typeof time === "string" ? time.match(/^\+(\d{4})-/) : null;
  return m ? Number(m[1]) : null;
};

/** The earliest stated inception year that is a plausible founding year. */
function inceptionYear(entity: Json, now: number): number | null {
  const years = claimsOf(entity, "P571").map((c) => yearOf(obj(snakValue(c)).time)).filter((y): y is number => y !== null && y >= 1600 && y <= now);
  return years.length ? Math.min(...years) : null;
}

/** The staff count with the latest point in time (P585); one without a date counts as oldest. */
function employeeCount(entity: Json): number | null {
  let best: { n: number; at: string } | null = null;
  for (const c of claimsOf(entity, "P1128")) {
    const n = Number(obj(snakValue(c)).amount);
    if (!Number.isInteger(n) || n <= 0) continue;
    const q = obj(c.qualifiers).P585;
    const at = Array.isArray(q) ? String(obj(obj(obj(q[0]).datavalue).value).time ?? "") : "";
    if (!best || at > best.at) best = { n, at };
  }
  return best?.n ?? null;
}

const names = (ids: string[], labels: Record<string, string>): string[] => ids.map((id) => labels[id]).filter((l): l is string => !!l);

export interface WikidataFacts {
  /** Facts in the profile's own shape; every field not read stays null. */
  facts: Pick<ProfileFacts, "isin" | "cin" | "industry" | "website" | "headquarters" | "founded_year" | "employees" | "founders" | "parent">;
  /** The chief executive (P169) and chairperson (P488), when Wikidata names them. */
  people: { management: Array<{ name: string; role: string }>; board: Array<{ name: string; role: string }> };
  /** The English one-line description, e.g. "Indian financial services company". */
  description: string | null;
}

/**
 * Facts from a wbgetentities answer, or null when the entity is not a company or
 * organisation. `labels` names the ids wikidataLabelIds listed.
 */
const CIN = /^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/;

export function wikidataFacts(entityJson: unknown, labels: Record<string, string> = {}, now = new Date().getUTCFullYear()): WikidataFacts | null {
  if (!isCompanyEntity(entityJson)) return null;
  const entity = entityOf(entityJson);
  const website = stringValues(entity, "P856").find((u) => u.startsWith("https://"));
  const isin = stringValues(entity, "P946").map((v) => v.trim()).find((v) => ISIN.test(v));
  const description = textOrNull(obj(obj(entity.descriptions).en).value, 200);
  const founders = names(entityIds(entity, "P112").slice(0, MAX_LIST), labels);
  const industry = names(entityIds(entity, "P452").slice(0, MAX_LIST), labels);
  // Corporate Identification Number (P10183), checked against the MCA format: L/U, industry, state, year, class, number.
  const cin = stringValues(entity, "P10183").map((v) => v.trim().toUpperCase()).find((v) => CIN.test(v));
  const ceo = names(currentEntityIds(entity, "P169").slice(0, 1), labels)[0];
  const chair = names(currentEntityIds(entity, "P488").slice(0, 1), labels)[0];
  return {
    people: {
      management: ceo ? [{ name: ceo, role: "Chief executive" }] : [],
      board: chair ? [{ name: chair, role: "Chairperson" }] : [],
    },
    facts: {
      isin: isin ?? null,
      cin: cin ?? null,
      industry: industry.length ? industry.join(", ") : null,
      website: safeWebsite(website),
      headquarters: names(entityIds(entity, "P159").slice(0, 1), labels)[0] ?? null,
      founded_year: inceptionYear(entity, now),
      employees: employeeCount(entity),
      founders: founders.length ? founders.join(", ") : null,
      parent: names(entityIds(entity, "P749").slice(0, 1), labels)[0] ?? null,
    },
    description,
  };
}

// ---------- the company's own homepage ----------

export interface HomepageInfo {
  description: string | null;
  founded_year: number | null;
  /** "Locality, Region, Country" from the Organization's address. */
  headquarters: string | null;
  employees: number | null;
  founders: string[];
  same_as: string[];
}

const EMPTY_HOME: HomepageInfo = { description: null, founded_year: null, headquarters: null, employees: null, founders: [], same_as: [] };

/** Plain one-line text: tags removed, entities decoded once, whitespace collapsed. */
function squash(v: unknown): string {
  if (typeof v !== "string") return "";
  return decodeEntities(v.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

/** True for a description that says something about the company: right length, not a banner, not shouting, no dealer named. */
export function usableDescription(text: string): boolean {
  return text.length >= MIN_DESCRIPTION && text.length <= MAX_DESCRIPTION && usableParagraph(text);
}

/** The same test without the length limits, for a paragraph of a company's about page. */
export function usableParagraph(text: string): boolean {
  if (BOILERPLATE.test(text) || DEALER_NAMES.test(text) || namesPrivateSource(text)) return false;
  const letters = text.replace(/[^A-Za-z]/g, "");
  return letters.length > 0 && letters.replace(/[^A-Z]/g, "").length / letters.length <= 0.6;
}

const attr = (tag: string, name: string): string | null => {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"));
  return m ? (m[1] ?? m[2] ?? "") : null;
};

function metaContent(html: string, key: string): string {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const name = (attr(tag, "name") ?? attr(tag, "property") ?? "").toLowerCase();
    if (name === key) return squash(attr(tag, "content"));
  }
  return "";
}

/** Every JSON-LD node on the page, @graph and arrays flattened. */
function jsonLdNodes(html: string): Json[] {
  const nodes: Json[] = [];
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk);
    const o = obj(v);
    if (Object.keys(o).length === 0) return;
    nodes.push(o);
    walk(o["@graph"]);
  };
  for (const m of html.matchAll(/<script\b[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(m[1].trim()));
    } catch { /* a malformed block is skipped */ }
  }
  return nodes;
}

const isOrganization = (node: Json): boolean => {
  const t = node["@type"];
  return (Array.isArray(t) ? t : [t]).some((x) => typeof x === "string" && /^(Organization|Corporation|LocalBusiness|FinancialService|BankOrCreditUnion|InsuranceAgency|NGO)$/.test(x));
};

const personNames = (v: unknown): string[] =>
  (Array.isArray(v) ? v : [v]).map((p) => squash(typeof p === "string" ? p : obj(p).name)).filter((n) => n !== "").slice(0, MAX_LIST);

function address(v: unknown): string | null {
  const a = obj(Array.isArray(v) ? v[0] : v);
  const country = obj(a.addressCountry).name ?? a.addressCountry;
  const parts = [a.addressLocality, a.addressRegion, country].map(squash).filter((p) => p !== "");
  return parts.length ? parts.join(", ") : null;
}

function employeesOf(v: unknown): number | null {
  const n = Number(obj(v).value ?? v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** What a company's own homepage says about it; empty fields where nothing trustworthy is stated. */
export function homepageInfo(html: string, _url: string): HomepageInfo {
  const org = jsonLdNodes(html).find(isOrganization);
  const candidates = [squash(org?.description), metaContent(html, "description"), metaContent(html, "og:description")];
  const description = candidates.find(usableDescription) ?? null;
  if (!org) return { ...EMPTY_HOME, description };
  const founded = yearOf(`+${String(org.foundingDate ?? "").slice(0, 4)}-`);
  return {
    description,
    founded_year: founded !== null && founded >= 1600 && founded <= new Date().getUTCFullYear() ? founded : null,
    headquarters: address(org.address),
    employees: employeesOf(org.numberOfEmployees),
    founders: personNames(org.founder ?? org.founders),
    same_as: (Array.isArray(org.sameAs) ? org.sameAs : []).filter((u): u is string => typeof u === "string" && u.startsWith("https://")).slice(0, 10),
  };
}

/** A URL safe to fetch from the server: https, a named public host (no IP literal, localhost or internal name). */
export function isPublicHttpsUrl(value: string): boolean {
  try {
    const u = new URL(value);
    const host = u.hostname.toLowerCase();
    if (u.protocol !== "https:" || u.port !== "" || u.username !== "") return false;
    if (host === "localhost" || !host.includes(".") || /^\d+(\.\d+){3}$/.test(host) || host.startsWith("[")) return false;
    return !/\.(local|internal|localhost|lan|home|corp)$/.test(host);
  } catch {
    return false;
  }
}

/** Rank of this source: below both directories, so they win conflicts and this fills gaps. */
export const WEB_RANK = 3;

/** The English Wikipedia article linked from a wbgetentities answer (props=sitelinks), or null. */
export function wikipediaTitle(entityJson: unknown): string | null {
  const entities = obj(obj(entityJson).entities);
  for (const entity of Object.values(entities)) {
    const title = obj(obj(obj(entity).sitelinks).enwiki).title;
    if (typeof title === "string" && title.trim()) return title.trim();
  }
  return null;
}

export interface WikipediaSummary { text: string; url: string }

/** Longest Wikipedia extract kept, cut back to the last full sentence. */
const MAX_WIKIPEDIA_CHARS = 900;

const sameTitle = (a: string, b: string) => a.replace(/_/g, " ").trim().toLowerCase() === b.replace(/_/g, " ").trim().toLowerCase();

/**
 * A standard article's lead from the REST summary endpoint; null for disambiguation or empty pages,
 * and when `asked` names a different article: the endpoint follows redirects, so "HDFC securities"
 * came back as HDFC Bank's summary (Dec 2026).
 */
export function wikipediaSummary(json: unknown, asked?: string): WikipediaSummary | null {
  const page = obj(json);
  if (asked && (typeof page.title !== "string" || !sameTitle(page.title, asked))) return null;
  const extract = typeof page.extract === "string" ? page.extract.replace(/\s+/g, " ").trim() : "";
  const url = obj(obj(page.content_urls).desktop).page;
  if (page.type !== "standard" || extract.length < 40 || typeof url !== "string" || !url.startsWith("https://en.wikipedia.org/wiki/")) return null;
  let text = extract;
  if (text.length > MAX_WIKIPEDIA_CHARS) {
    const cut = text.slice(0, MAX_WIKIPEDIA_CHARS);
    const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
    text = end > 0 ? cut.slice(0, end + 1) : `${cut.slice(0, MAX_WIKIPEDIA_CHARS - 1)}…`;
  }
  return { text, url };
}

/** Paragraphs from the company's own about page and the page they came from. */
export interface SiteAbout { paragraphs: string[]; url: string }

/** One rank-3 profile from Wikidata, Wikipedia and the homepage (the register leads on facts, the site fills in); null when none said anything. */
export function buildWebProfile(wiki: WikidataFacts | null, home: HomepageInfo | null, siteUrl: string | null, article: WikipediaSummary | null = null, about: SiteAbout | null = null, investorPage: string | null = null): Profile | null {
  const wf = wiki?.facts;
  const description = home?.description ?? (wiki?.description ? `${wiki.description.charAt(0).toUpperCase()}${wiki.description.slice(1)}.` : null);
  const facts: ProfileFacts = {
    isin: wf?.isin ?? null, cin: wf?.cin ?? null, sector: null, industry: wf?.industry ?? null, face_value: null, book_value: null, shares_outstanding: null,
    drhp_status: null, website: wf?.website ?? safeWebsite(siteUrl), headquarters: wf?.headquarters ?? home?.headquarters ?? null,
    founded_year: wf?.founded_year ?? home?.founded_year ?? null, employees: wf?.employees ?? home?.employees ?? null, roe: null, debt_to_equity: null,
    founders: wf?.founders ?? (home?.founders.length ? home.founders.join(", ") : null), parent: wf?.parent ?? null,
  };
  const profile: Profile = {
    rank: WEB_RANK, summary: article ? [article.text] : [], web_description: description, strengths: [], weaknesses: [],
    board: wiki?.people.board ?? [], management: wiki?.people.management ?? [], shareholding: [],
    facts, valuation: null, statements: null,
    about_source: article ? { name: "Wikipedia", url: article.url, licence: "CC BY-SA 4.0" } : null,
    site_about: about?.paragraphs.length ? about : null,
    investor_page: investorPage,
  };
  const hasFact = Object.entries(facts).some(([k, v]) => k !== "isin" && v !== null);
  const hasPeople = profile.board.length > 0 || profile.management.length > 0;
  return hasFact || description || article || hasPeople || profile.site_about || investorPage ? profile : null;
}
