/**
 * How much of its sales a company gets from its largest customers, and how much it buys from its
 * largest suppliers, from the ruled tables of its prospectus.
 *
 * Three checks stand between a misread column and the page: an amount and its share must give the
 * same total sales in every row of a period, ten customers cannot be less than five, and every
 * table of the document that gives the same share must give the same figure.
 */
import type { PageTable, TableCell } from "./prospectus-cells.ts";
import { companyKey } from "./prospectus-documents.ts";
import { byCompany, COMPANY_END, cleanName, FOOTNOTE, isIssuer, isUnder, whole } from "./prospectus-peers.ts";
import { type Period, periodOf } from "./prospectus-periods.ts";

/** Percent, one for each period; null where the document gives none. */
export interface TopShare { count: number; shares: (number | null)[] }
/** `symbol` is added when stored. */
export interface NamedShare { name: string; symbol?: string | null; shares: (number | null)[] }
/** Latest period first. `named`: only companies, never a person. */
export interface TradeShares { periods: Period[]; top: TopShare[]; named: NamedShare[] }
export interface ProspectusTrade { customers: TradeShares | null; suppliers: TradeShares | null }

type Side = keyof ProspectusTrade;
/** One figure of a table: who it is about, for which period, as an amount or a share. */
interface Entry { who: string; at: string; share: number | null; amount: number | null }

const WORDS: Record<Side, RegExp> = { customers: /customer|client/i, suppliers: /supplier|vendor/i };
const COUNTS: Record<string, number> = { one: 1, two: 2, three: 3, five: 5, ten: 10, twenty: 20 };
const COUNT = "(\\d{1,2}|one|two|three|five|ten|twenty)";
/** Read without spaces, because a narrow column breaks words anywhere: "Top 10 Custom ers". */
const TOP = [new RegExp(`top\\(?${COUNT}(?!\\d)`), new RegExp(`${COUNT}\\)?largest`)];
const TOP_ONE = /(?:largest|top|topsingle|singlelargest)(?:customer|client|supplier|vendor)(?!s)/;
const NOT_A_COUNT = /\d(?:to|-|\u2013|&)\d|otherthan|excluding|next|remaining|others|average|overseas|export|domestic|international|foreign|repeat|numberof/;
const NUMBERED = /^(?:customer|client|supplier|vendor)[^\d]{0,20}?(\d{1,2}|[a-j])\W*$/;
const SERIAL = /^\(?\d{1,2}[.)]+(?=[a-z])/;
const FIGURE = /^(?:₹|Rs\.?)?\s*(\d[\d,]*(?:\.\d+)?)\s*(%?)\s*(?:[*^#@$~†]|\(\s*[\divx]{1,3}\s*\))*$/i;
const PERCENT = /%|percent/i;
/** What the shares must not be a share of. */
const OTHER_BASIS = /receivable|payable|shareholding|equity shares?|outstanding|order\s*book/i;
const PURCHASES = /purchase|raw material|materials? (?:consumed|cost)|cost of (?:goods|material)|procure/i;
const ONLY_SHARE = /^\W*(?:as)?(?:a|in)?(?:%|percent)/;
/** Around a name: "Revenue from … and its subsidiaries". */
const BEFORE_NAME = /^(?:(?:\d{1,2}[.)]?|[a-z][.)]|M\/s\.?)\s*|(?:revenue|sales?|purchases?)\s+(?:from|to)\s+)+(?=[A-Z])/i, AFTER_NAME = /\s+(?:and|along with|including)\s+(?:its|their)\s.*$/i;
const LISTED = [1, 5, 10];
const MOST_PERIODS = 4, MOST_NAMED = 10;
/** Two tables of one document round differently, by no more than this many percentage points. */
const SAME_SHARE = 0.15;

const squash = (text: string): string => text.replace(/\s+/g, " ").trim();
const compact = (text: string): string => text.replace(/\s+/g, "").toLowerCase();
const keyOf = (p: Period): string => `${p.end}/${p.months}`;
const periodAt = (key: string): Period => ({ end: key.slice(0, 10), months: Number(key.slice(11)) });
/** What stands beside a name in the same row: "NA", its line of business, whether it is related. */
const NOT_GIVEN = /^(?:N\.?A\.?\s+)+/, NEXT_COLUMN = /(\b(?:limited|ltd\.?|inc\.?|plc|llp)\)?)\s+(?!liability\b)[a-z0-9].*$/i;
/** "Customer 1 Pvt.", "Supplier B Limited": a name withheld. */
const UNNAMED = /^(?:customer|client|buyer|supplier|vendor|party)s?\s*[-#]?\s*(?:\d+|[a-z])\b/i;
const isFigure = (cell: TableCell): boolean => FIGURE.test(whole(cell[2]));
const round = (n: number): number => Math.round(n * 100) / 100;

const sideOf = (text: string): Side | null => {
  const sides = (Object.keys(WORDS) as Side[]).filter((side) => WORDS[side].test(compact(text)));
  return sides.length === 1 ? sides[0] : null;
};
/** "Top 5 customers" is "top5", "Customer 3" is "no3", a company is its name; null for anything else. */
function whoIn(label: string): string | null {
  const text = compact(label).replace(SERIAL, "");
  if (NOT_A_COUNT.test(text)) return null;
  const count = TOP.map((re) => re.exec(text)?.[1]).find(Boolean);
  if (count) return `top${COUNTS[count] ?? Number(count)}`;
  if (TOP_ONE.test(text)) return "top1";
  const number = NUMBERED.exec(text)?.[1];
  if (number) return `no${/\d/.test(number) ? Number(number) : number.charCodeAt(0) - 96}`;
  const name = squash(label).replace(NOT_GIVEN, "").replace(BEFORE_NAME, "").replace(AFTER_NAME, "").replace(NEXT_COLUMN, "$1").replace(FOOTNOTE, "").trim();
  return !UNNAMED.test(name) && COMPANY_END.test(name) && name.replace(COMPANY_END, "").length > 2 && /^[A-Z0-9]/.test(name) && name.length <= 90 ? `=${cleanName(name)}` : null;
}

interface Reading { side: Side; entries: Entry[] }
const LONE_YEAR = /^20\d\d\W*$/;
const textOf = (cells: TableCell[]): string => squash(cells.map((c) => c[2]).join(" "));
/** The first cell with a figure after the label; a heading of years has none. */
const firstFigure = (row: TableCell[]): number => row.findIndex((c, i) => i > 0 && isFigure(c) && !LONE_YEAR.test(squash(c[2])));
/** A row that starts again with a new name after its figures is two rows set side by side. */
function sideBySide(row: TableCell[]): TableCell[][] {
  const starts = row.flatMap((c, i) => (i > 0 && !isFigure(c) && /[a-z]{3}/i.test(c[2]) && isFigure(row[i - 1]) ? [i] : []));
  return [0, ...starts].map((from, i) => row.slice(from, starts[i]));
}

/** A row's label with the lines under it that hold nothing else. */
function fullLabel(rows: TableCell[][], at: number): string {
  const label = rows[at].slice(0, firstFigure(rows[at])), below = rows.slice(at + 1);
  const end = below.findIndex((r) => r.length > 1 || (isFigure(r[0]) && !LONE_YEAR.test(squash(r[0][2]))) || !isUnder(r[0], { left: label[0]?.[0] ?? 0, right: label.at(-1)?.[1] ?? 0 }));
  return textOf([...label, ...below.slice(0, end < 0 ? below.length : end).flat()]);
}
/** "2026" alone, in a column headed "Fiscal", is that financial year. */
const periodDown = (label: string, heading: string): Period | null =>
  periodOf(label) ?? (LONE_YEAR.test(label) && /fiscal|financial year|\bFY\b/i.test(heading) ? periodOf(`Fiscal ${label}`) : null);

function readTable({ rows, above = "" }: PageTable): Reading[] {
  const start = rows.findIndex((r, i) => firstFigure(r) > 0 && (whoIn(fullLabel(rows, i)) !== null || periodOf(fullLabel(rows, i)) !== null || LONE_YEAR.test(textOf(r.slice(0, firstFigure(r))))));
  if (start < 1) return [];
  const head = rows.slice(0, start).flat(), said = `${textOf(head)} ${above}`;
  if (OTHER_BASIS.test(said)) return [];
  const headingOf = (cell: TableCell): string => textOf(head.filter((h) => isUnder(h, { left: cell[0], right: cell[1] })));
  const dated = rows.slice(start).some((r) => r.slice(1).some((c) => isFigure(c) && periodOf(headingOf(c))));
  const overall = dated ? null : periodOf(textOf(head)) ?? periodOf(above);
  const found: Record<Side, Entry[]> = { customers: [], suppliers: [] };
  let last: { who: string; side: Side } | null = null;
  const parts = rows.flatMap((r, i) => (i < start ? [] : sideBySide(r).map((row, part) => ({ i, row, part }))));
  for (const { i, row, part } of parts) {
    const first = firstFigure(row);
    if (first < 0) continue;
    const short = textOf(row.slice(0, first)), label = whoIn(short) || part > 0 ? short : fullLabel(rows, i), isOnlyShare = ONLY_SHARE.test(compact(short));
    const own = whoIn(label), side = sideOf(label) ?? sideOf(said), about = own && side ? { who: own, side } : isOnlyShare ? last : null;
    const down = own ? null : periodDown(label, headingOf(row[0]));
    let across: string | null = null, before: Period | null = null;
    last = about;
    if (OTHER_BASIS.test(label)) continue;
    for (const cell of row.slice(first).filter(isFigure)) {
      const heading = headingOf(cell);
      // Sideways, the share of the top five stands in the column after their sales, under "Percentage" alone.
      if (down) across = whoIn(heading) ?? (ONLY_SHARE.test(compact(heading)) ? across : null);
      const who = about ?? (across && side ? { who: across, side } : null), isShareColumn = PERCENT.test(compact(heading)), period = down ?? periodOf(heading) ?? overall ?? (isShareColumn ? before : null);
      before = period;
      if (!who || !period || (who.side === "suppliers" && !PURCHASES.test(`${said} ${label}`))) continue;
      const [, digits, sign] = FIGURE.exec(whole(cell[2]))!, value = Number(digits.replace(/,/g, ""));
      const isShare = sign === "%" || isShareColumn || PERCENT.test(compact(label));
      found[who.side].push({ who: who.who, at: keyOf(period), share: isShare ? value : null, amount: isShare ? null : value });
    }
  }
  return (Object.keys(found) as Side[]).filter((side) => found[side].some((e) => e.share !== null)).map((side) => ({ side, entries: found[side] }));
}

type Shares = Map<string, Map<string, number>>;
/** "Top 1", "Top 2", "Top 3" with falling shares are single customers, not running totals. */
function numbered(shares: Shares): Shares {
  const isList = [2, 3, 4].every((n) => { const one = shares.get(`top${n - 1}`), next = shares.get(`top${n}`); return !!one && !!next && [...next].every(([at, s]) => s <= (one.get(at) ?? 0) + 0.01); });
  return isList ? new Map([...shares].map(([who, byPeriod]) => [who.replace(/^top/, "no"), byPeriod])) : shares;
}
/** The shares of one table by who and period, without the periods whose figures do not fit each other. */
function proven(entries: Entry[]): Shares {
  const shares: Shares = new Map(), amounts: Shares = new Map(), wrong = new Set<string>();
  for (const { who, at, share, amount } of entries) {
    const into = share === null ? amounts : shares, held = into.get(who) ?? new Map<string, number>(), value = (share ?? amount)!;
    if ((held.has(at) && held.get(at) !== value) || (share !== null && share > 100.01)) wrong.add(at);
    into.set(who, held.set(at, value));
  }
  const totals = new Map<string, [number, number]>();
  for (const [who, byPeriod] of shares) for (const [at, share] of byPeriod) {
    const amount = amounts.get(who)?.get(at);
    if (!amount || !share) continue;
    // The total sales this row says there were, as a range: both figures are rounded.
    const [a, b] = totals.get(at) ?? [0, Infinity];
    const next: [number, number] = [Math.max(a, (amount - 0.5) / (share + 0.006) * 99.5), Math.min(b, (amount + 0.5) / Math.max(share - 0.006, 0.001) * 100.5)];
    if (next[0] > next[1]) wrong.add(at); else totals.set(at, next);
  }
  return new Map([...shares].map(([who, byPeriod]) => [who, new Map([...byPeriod].filter(([at]) => !wrong.has(at)))]));
}

/** Top 1, 5 and 10 from a list of customers one by one, where the list runs from the largest down. */
function addedUp(shares: Shares): Shares {
  const added: Shares = new Map(), periods = new Set([...shares.values()].flatMap((m) => [...m.keys()]));
  for (const at of periods) {
    const list: number[] = [];
    while (shares.get(`no${list.length + 1}`)?.has(at)) list.push(shares.get(`no${list.length + 1}`)!.get(at)!);
    if (!list.length || list.some((s, i) => i > 0 && s > list[i - 1])) continue;
    for (const count of LISTED.filter((n) => n <= list.length)) {
      const who = `top${count}`;
      added.set(who, (added.get(who) ?? new Map()).set(at, round(list.slice(0, count).reduce((a, b) => a + b, 0))));
    }
  }
  return added;
}

/** One company under two spellings ("Pvt. Ltd." one year, "Private Limited" the next) as one row, unless both have a share for the same period. */
function oncePerCompany(named: NamedShare[]): NamedShare[] {
  return named.reduce<NamedShare[]>((rows, next) => {
    const at = rows.findIndex((r) => companyKey(r.name) === companyKey(next.name) && r.shares.every((s, i) => s === null || next.shares[i] === null));
    return at < 0 ? [...rows, next] : rows.map((r, i) => (i === at ? { ...r, shares: r.shares.map((s, p) => s ?? next.shares[p]) } : r));
  }, []);
}

/** Everything the tables say together; null as soon as two of them differ. */
function merged(all: Shares[]): Shares | null {
  const out: Shares = new Map();
  for (const shares of all) for (const [who, byPeriod] of shares) for (const [at, share] of byPeriod) {
    const held = out.get(who) ?? new Map<string, number>(), before = held.get(at);
    if (before !== undefined && Math.abs(before - share) > SAME_SHARE) return null;
    out.set(who, before === undefined ? held.set(at, share) : held);
  }
  return out;
}

function sharesOf(readings: Reading[], side: Side, slug: string): TradeShares | null {
  const tables = readings.filter((r) => r.side === side).map((r) => numbered(proven(r.entries)));
  const all = merged(tables.flatMap((t) => [t, addedUp(t)]));
  if (!all) return null;
  const wanted = [...all.keys()].filter((who) => !who.startsWith("no"));
  const at = [...new Set(wanted.flatMap((who) => [...all.get(who)!.keys()]))].sort().reverse().slice(0, MOST_PERIODS);
  const row = (who: string): (number | null)[] => at.map((key) => all.get(who)!.get(key) ?? null);
  const has = (r: { shares: (number | null)[] }): boolean => r.shares.some((s) => s !== null);
  const top = wanted.filter((who) => /^top\d/.test(who)).map((who) => ({ count: Number(who.slice(3)), shares: row(who) })).filter(has).sort((a, b) => a.count - b.count);
  if (top.some((t, i) => i > 0 && t.shares.some((s, p) => s !== null && (top[i - 1].shares[p] ?? 0) > s + 0.01))) return null;
  const named = oncePerCompany(wanted.filter((who) => who.startsWith("=") && !isIssuer(who.slice(1), slug)).map((who) => ({ name: who.slice(1), shares: row(who) })).filter(has))
    .sort((a, b) => (b.shares.find((s) => s !== null) ?? 0) - (a.shares.find((s) => s !== null) ?? 0)).slice(0, MOST_NAMED);
  return top.length || named.length ? { periods: at.map(periodAt), top, named } : null;
}

const isAlone = (t: PageTable): boolean => /standalone/i.test(t.above ?? "") && !/consolidated/i.test(t.above ?? "");
/** The tables of one kind, each read under the headings of the page before when it has none. */
function readAll(tables: PageTable[]): Reading[] {
  const group = tables.some((t) => /consolidated/i.test(t.above ?? "")) ? tables.filter((t) => !isAlone(t)) : tables;
  return group.flatMap((table) => {
    const before = group.filter((t) => t.page === table.page - 1).at(-1), read = readTable(table);
    return read.length || !before ? read : readTable({ ...table, rows: [...before.rows, ...table.rows], above: before.above });
  });
}

export function parseTrade(tables: PageTable[], slug: string): ProspectusTrade {
  const readings = (["customers", "suppliers"] as const).flatMap((kind) => readAll(tables.filter((t) => t.kind === kind)));
  return { customers: sharesOf(readings, "customers", slug), suppliers: sharesOf(readings, "suppliers", slug) };
}

/** Each named company with its NSE symbol, when just one listed company goes by that name. */
export function tradeWithSymbols(trade: ProspectusTrade, listed: { symbol: string; name: string }[]): ProspectusTrade {
  const known = byCompany(listed);
  const linked = (side: TradeShares | null): TradeShares | null => side && { ...side, named: side.named.map((n) => { const match = known.get(companyKey(n.name)) ?? null; return { ...n, name: match?.name ?? n.name, symbol: match?.symbol ?? null }; }) };
  return { customers: linked(trade.customers), suppliers: linked(trade.suppliers) };
}
