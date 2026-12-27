/**
 * The count of legal cases an IPO prospectus discloses, read from `pdftotext -layout` output.
 *
 * These are statements about named companies, so a number in the wrong column is worse than no
 * number: the headings must come in the order the SEBI format sets (criminal, tax, ..., amount),
 * every row must fill every column, and a table that breaks either rule is dropped whole.
 */
/** "leaders": promoters and directors counted together, as some prospectuses do. */
export type CaseParty = "company" | "subsidiaries" | "promoters" | "directors" | "leaders";
export interface ProspectusCases {
  party: CaseParty;
  /** Cases filed against the party, or by it. */
  side: "against" | "by";
  /** Null where the prospectus says "not applicable" or gives no such column. */
  criminal: number | null;
  tax: number | null;
  regulatory: number | null;
  disciplinary: number | null;
  /** Civil cases and whatever the prospectus lists as other. */
  civil: number | null;
  /** In rupees; null when the prospectus says it cannot be worked out. */
  amount: number | null;
}
export type Side = ProspectusCases["side"];
type Measure = "criminal" | "tax" | "indirect" | "regulatory" | "disciplinary" | "civil" | "other" | "amount";

const HEADER_LINES = 18;
const TABLE_LINES = 110;
const LABEL_INDENT = 6;
/** How many lines a row's cells may be spread over. */
const ROW_DEPTH = 4;
const RUPEES: Array<[RegExp, number]> = [[/million|\bmn\b/i, 1e6], [/lakh|\blacs?\b/i, 1e5], [/crore/i, 1e7], [/thousand/i, 1e3]];
const HEADINGS: Array<[Measure, RegExp]> = [
  ["criminal", /Criminal/i], ["tax", /\bTax(?:ation)?\b/i], ["regulatory", /Statutory|Regulatory/i], ["disciplinary", /Discipli/gi],
  ["civil", /\bCivil\b|Other material/i], ["other", /\bOther\b(?! material)/gi], ["amount", /Aggregate|Amount/gi],
];
const FOOTNOTE = /(?:[*^#@$&~!%\u2020]+|\(\w{1,3}\))+$/;
const NOTHING = /^(?:nil|-+|\u2013|\u2014)$/i;
const UNKNOWN = /^(?:n\.?\/?a\.?|\[\u25cf\]|unascertainable|unquantifiable)$/i;
const NUMBER = /^\d[\d,]*(?:\.\d+)?$/;
const PAGE_LINE = /^\s*(?:page\s+)?\d{1,3}(?:\s*(?:of|\|)\s*\d{1,4})?\s*$|\bpage\s*\|?\s*\d{1,3}(?:\s*of\s*\d{1,4})?\s*$/i;

const PARTIES: Array<[CaseParty | "other", RegExp]> = [
  ["other", /KMP|SMP|\bSMs\b|Key Manag|Senior Manag|Management Personnel|\bGroup\b|Joint Venture|Associate|Employee|Partnership|\bFirm\b/i],
  ["leaders", /Promoters?\s*(?:\/|&|and)\s*(?:our\s+)?Directors?|Directors?\s*(?:\/|&|and)\s*(?:our\s+)?Promoters?/i],
  ["subsidiaries", /Subsid[ai]/i], ["promoters", /Promoter/i], ["directors", /Director/i], ["company", /Company|\bIssuer\b/i],
];
export const partyOf = (label: string): CaseParty | "other" | null => {
  const own = label.replace(/\((?:\d|other|excluding|except|who|not).*$/i, "").replace(/\b(?:other than|excluding|except|who are)\b.*$/i, "");
  return PARTIES.find(([, re]) => re.test(own))?.[0] ?? null;
};
const isProse = (line: string): boolean => line.trim().length > 60 && !/\S\s{3,}\S/.test(line.trim());
const isOneCell = (line: string): boolean => !/\S\s{3,}\S/.test(line.trim());
export const unitOf = (text: string): number | null => RUPEES.find(([re]) => re.test(text))?.[1] ?? null;

/** A cell's figure: 0 for "Nil", null for "N.A.", undefined for anything that is not a cell. */
export function cellValue(token: string): number | null | undefined {
  const bare = token.replace(FOOTNOTE, "") || token;
  if (NOTHING.test(bare)) return 0;
  if (UNKNOWN.test(bare)) return null;
  return NUMBER.test(bare) ? Number(bare.replace(/,/g, "")) : undefined;
}

interface Cell { x: number; value: number | null }
interface Row { label: string; at: number; cells: Cell[] }
const inPlace = (text: string) => (whole: string): string => text.padEnd(whole.length);

/** A line's leading words and the figures that close it, each with the position of its middle. */
function rowOf(line: string): Row {
  const text = line.replace(/\bNot\s+(?:Applicable|Ascertainable|Quantifiable|determinable)/gi, inPlace("N.A.")).replace(/\bNot\b(?=\s{2,}|\s*$)/g, "N.A")
    .replace(/\b(?:applicable|ascertainable|quantifiable)\b/gi, inPlace(""));
  const tokens = [...text.matchAll(/\S+/g)].map((m) => ({ text: m[0], x: m.index + m[0].length / 2, value: cellValue(m[0]) }));
  let from = tokens.length;
  while (from > 0 && (tokens[from - 1].value !== undefined || !tokens[from - 1].text.replace(FOOTNOTE, ""))) from--;
  return {
    label: tokens.slice(0, from).map((t) => t.text).join(" "), at: line.search(/\S/),
    cells: tokens.slice(from).flatMap((t) => (t.value === undefined ? [] : [{ x: t.x, value: t.value }])),
  };
}

export const add = (a: number | null, b: number | null): number | null => (a === null ? b : b === null ? a : a + b);
export const rupees = (amount: number | null, unit: number | null): number | null =>
  amount === null || (unit === null && amount !== 0) ? null : Math.round(amount * (unit ?? 1));

/** Some print "Nil" or "-" as the amount beside cases they do list: not stated, rather than zero. */
const stated = (row: ProspectusCases): ProspectusCases =>
  row.amount === 0 && [row.criminal, row.tax, row.regulatory, row.disciplinary, row.civil].some((n) => n) ? { ...row, amount: null } : row;

/** Company first, no party twice, and whole numbers of cases, or nothing at all. */
export function checked(read: ProspectusCases[]): ProspectusCases[] {
  // "Not applicable" in every column says there is no such party.
  const rows = read.filter((r) => [r.criminal, r.tax, r.regulatory, r.disciplinary, r.civil].some((n) => n !== null));
  const keys = rows.map((r) => `${r.party}|${r.side}`);
  const counts = rows.flatMap((r) => [r.criminal, r.tax, r.regulatory, r.disciplinary, r.civil]);
  const whole = keys.includes("company|against") && ["directors", "promoters", "leaders"].some((p) => keys.includes(`${p}|against`));
  return whole && new Set(keys).size === keys.length && counts.every((n) => n === null || Number.isInteger(n)) ? rows.map(stated) : [];
}

interface Column { key: Measure; x: number }
interface Columns { list: Column[]; /** Not the usual order: every figure must also sit under its own heading. */ placed: boolean }

/** How far apart two headings must be to belong to different columns. */
const SAME_COLUMN = 7;
/** The most the figures of one row may differ in how far they sit from their headings: two swapped columns differ by more. */
const STRAY = 18;
/** A blank cell shows as a gap at least this many times wider than any other in its row. */
const BLANK_GAP = 1.7;
const USUAL: Measure[] = ["criminal", "tax", "indirect", "regulatory", "disciplinary"];

const headingAt = (header: string[], re: RegExp): number | null => {
  const at = header.flatMap((line) => { const m = [...line.matchAll(new RegExp(re.source, "gi"))]; return m.map((x) => x.index + x[0].length / 2); });
  if (at.length === 0) return null;
  // The amount closes the table, and its word can also stand further left, in a title; so can "other", in a row label.
  if (re.global) return Math.max(...at);
  const line = header.find((l) => re.test(l)) ?? "";
  const first = re.exec(line);
  return first ? first.index + first[0].length / 2 : null;
};

/** Some tables count direct and indirect tax in columns of their own. */
function taxColumns(header: string[]): Column[] {
  const direct = headingAt(header, /\bDirect\b/i), indirect = headingAt(header, /\bIndirect\b/i), tax = headingAt(header, /\bTax(?:ation)?\b/i);
  if (direct !== null && indirect !== null && indirect - direct > SAME_COLUMN) return [{ key: "tax", x: direct }, { key: "indirect", x: indirect }];
  return tax === null ? [] : [{ key: "tax", x: tax }];
}

/** The table's columns, left to right; null when criminal, tax, civil or the amount is missing. */
function columnsOf(header: string[]): Columns | null {
  const place = (key: Measure, re: RegExp): Column[] => { const x = headingAt(header, re); return x === null ? [] : [{ key, x }]; };
  const found = HEADINGS.flatMap(([key, re]) => (key === "tax" ? taxColumns(header) : place(key, re)));
  const first = Math.min(...found.filter((c) => c.key !== "other").map((c) => c.x));
  const titles = header.filter((l) => !(isOneCell(l) && l.trim().length > 30));
  const material = found.some((c) => c.key === "civil" || c.key === "other") ? null : headingAt(titles, /\bMaterial\b/i);
  const civil = found.find((c) => c.key === "civil");
  // "Other" is a column of its own, the civil column under another name, or "Directors (other than …)" in the row labels.
  const list = [...found.filter((c) => !(c.key === "other" && (c.x < first || (civil && Math.abs(civil.x - c.x) <= SAME_COLUMN)))),
    ...(material === null ? [] : [{ key: "civil" as const, x: material }])].sort((a, b) => a.x - b.x);
  const keys = list.map((c) => c.key);
  if (!keys.includes("criminal") || !keys.includes("tax") || keys[keys.length - 1] !== "amount" || !(keys.includes("civil") || keys.includes("other"))) return null;
  const inOrder = keys.filter((k) => USUAL.includes(k)).join() === USUAL.filter((k) => keys.includes(k)).join() && USUAL.includes(keys[keys.filter((k) => USUAL.includes(k)).length - 1]);
  return { list, placed: !inOrder };
}

/** Whether each figure sits under its heading, allowing for the row being set a little to one side. */
function sitsUnder(cells: Cell[], columns: Column[]): boolean {
  const shifts = cells.map((c, k) => c.x - columns[k].x);
  return Math.max(...shifts) - Math.min(...shifts) <= STRAY;
}

/** A row's figures in column order; null when they cannot be told apart. */
function figuresOf(cells: Cell[], { list, placed }: Columns): (number | null)[] | null {
  if (cells.length === list.length) return !placed || sitsUnder(cells, list) ? cells.map((c) => c.value) : null;
  if (cells.length !== list.length - 1 || placed || cells.length < 4) return null;
  const gaps = cells.slice(1).map((c, k) => c.x - cells[k].x);
  const widest = Math.max(...gaps);
  const at = gaps.indexOf(widest);
  if (gaps.some((g, k) => k !== at && widest < g * BLANK_GAP)) return null;
  const values = cells.map((c) => c.value);
  return [...values.slice(0, at + 1), null, ...values.slice(at + 1)];
}

const SAYS = /^(by|against)\b/i;
/** A row that starts with "By" or "Against", with the lines its label and figures wrap onto. */
function wholeRow(body: string[], i: number, width: number, margin: number): { label: string; cells: Cell[]; used: number } {
  const first = rowOf(body[i]);
  let { cells } = first;
  let label = first.label;
  let used = 1;
  const isOpen = () => cells.length < width || /\b(?:our|the)$/i.test(label);
  while (used < ROW_DEPTH && isOpen() && body[i + used] !== undefined) {
    const next = rowOf(body[i + used]);
    if (next.at <= margin && SAYS.test(next.label)) break;
    if (next.cells.length > 0 && cells.length + next.cells.length > width) break;
    const words = next.at <= margin ? next.label : "";
    if (cells.length === width && !words) break;
    cells = [...cells, ...next.cells].sort((a, b) => a.x - b.x);
    if (words && /\b(?:our|the)$/i.test(label)) label = `${label} ${words}`;
    used++;
  }
  return cells.length >= first.cells.length ? { label, cells, used } : { label: first.label, cells: first.cells, used: 1 };
}

/** The SEBI format: one row for each party and side, one column for each kind of case. */
function readGrid(lines: string[], first: number): ProspectusCases[] {
  const above = lines.slice(Math.max(0, first - HEADER_LINES), first).filter((l) => l.trim() && !PAGE_LINE.test(l));
  const prose = above.reduce((last, l, i) => (isProse(l) ? i : last), -1);
  const header = above.slice(prose + 1);
  const columns = columnsOf(header);
  if (!columns) return [];
  const width = columns.list.length;
  const unit = unitOf(header.join(" ")) ?? unitOf(above.join(" "));
  const margin = lines[first].search(/\S/) + LABEL_INDENT;
  const rows: ProspectusCases[] = [];
  let party = partyOf(header[header.length - 1] ?? "");
  const body = lines.slice(first, first + TABLE_LINES).filter((l) => l.trim() && !PAGE_LINE.test(l));
  for (let i = 0; i < body.length; i++) {
    const line = body[i];
    const alone = rowOf(line);
    const says = alone.at <= margin ? SAYS.exec(alone.label)?.[1].toLowerCase() as Side | undefined : undefined;
    if (!says) {
      if (alone.cells.length === 0) {
        if (isOneCell(line) && !isProse(line)) party = partyOf(alone.label) ?? party;
        else if (isProse(line) && rows.length) break;
        continue;
      }
      // A single figure is part of a heading or a wrapped "Not Applicable"; "KMP/SMP" rows are not shown.
      if (alone.cells.length === 1 || (partyOf(alone.label) === "other" && alone.cells.length >= width - 1)) continue;
      // Figures with no "By" or "Against" of their own: a note under the table ends it, anything else spoils it.
      if (rows.length && alone.label.length > 25) break;
      return [];
    }
    const { label, cells, used } = wholeRow(body, i, width, margin);
    i += used - 1;
    const named = label.replace(/^(?:by|against)\s*(?:our|the)?\s*/i, "");
    // The row's own words come first, then the heading above it. A party this page has no row for is passed over.
    party = named ? partyOf(named) ?? "other" : party;
    if (!party) return [];
    if (party === "other") continue;
    const values = figuresOf(cells, columns);
    if (!values) return [];
    const cell = (key: Measure) => { const k = columns.list.findIndex((c) => c.key === key); return k < 0 ? null : values[k]; };
    rows.push({ party, side: says, criminal: cell("criminal"), tax: add(cell("tax"), cell("indirect")), regulatory: cell("regulatory"), disciplinary: cell("disciplinary"),
      civil: add(cell("civil"), cell("other")), amount: rupees(cell("amount"), unit) });
  }
  return checked(rows);
}

const LIST_HEADING = /\b(?:cases?|litigations?|proceedings?)\s+(?:filed\s+|initiated\s+|pending\s+)?(against|by)\s+(?:our\s+|the\s+)?([A-Za-z ]+?(?:\([A-Za-z ]+\))?)\s*:?\s*$/i;
const LIST_ROWS: Array<[Exclude<Measure, "amount" | "other" | "disciplinary" | "indirect">, RegExp]> = [
  ["criminal", /Criminal/i], ["tax", /\bTax(?:ation)?\b|\bGST\b/i], ["regulatory", /Statutory|Regulatory/i], ["civil", /Civil|Other/i],
];

/** The older format: a short list of its own for each party and side. */
function readLists(lines: string[], first: number): ProspectusCases[] {
  const rows: ProspectusCases[] = [];
  let open: { party: CaseParty | "other"; side: Side; unit: number | null; seen: Map<string, [number | null, number | null]> } | null = null;
  const close = () => {
    if (!open || open.party === "other") return true;
    const { party, side, unit, seen } = open;
    if (!seen.has("criminal") || !seen.has("tax")) return false;
    const count = (key: string) => seen.get(key)?.[0] ?? null;
    const amount = [...seen.values()].map((v) => v[1]).reduce(add, null);
    rows.push({ party, side, criminal: count("criminal"), tax: count("tax"), regulatory: count("regulatory"), disciplinary: null, civil: count("civil"), amount: rupees(amount, unit) });
    return true;
  };
  for (const line of lines.slice(first, first + TABLE_LINES).filter((l) => l.trim() && !PAGE_LINE.test(l))) {
    const heading = line.trim().length < 90 ? LIST_HEADING.exec(line.trim()) : null;
    const party = heading ? partyOf(heading[2]) : null;
    if (heading && party) {
      if (!close()) return [];
      open = { party, side: heading[1].toLowerCase() as Side, unit: null, seen: new Map() };
      continue;
    }
    if (!open) return [];
    if (/Nature of|Amount/i.test(line) && open.seen.size === 0) { open = { ...open, unit: unitOf(line) ?? open.unit }; continue; }
    const { label, cells } = rowOf(line);
    const values = cells.map((c) => c.value);
    const key = LIST_ROWS.find(([, re]) => re.test(label))?.[0];
    if (values.length !== 2 || !key) { if (isProse(line)) break; continue; }
    const held = open.seen.get(key);
    open = { ...open, seen: new Map(open.seen).set(key, held ? [add(held[0], values[0]), add(held[1], values[1])] : [values[0], values[1]]) };
  }
  return close() ? checked(rows) : [];
}

const NAMED_START = /^\s*Criminal\b.*\bagainst\b.*\bCompany\b/i;
const NAMED_ROWS: typeof LIST_ROWS = [["criminal", /Criminal/i], ["tax", /\bTax(?:ation)?\b|\bGST\b/i], ["regulatory", /Statutory|Regulatory/i], ["civil", /Civil|Other/i]];

/** One long list where each line names the kind of case, the side and the party: "Criminal proceedings against our Company". */
function readNamed(lines: string[], first: number): ProspectusCases[] {
  const unit = unitOf(lines.slice(Math.max(0, first - 8), first).join(" "));
  const held = new Map<string, ProspectusCases>();
  let party: CaseParty | "other" = "company";
  const body = lines.slice(first, first + TABLE_LINES).filter((l) => l.trim() && !PAGE_LINE.test(l));
  for (const [i, line] of body.entries()) {
    const { label, cells } = rowOf(line);
    if (cells.length === 0) {
      if (isProse(line) && held.size) break;
      if (/^(?:litigations?|cases?|proceedings?)\b.*\b(?:involving|of|against)\b/i.test(label)) party = partyOf(label) ?? party;
      continue;
    }
    if (cells.length === 1 && isOneCell(line)) continue;
    const key = NAMED_ROWS.find(([, re]) => re.test(label))?.[0];
    if (cells.length !== 2 || !key) { if (held.size && label.length > 25) break; return []; }
    const says = /\b(against|by)\s+(?:our|the)\b\s*(.*)$/i.exec(label);
    const words = says && !says[2] ? rowOf(body[i + 1] ?? "").label : says?.[2] ?? "";
    // "Actions by statutory authorities" and tax claims are brought against whoever the section is about.
    const own = partyOf(words) ?? party;
    if (own === "other") continue;
    const side = says && partyOf(words) ? says[1].toLowerCase() as Side : "against";
    const id = `${own}|${side}`;
    const row = held.get(id) ?? { party: own, side, criminal: null, tax: null, regulatory: null, disciplinary: null, civil: null, amount: null };
    held.set(id, { ...row, [key]: add(row[key], cells[0].value), amount: add(row.amount, rupees(cells[1].value, unit)) });
  }
  return checked([...held.values()]);
}

/** The cases disclosed, by party; empty when no table reads cleanly from end to end. */
export function parseCases(lines: string[], from: number): ProspectusCases[] {
  for (let i = from; i < lines.length; i++) {
    const line = lines[i];
    // The headings themselves can say "against our Promoters", but never left of "Criminal".
    const heading = Math.max(-1, ...lines.slice(Math.max(0, i - HEADER_LINES), i).filter((l) => !isProse(l)).map((l) => l.search(/Criminal/i)));
    if (/^\s*(?:by|against)\s+(?:our|the|company)\b/i.test(line) && line.search(/\S/) < heading) {
      const rows = readGrid(lines, i);
      if (rows.length) return rows;
    }
    if (NAMED_START.test(line) && rowOf(line).cells.length === 2) {
      const rows = readNamed(lines, i);
      if (rows.length) return rows;
    }
    if (line.length < 110 && partyOf(LIST_HEADING.exec(line.trim())?.[2] ?? "") === "company") {
      const rows = readLists(lines, i);
      if (rows.length) return rows;
    }
  }
  return [];
}
