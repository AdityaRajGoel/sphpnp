/** /connections: stored rows turned into one entry per linked company. Pure. */
import { factsFor } from "@/lib/connection-facts";
import type { StoredEvent } from "@/lib/company-events";
import { shortCompanyName, type CompanyLinks } from "@/lib/company-links";
import type { ForeignParentPair } from "@/data/foreign-parents";
import type { Deal } from "@/lib/market-data";
import { companyIndex, partyKey, type RelatedPartyLink } from "../../supabase/functions/_shared/filing-links";
import type { GroupRole } from "../../supabase/functions/_shared/filing-group";

export type Section = "group" | "dealings" | "orders" | "boards" | "investors";
export type LinkType = GroupRole | "dealing" | "customer" | "supplier" | "order" | "director" | "investor";
export type Source = { label: string; url: string | null };
/** `more` is shown after `text`, each piece apart, so that the sentences translate and filed words stay as filed. */
export type Fact = { type: LinkType; text: string; more?: string[]; source: Source | null; person?: { name: string; href: string } };
/** `symbol` is set for a listed company, which is a step; `href` is its own page, when there is one. */
export type Connection = { key: string; name: string; symbol: string | null; href: string | null; section: Section; facts: Fact[] };
/** A fact with the company it is about, before entries are joined. */
export type Found = { who: { name: string; symbol: string | null; href: string | null }; fact: Fact; weight: number };

export type Names = { bySymbol: ReadonlyMap<string, string>; symbolOf: (name: string) => string | null };
export type GroupEntry = { name: string; role: GroupRole; pct: number | null; period_end: string; source: Source };
export type BoardEntry = { name: string; slug: string | null; symbols: string[]; source: Source };
export type ConnectionInput = {
  self: { symbol: string; name: string };
  names: Names;
  links: CompanyLinks;
  group: GroupEntry[];
  foreignParent: ForeignParentPair | null;
  events: { own: StoredEvent[]; naming: StoredEvent[] };
  board: BoardEntry[];
  deals: Deal[];
};

export const SECTIONS: Section[] = ["group", "dealings", "orders", "boards", "investors"];
const DRAWN = 14;
const TRAIL = 4;

/** The matcher the nightly job uses, less a leading "The", which filings add and drop at will. */
export const nameKeyOf = (name: string): string => partyKey(name.replace(/^\s*(?:m\/s\.?\s*)?the\s+/i, ""));

/** Whole names only; a name two companies share matches neither. */
export function nameIndex(companies: readonly { symbol: string; name: string }[]): Names {
  const index = companyIndex(companies.map((c) => ({ key: c.symbol, name: c.name.replace(/^the\s+/i, "") })));
  return { bySymbol: new Map(companies.map((c) => [c.symbol, c.name])), symbolOf: (name) => index.get(nameKeyOf(name))?.key ?? null };
}

const ORGANISATION = /\b(?:ltd|limited|llp|l\.?l\.?c|lp|inc|plc|pte|corp(?:oration)?|compan(?:y|ies)|co|bank|fund|capital|securities|investments?|holdings?|trust|authority|department|directorate|ministry|board|railway|government|municipal|nigam|council|gmbh|sa|ag|bv|fz[ce]|ventures|partners|enterprises?|industries|services|insurance|society|association|university|institute|office|division|pvt|private|mutual|global|research|advisors?|markets?)\b/i;
/** Private individuals are not named; a family trust carries a person's name. */
export const isOrganisation = (name: string): boolean => ORGANISATION.test(name) && !/\b(?:family|prop|proprietor|huf)\b/i.test(name);

/** A company as a reader sees it: the listed name when there is a symbol. */
export function companyRef(names: Names, name: string, symbol: string | null, href: string | null = null): Found["who"] {
  const listed = symbol ?? (href ? null : names.symbolOf(name));
  return {
    symbol: listed,
    name: shortCompanyName((listed && names.bySymbol.get(listed)) || name),
    href: listed ? `/stock/${encodeURIComponent(listed)}` : href,
  };
}

const keyOf = (who: Found["who"]) => who.symbol ?? who.href ?? nameKeyOf(who.name);

const SECTION_OF: Record<LinkType, Section> = {
  parent: "group", subsidiary: "group", associate: "group", joint_venture: "group", dealing: "dealings",
  customer: "orders", supplier: "orders", order: "orders", director: "boards", investor: "investors",
};
const rank = (type: LinkType) => SECTIONS.indexOf(SECTION_OF[type]);

/** One entry per company with all its links, the company itself left out. */
function joined(found: readonly Found[], self: ConnectionInput["self"]): Connection[] {
  const selfKeys = new Set([self.symbol, nameKeyOf(self.name)]);
  const entries = new Map<string, { who: Found["who"]; facts: Fact[]; weight: number }>();
  for (const { who, fact, weight } of found) {
    const key = keyOf(who);
    if (!key || selfKeys.has(key) || selfKeys.has(nameKeyOf(who.name))) continue;
    const known = entries.get(key);
    const facts = known?.facts ?? [];
    // A group role is said once, however many filings repeat it.
    const repeated = facts.some((f) => (SECTION_OF[fact.type] === "group" ? f.type === fact.type : f.text === fact.text && f.person?.name === fact.person?.name && f.more?.join() === fact.more?.join()));
    entries.set(key, { who: known?.who ?? who, facts: repeated ? facts : [...facts, fact], weight: Math.max(known?.weight ?? 0, weight) });
  }
  return [...entries]
    .map(([key, e]) => {
      const facts = [...e.facts].sort((a, b) => rank(a.type) - rank(b.type));
      return { connection: { key, ...e.who, section: SECTION_OF[facts[0].type], facts }, weight: e.weight };
    })
    .sort((a, b) => rank(a.connection.facts[0].type) - rank(b.connection.facts[0].type)
      || Number(b.connection.href !== null) - Number(a.connection.href !== null)
      || b.weight - a.weight || a.connection.name.localeCompare(b.connection.name))
    .map((e) => e.connection);
}

export const buildConnections = (input: ConnectionInput): Connection[] => joined(factsFor(input), input.self);

/** Which entries the picture draws: each section in turn until it is full. */
export function diagramPicks(all: readonly Connection[], most = DRAWN): Connection[] {
  const queues = SECTIONS.map((s) => all.filter((c) => c.section === s));
  const rounds = Math.max(0, ...queues.map((q) => q.length));
  const picked = new Set(Array.from({ length: rounds }, (_, i) => queues.flatMap((q) => q[i] ?? [])).flat().slice(0, most));
  return all.filter((c) => picked.has(c));
}

/** The steps that led here, oldest first. */
export const trailOf = (via: string | null, current: string): string[] =>
  [...new Set((via ?? "").split(",").filter((s) => s && s !== current))].slice(-TRAIL);

export const stepPath = (symbol: string, trail: readonly string[]): string =>
  `/connections?c=${encodeURIComponent(symbol)}${trail.length > 0 ? `&via=${trail.map(encodeURIComponent).join(",")}` : ""}`;

/** The listed companies with the most other companies recorded against them in related-party filings, no two of them naming each other: otherwise one group fills the list. */
export function startCompanies(rows: readonly Pick<RelatedPartyLink, "filer" | "target" | "target_kind">[], count: number): { symbol: string; links: number }[] {
  const linked = new Map<string, Set<string>>();
  const add = (symbol: string, other: string) => linked.set(symbol, (linked.get(symbol) ?? new Set()).add(other));
  for (const r of rows) {
    add(r.filer, `${r.target_kind}|${r.target}`);
    if (r.target_kind === "stock") add(r.target, `stock|${r.filer}`);
  }
  const ranked = [...linked].map(([symbol, others]) => ({ symbol, links: others.size }))
    .sort((a, b) => b.links - a.links || a.symbol.localeCompare(b.symbol));
  const picked: { symbol: string; links: number }[] = [];
  for (const c of ranked) {
    if (picked.length === count) break;
    if (!picked.some((p) => linked.get(c.symbol)!.has(`stock|${p.symbol}`))) picked.push(c);
  }
  return picked;
}
