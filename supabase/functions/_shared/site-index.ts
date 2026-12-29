/**
 * Every name on the site in one list, for the search box and Ask AI: what it is called, what
 * else it is called, and the page it has. Pure: sync-market-data reads the tables and stores the rows.
 */
import { directorPath, plainCompany } from "./directors.ts";
import { etfName } from "./etf-text.ts";
import { marketBySlug } from "./market-catalog.ts";
import { cleanFundName } from "./mf-category.ts";
import { isCurrent, usualNavDate } from "./mf-funds.ts";
import { npsFunds, npsPath, type NpsRow } from "./nps-text.ts";
import { KIND_NAME, trustPath } from "./trust-text.ts";
import { matchKey } from "./unlisted-sources.ts";

export type SiteKind = "stock" | "fund" | "fund_category" | "etf" | "foreign" | "market" | "index" | "gold_bond" | "pension" | "trust" | "ipo" | "unlisted" | "director" | "bond";
export type SiteEntry = { kind: SiteKind; code: string; name: string; name_key: string; code_key: string; detail: string | null; path: string; size: number | null };

/** "M&M" -> "m and m", "HDFC Bank Limited" -> "hdfc bank": the plain words two spellings of a name share. */
export function nameKey(text: string): string {
  const plain = text.toLowerCase().replace(/&amp;|&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/\btier (?:1|one)\b/g, "tier i").replace(/\btier (?:2|two)\b/g, "tier ii");
  return plain.replace(/(?: (?:limited|ltd|inc|plc|corp|corporation|company|co))+$/, "") || plain;
}

export type SiteSources = {
  stocks: { symbol: string; name: string; market_cap_cr: number | null }[];
  funds: { slug: string | null; scheme_name: string; fund_category: string | null; amc: string | null; nav_date: string; nse_symbol?: string | null }[];
  foreign: { symbol: string; market: string; slug: string; name: string; cap_usd: number | null }[];
  /** Foreign indices, commodities, currencies, bonds and coins: name and the page the catalog gives them. */
  markets: { symbol: string; market: string; name: string; path: string }[];
  indices: string[];
  /** Companies and others whose bonds are listed, one row each (view nse_bond_issuers). */
  bonds: { issuer: string; bonds: number }[];
  etfs: { symbol: string; name: string | null; tracks: string | null; value: number | null }[];
  goldBonds: { symbol: string }[];
  pensions: NpsRow[];
  trusts: { symbol: string; name: string; kind: "reit" | "invit"; turnover_lacs: number | null }[];
  ipos: { slug: string; name: string; board: string | null }[];
  unlisted: string[];
  /** People on listed boards; company is the first of theirs. */
  directors: { slug: string; name: string; boards: number; company: string | null }[];
};

/** A rough rupee value for a dollar one. It only decides which of two like-named companies comes first. */
const CRORE_PER_USD = 90 / 1e7;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** The indices with a page of their own: INDEX_NAMES in src/lib/market-lists.ts, held together by a test. */
export const INDEX_PAGES = new Set(("nifty-50 nifty-next-50 nifty-100 nifty-200 nifty-500 nifty-midcap-150 nifty-smallcap-250 nifty-bank nifty-private-bank nifty-psu-bank nifty-financial-services nifty-it nifty-auto nifty-pharma "
  + "nifty-healthcare nifty-fmcg nifty-metal nifty-realty nifty-energy nifty-oil-gas nifty-media nifty-consumer-durables nifty-microcap-250 nifty-total-market").split(" "));
const indexPage = (name: string): string => {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").replace(/-index$/, "");
  return INDEX_PAGES.has(slug) ? `/indices/${slug}` : "/indices";
};
const marketName = (slug: string): string => marketBySlug(slug)?.label ?? slug;

/** The company bond list searched for one issuer. It drops brackets and the like from a search, so the words stop before one. */
export const bondSearchPath = (issuer: string): string => `/bonds/company?q=${encodeURIComponent(issuer.split(/[,()*%\\"]/)[0].trim())}`;

const bondEntry = ({ issuer, bonds }: SiteSources["bonds"][number]): SiteEntry => {
  const key = nameKey(issuer);
  // "hdfc bank bonds" has to find it, so the word is part of what is looked up. Never the bare name: that is the share's.
  return { ...entry("bond", key.replace(/ /g, "-"), issuer, bondSearchPath(issuer), `${bonds} company bond${bonds === 1 ? "" : "s"} on NSE`), name_key: `${key} bonds ncd`, code_key: `${key} bonds ncd` };
};

const entry = (kind: SiteKind, code: string, name: string, path: string, detail: string | null, size: number | null = null): SiteEntry =>
  ({ kind, code, name: name.replace(/\s+/g, " ").trim(), name_key: nameKey(name), code_key: nameKey(code), detail, path, size });

function fundEntries(rows: SiteSources["funds"]): SiteEntry[] {
  const usual = usualNavDate(rows);
  const current = usual ? rows.filter((r) => r.slug && SLUG.test(r.slug) && isCurrent(r, usual)) : [];
  const categories = [...new Set(current.map((r) => r.fund_category).filter((c): c is string => !!c))];
  return [
    // A listed ETF is found once, under its symbol.
    ...current.filter((r) => !r.nse_symbol).map((r) => entry("fund", r.slug!, cleanFundName(r.scheme_name), `/mutual-funds/${r.slug}`, r.fund_category)),
    ...categories.map((c) => entry("fund_category", c, `${c} funds`, "/mutual-funds", "Mutual fund category")),
  ];
}

export function siteEntries(s: SiteSources): SiteEntry[] {
  const listed = new Set(s.stocks.map((x) => nameKey(x.name)));
  const all = [
    ...s.stocks.map((x) => entry("stock", x.symbol, x.name, `/stock/${encodeURIComponent(x.symbol)}`, x.symbol, x.market_cap_cr)),
    ...fundEntries(s.funds),
    ...s.foreign.map((x) => entry("foreign", x.symbol, x.name, `/global-markets/${x.market}/${x.slug}`, marketName(x.market), x.cap_usd === null ? null : x.cap_usd * CRORE_PER_USD)),
    ...s.markets.map((x) => entry("market", x.symbol, x.name, x.path, marketName(x.market))),
    ...s.indices.map((name) => entry("index", name, name, indexPage(name), "Index in India")),
    ...s.etfs.map((x) => entry("etf", x.symbol, etfName(x), `/etfs/${x.symbol}`, x.symbol, x.value === null ? null : x.value / 1e7)),
    ...s.goldBonds.map((x) => entry("gold_bond", x.symbol, x.symbol, "/bonds/gold", "Sovereign gold bond")),
    ...s.trusts.map((x) => entry("trust", x.symbol, x.name, trustPath(x.symbol), `${KIND_NAME[x.kind]} on NSE`)),
    ...npsFunds(s.pensions).map((f) => entry("pension", f.plans[0].scheme_id, f.name, npsPath(f.slug), "Pension fund scheme")),
    ...s.ipos.map((x) => entry("ipo", x.slug, x.name, `/ipo/${x.slug}`, x.board === "sme" ? "SME IPO" : "IPO")),
    ...s.directors.map((x) => entry("director", x.slug, x.name, directorPath(x.slug), x.boards > 1 ? `Director, ${x.boards} listed boards` : `Director, ${plainCompany(x.company ?? "a listed company")}`)),
    ...s.bonds.map(bondEntry),
    // A company that has since listed has its own stock page.
    ...s.unlisted.filter((name) => !listed.has(nameKey(name))).flatMap((name) => { const key = matchKey(name); return SLUG.test(key) ? [entry("unlisted", key, name, `/unlisted-space/${key}`, "Unlisted company")] : []; }),
  ];
  return [...new Map(all.filter((e) => e.name_key).map((e) => [`${e.kind}|${e.code}`, e])).values()];
}

/** What people call things, where it is not their name on an exchange. */
const NICKNAMES: Record<string, string> = {
  sbi: "sbin", "state bank": "sbin", "l and t": "lt", hul: "hindunilvr", ril: "reliance", airtel: "bharti airtel", zomato: "eternal", "kotak bank": "kotak mahindra bank", lic: "life insurance corporation of india",
  paytm: "one 97 communications", nykaa: "fsn e commerce ventures", dmart: "avenue supermarts", "d mart": "avenue supermarts", policybazaar: "pb fintech", indigo: "interglobe aviation", vi: "vodafone idea",
  google: "alphabet", facebook: "meta platforms", meta: "meta platforms", instagram: "meta platforms", whatsapp: "meta platforms",
  dollar: "us dollar", usd: "us dollar", usdinr: "us dollar", "usd inr": "us dollar", btc: "bitcoin", eth: "ethereum", crude: "brent crude", "crude oil": "brent crude", oil: "brent crude",
  nifty: "nifty 50", "bank nifty": "nifty bank", banknifty: "nifty bank", vix: "india vix", dow: "dow jones", nasdaq: "nasdaq composite", "s and p": "s and p 500", snp: "s and p 500",
};
/** The name to look up for what was typed: "L&T" -> "lt", or the words themselves. */
export const lookupKey = (typed: string): string => { const key = nameKey(typed); return NICKNAMES[key] ?? key; };

// ---- names inside a question -----------------------------------------------

export type SiteMatch = { term: string; kind: SiteKind; code: string; name: string; detail: string | null; path: string; fit: number; size: number | null };

/** Words that open, close or fill a question. A name never starts or ends with one here. */
const FILLER = new Set(("a an the is are was were be been do does did can could should would will shall may might must has have had i me my we us our you your it its he she they them their this that these those there here "
  + "what which who whom whose when where why how much many more most less than then and or but if so of in on at to for from by with about as into over under between during since until up down out off not no yes "
  + "tell show give explain compare summarise summarize list find help please want need know think say see get make take buy sell hold invest investing investment good bad best better worst top high low latest new today "
  + "yesterday tomorrow now current currently recent recently last next year years month months week weeks day days time price prices rate rates share shares stock stocks market markets company companies fund funds mutual plan plans "
  + "etf etfs ipo ipos bond bonds news result results return returns performance value number numbers figure figures data chart report reports nav pe ratio dividend profit loss revenue sales growth risk risks tax vs versus against "
  + "india indian rupee rupees lakh crore percent all any every each other another same kya hai ka ki ke ko se me mein aur kaise kitna aaj batao btao").split(" "));
/** Single words that begin many names but are ordinary words in a question. */
const PLAIN_WORDS = new Set(("bank banks finance financial capital power energy steel cement oil gas auto infra infrastructure global international national first general united american asian green blue star sun life insurance health care "
  + "pharma tech technology digital media retail housing home industries systems services solutions products motor motors paper sugar tea coffee water air food foods textile chemicals metal metals index mid small large cap flexi multi "
  + "debt equity hybrid liquid overnight gilt sector direct regular option options future futures trading trade margin demat account broker brokerage interest inflation gdp repo budget government state central public private "
  + "money cash credit loan loans emi sip swp nps ppf elss idea trust union standard premier royal smart safe focus target sector sectors nifty sensex").split(" "));

const MAX_WORDS = 6;
const MAX_TERMS = 80;
type Term = { term: string; from: number; to: number; shouted: boolean };

/** Every run of up to six words in the question that could be a name, longest first. */
export function questionTerms(question: string): Term[] {
  const words = (question.match(/[\p{L}\p{N}&.'’-]+/gu) ?? []).map((w) => ({ raw: w.replace(/^[.'’-]+|[.'’-]+$/g, ""), key: nameKey(w) })).filter((w) => w.key);
  const out: Term[] = [];
  for (let size = Math.min(MAX_WORDS, words.length); size >= 1; size--) {
    for (let from = 0; from + size <= words.length; from++) {
      const run = words.slice(from, from + size);
      const key = nameKey(run.map((w) => w.raw).join(" "));
      const shouted = size === 1 && /^[A-Z0-9&-]{2,}$/.test(run[0].raw) && /[A-Z]{2}/.test(run[0].raw);
      const nick = Object.hasOwn(NICKNAMES, key);
      if (!nick && !shouted && (FILLER.has(run[0].key) || (size > 1 && FILLER.has(run[size - 1].key) && !/^(funds?|etf|company)$/.test(run[size - 1].key)))) continue;
      if (size === 1 && !nick && !shouted && (PLAIN_WORDS.has(key) || key.length < 3)) continue;
      out.push({ term: lookupKey(key), from, to: from + size, shouted });
    }
  }
  return out.slice(0, MAX_TERMS);
}

/** A company this small is only meant when its full name or symbol is typed. In crore of rupees. */
const WELL_KNOWN = 5_000;
const HINTS: [RegExp, SiteKind[]][] = [
  [/\b(mutual )?funds?\b|\bnav\b|\bsip\b|\b(direct|regular) plan\b/i, ["fund", "fund_category"]], [/\betfs?\b/i, ["etf"]], [/\bnps\b|\bpension\b/i, ["pension"]], [/\breits?\b|\binvits?\b/i, ["trust"]], [/\bipos?\b|allotment|listing/i, ["ipo"]], [/\bunlisted\b|pre-?ipo/i, ["unlisted"]], [/\bsgb\b|gold bonds?/i, ["gold_bond"]],
];
const ORDER: SiteKind[] = ["stock", "trust", "index", "market", "foreign", "fund_category", "fund", "ipo", "unlisted", "etf", "pension", "gold_bond", "director", "bond"];

/** The things a question names, in the order it names them: the longest names win, and no word is used twice. */
export function pickMatches(question: string, rows: readonly SiteMatch[], limit = 4): SiteMatch[] {
  const hinted = new Set(HINTS.filter(([re]) => re.test(question)).flatMap(([, kinds]) => kinds));
  const rank = (m: SiteMatch) => (hinted.has(m.kind) ? 0 : 1) * 100 + m.fit * 10 + ORDER.indexOf(m.kind) / 10;
  const used = new Set<number>();
  const picked: { at: number; match: SiteMatch }[] = [];
  for (const t of questionTerms(question)) {
    const span = Array.from({ length: t.to - t.from }, (_, i) => t.from + i);
    if (span.some((i) => used.has(i))) continue;
    const best = rows.filter((r) => r.term === t.term)
      // One ordinary word that merely starts a name says little, unless the company is a large one.
      .filter((r) => r.fit < 2 || span.length > 1 || (r.size ?? 0) >= WELL_KNOWN)
      .sort((a, b) => rank(a) - rank(b) || (b.size ?? 0) - (a.size ?? 0) || a.name.length - b.name.length)[0];
    if (!best || picked.some((p) => p.match.path === best.path && p.match.code === best.code)) continue;
    span.forEach((i) => used.add(i));
    picked.push({ at: t.from, match: best });
  }
  return picked.sort((a, b) => a.at - b.at).map((p) => p.match).slice(0, limit);
}
