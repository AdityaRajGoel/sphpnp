/**
 * The listed companies an IPO compares itself with, from the "Comparison of accounting ratios with
 * listed industry peers" table of its prospectus. SEBI asks every issue for this table.
 *
 * A figure is taken from the column its heading names, never counted across the row. Two checks
 * stand between a misread column and the page: the row's figures must follow each other in the
 * text of the document too, and earnings per share must come out near book value times the printed
 * return on net worth. That sum cannot tell those last two apart, so a percent sign under book
 * value refuses the table as well.
 */
import { unitOf } from "./prospectus-cases.ts";
import type { PageTable, TableCell } from "./prospectus-cells.ts";
import { companyKey } from "./prospectus-documents.ts";

/** Revenue in rupees; earnings, book value and price in rupees a share; return on net worth in percent. `symbol` is added when stored. */
export interface PeerRow { name: string; own: boolean; symbol?: string | null; revenue: number | null; price: number | null; eps: number | null; pe: number | null; ronw: number | null; nav: number | null }

/** `left`: companies in the table whose figures could not be trusted, so the page can say that the list is not whole. */
export interface ProspectusPeers { rows: PeerRow[]; left: number }

type Figure = "revenue" | "price" | "eps" | "pe" | "ronw" | "nav";
type Kind = Figure | "basic" | "face";
interface Column { left: number; right: number; kind: Kind; heading: string }

/**
 * A heading is what its first words say: "P/E on the closing price" is a P/E. Matched without its
 * spaces, because a narrow column breaks words anywhere: "Price/e arning s ratio".
 */
const HEADINGS: [Kind, RegExp][] = [
  ["pe", /P\/E|PE(?=ratio|multiple|\(|\d|\*|$)|price(?:to|\/|-)?earning/i],
  ["ronw", /RoNW|returnon(?:average)?net-?worth/i],
  ["nav", /NAV|netasset|bookvalue/i],
  ["face", /facevalue|parvalue/i],
  ["revenue", /revenue|turnover|totalincome|incomefromoperation|netsales/i],
  ["price", /closing|CMP|marketprice|shareprice/i],
  ["eps", /EPS|earnings?per/i],
  ["basic", /basic/i],
  ["eps", /diluted/i],
];
const NEEDED: Figure[] = ["eps", "pe", "ronw", "nav"];
const NOTHING = /^(?:n\.?\s?[am]\.?|nil|not\s+(?:applicable|available|ascertainable|meaningful)|[-\u2013\u2014]+|\[?\s*[\u25cf\u2022.]\s*\]?|\[\s*\])[*^#@$()\d\s]*$/i;
const NUMBER = /^(?:₹|Rs\.?)?\s*([(-]?)\s*(\d[\d,]*(?:\.\d+)?)\s*(?:%|x|times|\/-)?\s*\)?\s*(?:%|x)?\s*(?:[*^#@$~†]|\(\s*[\divx]{1,3}\s*\))*$/i;
const SEPARATOR = /\bpeers?\b|\bpeer\s+group\b|listed\s+(?:industry|companies|entit)/i;
export const COMPANY_END = /\s*[,(]?\s*\b(?:private|pvt\.?|limited|ltd\.?|inc\.?|plc|corporation|corp\.?)\b.*$/i;
export const FOOTNOTE = /(?:\s*(?:[*#^@$~†&]|\(\s*[\divx]{1,3}\s*\)|(?<=(?:Limited|Ltd\.?))\d))+$/i;
const BASIS = /[\s,(\u2013-]*(?:standalone|consolidated)\)?$/i;
const LONGEST_NAME = 90;
const MOST_ROWS = 16;
/** Earnings on the year's average shares, book value on the shares at its end: a fresh issue in the year moves them apart. */
const NEAR = { row: 2, table: 1.35, price: 1.25, proof: 1.02 };

const squash = (text: string): string => text.replace(/\s+/g, " ").trim();
export const isUnder = ([left, right]: TableCell, column: { left: number; right: number }): boolean =>
  Math.min(right, column.right) - Math.max(left, column.left) > Math.min(right - left, column.right - column.left) / 2;

/** A narrow column breaks a figure too: "13,061.5" and "7" on the line below. */
const BROKEN = /(\.\d*) (?=\d+\s*(?:%|\)|$))|(,) (?=\d)/;
export const whole = (text: string): string => squash(text).replace(BROKEN, "$1$2");
/** null for "NA" or "[●]", undefined for anything that is not a figure. */
export function peerFigure(text: string): number | null | undefined {
  const cell = whole(text);
  if (NOTHING.test(cell)) return null;
  const found = NUMBER.exec(cell);
  if (!found) return undefined;
  const value = Number(found[2].replace(/,/g, ""));
  return found[1] ? -value : value;
}

const nameKey = (name: string): string => name.replace(COMPANY_END, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
/** Whether a name is the company whose prospectus this is: its page's address is made from the same words. */
export const isIssuer = (name: string, slug: string): boolean => {
  if (/^(?:our|the)?company$/i.test(name.replace(/\s/g, ""))) return true;
  const key = nameKey(name).replace(/ /g, "-");
  return /\b(?:our|the)\s+company\b|^issuer\b/i.test(name) || (key.length > 2 && (slug === key || slug.startsWith(`${key}-`) || key.startsWith(`${slug}-`)));
};

/** The row from its name on: a serial number may stand in front, on its own or shaded twice. */
const fromName = (row: TableCell[]): TableCell[] => { const at = row.findIndex((c) => !/^\W*\d{0,2}\W*$/.test(squash(c[2]))); return at < 0 ? row : row.slice(at); };

function columnsOf(head: TableCell[][], row: TableCell[]): Column[] {
  const cells = head.flat();
  return fromName(row).slice(1).flatMap(([left, right]) => {
    const heading = squash(cells.filter((c) => isUnder(c, { left, right })).map((c) => c[2]).join(" ")), compact = heading.replace(/\s/g, "");
    const first = HEADINGS.map(([kind, re]) => ({ kind, at: compact.search(re) })).filter((h) => h.at >= 0).sort((a, b) => a.at - b.at)[0];
    if (!first) return [];
    const isBasic = first.kind === "eps" && /basic/i.test(compact) && !/diluted/i.test(compact);
    return [{ left, right, heading, kind: isBasic ? "basic" : first.kind }];
  });
}
/** The column of a kind; the diluted one where a figure is given both ways. undefined when two could be meant. */
function columnOf(columns: Column[], kind: Kind): Column | null | undefined {
  const all = columns.filter((c) => c.kind === kind);
  if (all.length < 2) return all[0] ?? null;
  const diluted = all.filter((c) => /diluted/i.test(c.heading.replace(/\s/g, "")));
  return all.length === 2 && diluted.length === 1 ? diluted[0] : undefined;
}

const figuresIn = (row: TableCell[]): number => fromName(row).slice(1).filter((c) => typeof peerFigure(c[2]) === "number").length;
const nameOf = (row: TableCell[]): string => squash(fromName(row)[0]?.[2] ?? "").replace(/^(?:\d{1,2}[.)]\s*|[a-z][.)]\s+)/i, "").replace(FOOTNOTE, "").trim();
const isName = (name: string): boolean => name.length >= 3 && name.length <= LONGEST_NAME && /^[A-Z0-9].*[a-z]{2}/i.test(name) && !/average|median|industry|highest|lowest|\btotal\b|source|note|^share|value/i.test(name);
/** Without "(formerly known as …)", its initials in brackets, or the basis its accounts are on. */
export const cleanName = (name: string): string => name.replace(/\s*\(\s*(?:formerly|earlier|previously|erstwhile|our|the)\b.*$/i, "").replace(BASIS, "").replace(/\s*\([^()]*(?:["\u201c\u201d]|board|20\d\d)[^()]*\)?$/i, "").replace(/(?<=\b(?:limited|ltd\.?))\s*\([A-Z]{2,}\)$/i, "").trim();
/** One word alone, such as "Unicommer", is a name the column cut off. */
const isWholeName = (name: string): boolean => COMPANY_END.test(name) || /\S\s+\S/.test(name);

/** The row's figures one after another on the page, as the other reader laid them out. */
function isInText(row: TableCell[], lines: string[]): boolean {
  // A broken figure stands on two lines there; three whole ones in order are enough to know the row by.
  const figures = fromName(row).slice(1).map((c) => squash(c[2])).filter((t) => typeof peerFigure(t) === "number" && !BROKEN.test(t)).map((t) => /\d[\d,]*(?:\.\d+)?/.exec(t)![0]);
  return figures.length >= 3 && lines.some((line) => {
    let at = 0;
    return figures.every((f) => { at = line.indexOf(f, at); const found = at >= 0; at += f.length; return found; });
  });
}

const ratioOf = (row: PeerRow): number | null => (row.eps && row.nav && row.ronw && row.nav > 0 ? row.eps / row.nav * 100 / row.ronw : null);
const median = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
/** Whether a row's figures fit each other. Book value and return swapped give the same sum. */
const isLikely = (row: PeerRow): boolean => { const ratio = ratioOf(row); return ratio === null || (ratio > 1 / NEAR.row && ratio < NEAR.row); };
/** Whether the columns are what their headings say: most rows must fit closely. */
function holdsTogether(rows: PeerRow[]): boolean {
  const ratios = rows.map(ratioOf).filter((r): r is number => r !== null);
  const middle = median(ratios);
  return ratios.length > 0 && middle > 1 / NEAR.table && middle < NEAR.table && rows.filter(isLikely).length * 2 > rows.length;
}
/** A P/E that its own price and earnings contradict: a split or a bonus between the two dates, most often. */
const isOwnSum = ({ price, eps, pe }: PeerRow): boolean => !price || !eps || !pe || (price / eps / pe > 1 / NEAR.price && price / eps / pe < NEAR.price);

/** A row with no "Limited" in its name is a company only when its price is its earnings times its P/E. "Net worth" or a date is not. */
const isPriced = ({ price, eps, pe }: PeerRow): boolean => !!price && !!eps && !!pe && price / eps / pe > 1 / NEAR.proof && price / eps / pe < NEAR.proof;

const NONE: ProspectusPeers = { rows: [], left: 0 };
function readTable(rows: TableCell[][], above: string, lines: string[], slug: string): ProspectusPeers {
  const start = rows.findIndex((r) => figuresIn(r) >= 3 && isName(nameOf(r)));
  if (start < 1) return NONE;
  const widest = rows.slice(start).reduce((best, r) => (r.length > best.length ? r : best), rows[start]);
  const columns = columnsOf(rows.slice(0, start), widest);
  const one = (kind: Kind) => columnOf(columns, kind);
  const at = { revenue: one("revenue"), price: one("price"), eps: one("eps") === null ? one("basic") : one("eps"), pe: one("pe"), ronw: one("ronw"), nav: one("nav") };
  // Two columns of one kind, such as two years side by side: which one is meant is not for us to say.
  if (NEEDED.some((kind) => !at[kind])) return NONE;
  const body = rows.slice(start);
  if (body.some((r) => r.slice(1).some((c) => c[2].includes("%") && [at.nav, at.eps, at.pe].some((column) => column && isUnder(c, column))))) return NONE;
  const unit = at.revenue ? unitOf(at.revenue.heading) ?? unitOf(above) : null;
  const divider = body.findIndex((r) => r.length <= 2 && figuresIn(r) === 0 && SEPARATOR.test(squash(r.map((c) => c[2]).join(" "))));
  // By name, once each: the table read on from the next page can be another one about the same companies.
  const doubted = new Set<string>();
  const found = body.flatMap((row, i): PeerRow[] => {
    const next = body[i + 1] ?? [], first = nameOf(row);
    const goesOn = !COMPANY_END.test(first) && next.length === 1 && figuresIn(next) === 0 && COMPANY_END.test(next[0][2]) && !SEPARATOR.test(next[0][2]);
    const name = goesOn ? `${first} ${nameOf(next)}` : first;
    if (figuresIn(row) < 2 || !isName(name)) return [];
    if (!isInText(row, lines) || !(isWholeName(name) || isIssuer(name, slug))) { if (COMPANY_END.test(name)) doubted.add(companyKey(cleanName(name))); return []; }
    const figure = (column: Column | null | undefined): number | null => { const cell = column && fromName(row).slice(1).find((c) => isUnder(c, column)); return cell ? peerFigure(cell[2]) ?? null : null; };
    const revenue = figure(at.revenue), pe = figure(at.pe);
    const read: PeerRow = {
      name, own: i < divider || isIssuer(name, slug),
      revenue: revenue !== null && unit !== null ? Math.round(revenue * unit) : null, price: figure(at.price),
      eps: figure(at.eps), pe: pe !== null && pe > 0 ? pe : null, ronw: figure(at.ronw), nav: figure(at.nav),
    };
    return read.own || COMPANY_END.test(name) || isPriced(read) ? [read] : [];
  });
  // The company on its own and with its subsidiaries: the second is what the others are given as.
  const own = found.filter((r) => r.own), kept = own.length > 1 ? own.find((r) => /consolidated/i.test(r.name)) ?? null : own[0] ?? null;
  const all = found.filter((r) => !r.own || r === kept).map((r) => ({ ...r, name: cleanName(r.name), pe: isOwnSum(r) ? r.pe : null }));
  const rowsKept = all.filter(isLikely);
  if (all.length > MOST_ROWS || !rowsKept.some((r) => !r.own) || !holdsTogether(all)) return NONE;
  for (const r of all) if (!r.own && !isLikely(r)) doubted.add(companyKey(r.name));
  for (const r of rowsKept) doubted.delete(companyKey(r.name));
  return { rows: rowsKept, left: doubted.size };
}

/** The first table that holds together, on its own page or carried on over the next. */
export function parsePeers(tables: PageTable[], laidOut: string, slug: string): ProspectusPeers {
  const lines = laidOut.split(/\r?\n/).map((line) => line.replace(/\s+/g, " ")), found = tables.filter((t) => t.kind === "peers");
  const readings = found.map((table) => {
    const next = found.find((t) => t.page === table.page + 1);
    const alone = readTable(table.rows, table.above ?? "", lines, slug);
    const on = next ? readTable([...table.rows, ...next.rows], table.above ?? "", lines, slug) : NONE;
    return on.rows.length > alone.rows.length ? on : alone;
  });
  return readings.reduce((best, r) => (r.rows.length > best.rows.length ? r : best), NONE);
}

/** Listed companies by the words of their name; null where two share it. */
export function byCompany(listed: { symbol: string; name: string }[]): Map<string, { symbol: string; name: string } | null> {
  const known = new Map<string, { symbol: string; name: string } | null>();
  for (const company of listed) { const key = companyKey(company.name); if (key) known.set(key, known.has(key) ? null : company); }
  return known;
}

/** Each rival with its NSE symbol and the name it is listed under, when just one listed company goes by that name. */
export function withSymbols(rows: PeerRow[], listed: { symbol: string; name: string }[]): PeerRow[] {
  const byKey = byCompany(listed);
  return rows.map((row) => { const match = row.own ? null : byKey.get(companyKey(row.name)) ?? null; return { ...row, name: match?.name ?? row.name, symbol: match?.symbol ?? null }; });
}
