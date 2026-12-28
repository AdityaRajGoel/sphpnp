/**
 * The people on listed companies' boards, one record each, from the companies' quarterly governance
 * filings: every board they sit on, their role, since when, their committees, and who sits with them
 * on more than one. Pure: no I/O; sync-stock-filings stores the rows, the pages and Ask AI read them.
 *
 * A person is told apart by the director number in the filings, never by name: 330 names on NSE
 * boards belong to two or more people. The number is a key only and is never printed.
 */
import type { Committee, Director } from "./filing-governance.ts";

export type BoardFiling = { symbol: string; company: string; period_end: string; source_url: string | null; directors: Director[]; committees: Committee[] };
export type Seat = {
  symbol: string; company: string; category: Director["category"]; roles: string[]; since: string | null;
  committees: { name: string; chair: boolean }[]; period_end: string; source_url: string | null;
};
export type Colleague = { slug: string; name: string; shared: number };
export type DirectorRow = { din: string; slug: string; name: string; boards: number; seats: Seat[]; colleagues: Colleague[] };

const MAX_COLLEAGUES = 12;
const MIN_SHARED = 2;
/** With one board, the company's own page already says all there is. */
const MIN_BOARDS_INDEXED = 2;
const HONORIFIC = /^(?:mr|mrs|ms|miss|smt|shri|sri|dr|prof|ca|adv|justice)\b\.?\s*/i;

const tidy = (name: string): string => name.replace(/\s+/g, " ").trim();
/** "K V KAMATH" -> "K V Kamath"; mixed case stays as filed. */
const inCase = (name: string): string =>
  /[a-z]/.test(name) ? name : name.toLowerCase().replace(/(^|[\s.'-])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase());
const bare = (name: string): string => { let text = tidy(name); while (HONORIFIC.test(text)) text = text.replace(HONORIFIC, ""); return text; };
const nameOf = (name: string): string => bare(name).toLowerCase().replace(/[^a-z]+/g, " ").trim();

export const directorSlug = (name: string): string => bare(name).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
export const directorPath = (slug: string): string => `/directors/${slug}`;

/** The spelling most companies use; of two used equally, the one in ordinary case, then the fuller one. */
function usualName(names: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(nameOf(n), (counts.get(nameOf(n)) ?? 0) + 1);
  const best = [...names].sort((a, b) => counts.get(nameOf(b))! - counts.get(nameOf(a))! || Number(/[a-z]/.test(b)) - Number(/[a-z]/.test(a)) || b.length - a.length || a.localeCompare(b))[0];
  return inCase(bare(best));
}

function seatOf(filing: BoardFiling, d: Director): Seat {
  const own = nameOf(d.name);
  const committees = filing.committees.flatMap((c) => {
    const member = c.members.find((m) => nameOf(m.name) === own);
    return member ? [{ name: c.name, chair: member.chair }] : [];
  });
  return { symbol: filing.symbol, company: filing.company, category: d.category, roles: d.roles, since: d.appointed, committees, period_end: filing.period_end, source_url: filing.source_url };
}

type Person = { din: string; name: string; seats: Seat[] };

function people(filings: readonly BoardFiling[]): Person[] {
  const found = new Map<string, { names: string[]; seats: Map<string, Seat> }>();
  for (const filing of filings) {
    for (const d of filing.directors) {
      if (!d.din || !nameOf(d.name)) continue;
      const person = found.get(d.din) ?? { names: [], seats: new Map<string, Seat>() };
      found.set(d.din, { names: [...person.names, d.name], seats: new Map([...person.seats, [filing.symbol, seatOf(filing, d)]]) });
    }
  }
  return [...found].map(([din, p]) => ({ din, name: usualName(p.names), seats: [...p.seats.values()].sort((a, b) => a.symbol.localeCompare(b.symbol)) }));
}

/** Addresses: a person keeps the one they have; a name already taken gets the symbol of a company they serve. */
function addresses(everyone: readonly Person[], known: ReadonlyMap<string, string>): Map<string, string> {
  const slugs = new Map(everyone.flatMap((p) => (known.has(p.din) ? [[p.din, known.get(p.din)!] as const] : [])));
  const taken = new Set(slugs.values());
  for (const p of everyone) {
    if (slugs.has(p.din)) continue;
    const base = directorSlug(p.name) || "director";
    const tries = [base, ...p.seats.map((s) => `${base}-${s.symbol.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`)];
    let slug = tries.find((t) => !taken.has(t));
    for (let n = 2; !slug; n++) if (!taken.has(`${base}-${n}`)) slug = `${base}-${n}`;
    slugs.set(p.din, slug);
    taken.add(slug);
  }
  return slugs;
}

export function buildDirectors(filings: readonly BoardFiling[], known: ReadonlyMap<string, string>): DirectorRow[] {
  const everyone = people(filings).sort((a, b) => b.seats.length - a.seats.length || a.name.localeCompare(b.name) || a.din.localeCompare(b.din));
  const slugs = addresses(everyone, known);
  const byDin = new Map(everyone.map((p) => [p.din, p]));
  const boards = new Map<string, string[]>();
  for (const p of everyone) for (const s of p.seats) boards.set(s.symbol, [...(boards.get(s.symbol) ?? []), p.din]);
  return everyone.map((p) => {
    const shared = new Map<string, number>();
    if (p.seats.length >= MIN_SHARED) for (const s of p.seats) for (const other of boards.get(s.symbol)!) if (other !== p.din) shared.set(other, (shared.get(other) ?? 0) + 1);
    const colleagues = [...shared].filter(([, n]) => n >= MIN_SHARED)
      .map(([din, n]) => ({ slug: slugs.get(din)!, name: byDin.get(din)!.name, shared: n }))
      .sort((a, b) => b.shared - a.shared || a.name.localeCompare(b.name)).slice(0, MAX_COLLEAGUES);
    return { din: p.din, slug: slugs.get(p.din)!, name: p.name, boards: p.seats.length, seats: p.seats, colleagues };
  });
}

// ---- how a page names and describes a director -------------------------------

const TITLE_MAX = 60;
const DESCRIPTION_MAX = 160;
const cut = (text: string, max: number): string => (text.length <= max ? text : text.slice(0, max + 1).replace(/\s+\S*$/, ""));

export const isIndexed = (d: { boards: number }): boolean => d.boards >= MIN_BOARDS_INDEXED;

/** "TATA STEEL LIMITED" -> "Tata Steel", "HDFC BANK LIMITED" -> "HDFC Bank". */
export function plainCompany(name: string): string {
  const text = tidy(name).replace(/\s+(?:limited|ltd\.?)$/i, "");
  return /[a-z]/.test(text) ? text : text.replace(/[A-Z]+/g, (w) => (w.length <= 3 || !/[AEIOUY]/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase()));
}

export const directorTitle = (name: string): string =>
  [`${name}: Directorships and Boards`, `${name}: Directorships`, name].find((t) => t.length <= TITLE_MAX) ?? cut(name, TITLE_MAX);

const listed = (names: readonly string[]): string => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

export function directorDescription(d: { name: string; boards: number; seats: readonly { symbol: string; company: string }[] }): string {
  const names = d.seats.map((s) => plainCompany(s.company));
  const lead = `${d.name} sits on the ${d.boards === 1 ? "board of 1 company" : `boards of ${d.boards} companies`} listed on NSE`;
  const tail = " Role, start date and committees in each.";
  const some = [names.length, 5, 4, 3, 2, 1].filter((n) => n <= names.length)
    .map((n) => `${lead}: ${n < names.length ? `${names.slice(0, n).join(", ")} and ${names.length - n} more` : listed(names)}.`);
  return [...some.flatMap((s) => [s + tail, s]), `${lead}.`].find((t) => t.length <= DESCRIPTION_MAX) ?? cut(`${lead}.`, DESCRIPTION_MAX);
}
