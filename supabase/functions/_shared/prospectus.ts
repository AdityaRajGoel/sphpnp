/**
 * What an IPO prospectus says about the company itself, read from `pdftotext -layout` output:
 * its registration number, auditor, board, and the count of legal cases it discloses. What the
 * money is for and the listed companies it compares itself with come from the ruled tables
 * (prospectus-money.ts, prospectus-peers.ts), as do its largest customers and suppliers and its staff
 * (prospectus-trade.ts, prospectus-staff.ts).
 */
import { parseBoard, type ProspectusDirector } from "./prospectus-board.ts";
import { type CaseParty, parseCases, type ProspectusCases } from "./prospectus-cases.ts";
import type { MoneyLine, ProspectusMoney } from "./prospectus-money.ts";
import type { PeerRow, ProspectusPeers } from "./prospectus-peers.ts";
import type { ProspectusStaff } from "./prospectus-staff.ts";
import type { ProspectusTrade, TradeShares } from "./prospectus-trade.ts";
import { isExchangeDocument, type ProspectusDocument, type ProspectusKind } from "./prospectus-documents.ts";

export interface ProspectusFacts {
  cin: string | null;
  auditors: string[];
  directors: ProspectusDirector[];
  cases: ProspectusCases[];
  money: ProspectusMoney;
  peers: ProspectusPeers;
  trade: ProspectusTrade;
  staff: ProspectusStaff | null;
}

/** The cover pages. The tables wanted all come later, and the contents list in between names them. */
const COVER_LINES = 160;
const PEER = "peer review(?:ed)?";
const AUDITOR_HEADING = new RegExp(`^\\s*(?:joint )?statutory (?:(?:and|&|cum) ${PEER} )?auditors?(?:\\s*(?:and|&|cum)\\s*${PEER} auditors?)?(?: (?:of|to|for) (?:our|the) (?:company|issuer|issue|offer))?[*^#]*\\s*:?\\s*$`, "i");
/** "being M/s ABC & Associates, Chartered Accountants": how the definitions name the firm. */
const AUDITOR_DEFINED = /(?:being|namely|i\.e\.?)[,:]?\s+(?:M\/?s\.?\s*)?([A-Z][^,]{4,78}?),?\s*(?:\([^)]*\),?\s*)?(?:the\s+)?(?:independent\s+)?Chartered Accountants/;
const DEFINITION_LINES = 2_500;
const FIRM = /\b(?:LLP|Co\.?|Company|Associates|Chartered Accountants)(?=[\s,.)(]|$)/i;
const AUDITOR_NAME = /^[A-Z][A-Za-z.&' -]{5,78}$/;

const squash = (text: string): string => text.replace(/\s+/g, " ").trim();

function companyNumber(lines: string[]): string | null {
  return /\b[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}\b/.exec(lines.slice(0, COVER_LINES).join("\n"))?.[0] ?? null;
}

const auditorName = (cell: string): string =>
  squash(cell.replace(/^\s*(?:Name\s*(?:of [A-Za-z ]+)?:?\s*)?(?:M\/?s\.?\s*)?/i, "").replace(/[,(]?\s*\(?(?:Chartered(?:\s+Acc.*)?|formerly .*)$/i, "")).replace(/[*^#@,;\s]+$/, "");
const isFirm = (name: string): boolean => FIRM.test(name) && AUDITOR_NAME.test(name) && !/\b(?:our|by|certif|report|the|limited)\b/i.test(name);

/** The definitions list the term on the left and its meaning, wrapped, on the right. */
function definedAuditor(lines: string[]): string[] {
  for (let i = COVER_LINES; i < Math.min(lines.length, DEFINITION_LINES); i++) {
    if (!/^\s{0,12}(?:Joint )?(?:Statutory|Auditors?)\b/i.test(lines[i])) continue;
    const meaning = lines.slice(Math.max(0, i - 1), i + 5).map((l) => /^.{8,}?\s{2,}(\S.*)$/.exec(l)?.[1] ?? "").join(" ");
    const name = auditorName(AUDITOR_DEFINED.exec(squash(meaning))?.[1] ?? "");
    if (/statutory auditor/i.test(meaning) && isFirm(name)) return [name];
  }
  return [];
}

/** The firm, or both firms side by side when two audit jointly. */
function statutoryAuditors(lines: string[]): string[] {
  for (let i = COVER_LINES; i < lines.length; i++) {
    if (!AUDITOR_HEADING.test(lines[i])) continue;
    const next = lines.slice(i + 1, i + 7).find((l) => l.trim() && !/^\s*\d{1,3}\s*$/.test(l)) ?? "";
    const cells = next.trim().replace(/^Name\s+/, "").split(/\s{3,}/);
    const names = cells.map(auditorName);
    if (names.length <= 2 && names.every(isFirm)) return names;
  }
  return definedAuditor(lines);
}

export function parseProspectus(text: string): ProspectusFacts {
  const lines = text.split(/\r?\n/);
  return { cin: companyNumber(lines), auditors: statutoryAuditors(lines), directors: parseBoard(lines, COVER_LINES), cases: parseCases(lines, COVER_LINES), money: { uses: [], expenses: [] }, peers: { rows: [], left: 0 }, trade: { customers: null, suppliers: null }, staff: null };
}

/** `tried`: the document asked for first. `wrong`: those that turned out to be another company's; `document` is one of them when no other was found. */
export interface ProspectusReading extends ProspectusFacts { slug: string; document: ProspectusDocument; tried: string; wrong: string[] }

const KINDS: ProspectusKind[] = ["prospectus", "rhp", "drhp"];
const PARTIES: CaseParty[] = ["company", "subsidiaries", "promoters", "directors", "leaders"];
const CIN = /^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/;
const MAX_ROWS = 20, MAX_DEPARTMENTS = 30;
const MAX_LABEL = 400;
/** ₹10 lakh crore: more than any issue, so a larger amount is a wrong unit. */
const MAX_AMOUNT = 1e13;

const record = (value: unknown): Record<string, unknown> => (value && typeof value === "object" ? value as Record<string, unknown> : {});
const rows = (value: unknown, most = MAX_ROWS): Record<string, unknown>[] => (Array.isArray(value) ? value.slice(0, most).map(record) : []);
/** Printable text of a sane length with no long run of digits: a number in a name is never a name. */
const text = (value: unknown, max: number): string | null =>
  typeof value === "string" && value.trim() !== "" && value.length <= max && !/\d{5}|[<>]/.test(value) ? squash(value) : null;
const figure = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null);

const moneyLines = (value: unknown): MoneyLine[] => rows(value).flatMap((line) => {
  const label = text(line.label, MAX_LABEL), amount = figure(line.amount);
  return label && amount && amount <= MAX_AMOUNT ? [{ label, amount: Math.round(amount) }] : [];
});
/** All of a list or none of it: a line refused here would leave the rest short of its total. */
const wholeList = (value: unknown): MoneyLine[] => { const lines = moneyLines(value); return Array.isArray(value) && lines.length === value.length ? lines : []; };

/** Earnings and returns can be below zero; nothing here is in crores of crores. */
const signed = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= MAX_AMOUNT ? value : null);
function peersIn(value: unknown): ProspectusPeers {
  const listed = rows(record(value).rows).flatMap((r): PeerRow[] => {
    const name = text(r.name, 90);
    return name ? [{ name, own: r.own === true, revenue: signed(r.revenue), price: figure(r.price), eps: signed(r.eps), pe: figure(r.pe), ronw: signed(r.ronw), nav: signed(r.nav) }] : [];
  });
  return listed.some((r) => !r.own) ? { rows: listed, left: Math.min(MAX_ROWS, Math.round(figure(record(value).left) ?? 0)) } : { rows: [], left: 0 };
}

const DATE = /^20\d{2}-\d{2}-\d{2}$/;
const exchangeUrl = (value: unknown): string | null => (typeof value === "string" && isExchangeDocument(value) ? value : null);
const percent = (value: unknown): number | null => { const n = figure(value); return n !== null && n <= 100.01 ? n : null; };
/** One side of the trade; null unless every row has a figure for each period, or a null in its place. */
function sharesIn(value: unknown): TradeShares | null {
  const input = record(value), periods = rows(input.periods).flatMap((p) => (typeof p.end === "string" && DATE.test(p.end) && typeof p.months === "number" && p.months >= 1 && p.months <= 12 ? [{ end: p.end, months: Math.round(p.months) }] : []));
  const shares = (list: unknown): (number | null)[] | null => (Array.isArray(list) && list.length === periods.length && list.some((s) => percent(s) !== null) ? list.map(percent) : null);
  const top = rows(input.top).flatMap((r) => { const read = shares(r.shares), count = figure(r.count); return read && count && count <= 50 ? [{ count, shares: read }] : []; });
  const named = rows(input.named).flatMap((r) => { const read = shares(r.shares), name = text(r.name, 90); return read && name ? [{ name, shares: read }] : []; });
  return periods.length > 0 && top.length + named.length > 0 ? { periods, top, named } : null;
}
/** All of the departments or none: with one missing the rest would not come to the total. */
function staffIn(value: unknown): ProspectusStaff | null {
  const input = record(value), total = figure(input.total);
  const listed = rows(input.departments, MAX_DEPARTMENTS).flatMap((d) => { const name = text(d.name, 80), count = figure(d.count); return name && count ? [{ name, count }] : []; });
  if (!total || listed.reduce((sum, d) => sum + d.count, 0) !== total) return null;
  return { total, on: typeof input.on === "string" && DATE.test(input.on) ? input.on : null, departments: listed };
}

/** A posted reading, field by field; null when it names no known kind of document. */
export function cleanReading(value: unknown): ProspectusReading | null {
  const input = record(value);
  const document = record(input.document);
  const kind = KINDS.find((k) => k === document.kind);
  const slug = typeof input.slug === "string" && /^[a-z0-9-]{1,120}$/.test(input.slug) ? input.slug : null;
  if (!slug || !kind || typeof document.url !== "string" || !isExchangeDocument(document.url)) return null;
  const date = typeof document.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(document.date) ? document.date : null;
  return {
    slug,
    document: { kind, url: document.url, date },
    cin: typeof input.cin === "string" && CIN.test(input.cin) ? input.cin : null,
    auditors: Array.isArray(input.auditors) ? input.auditors.slice(0, 2).map((a) => text(a, 80)).filter((a): a is string => a !== null) : [],
    directors: rows(input.directors).flatMap((d) => {
      const name = text(d.name, 60), designation = text(d.designation, 120);
      return name && designation ? [{ name, designation }] : [];
    }),
    cases: rows(input.cases).flatMap((c): ProspectusCases[] => {
      const party = PARTIES.find((p) => p === c.party);
      const side = c.side === "against" || c.side === "by" ? c.side : null;
      return party && side ? [{ party, side, criminal: figure(c.criminal), tax: figure(c.tax), regulatory: figure(c.regulatory), disciplinary: figure(c.disciplinary), civil: figure(c.civil), amount: figure(c.amount) }] : [];
    }),
    money: { uses: wholeList(record(input.money).uses), expenses: wholeList(record(input.money).expenses) },
    peers: peersIn(input.peers),
    trade: { customers: sharesIn(record(input.trade).customers), suppliers: sharesIn(record(input.trade).suppliers) },
    staff: staffIn(input.staff),
    tried: exchangeUrl(input.tried) ?? document.url, wrong: (Array.isArray(input.wrong) ? input.wrong.slice(0, MAX_ROWS) : []).flatMap((u) => exchangeUrl(u) ?? []),
  };
}

/** How many of these things a reading found: a later document replaces an earlier one that found no more. */
export const completeness = (facts: ProspectusFacts): number =>
  [facts.cin !== null, facts.auditors.length > 0, facts.directors.length > 0, facts.cases.length > 0, facts.money.uses.length > 0, facts.money.expenses.length > 0, facts.peers.rows.length > 0,
    facts.trade.customers !== null, facts.trade.suppliers !== null, facts.staff !== null].filter(Boolean).length;
