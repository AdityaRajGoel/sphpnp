/**
 * The board and legal case tables of an IPO prospectus, read from the ruled tables that
 * scripts/prospectus-tables.py finds. Each cell carries its left and right edge, so a figure
 * is matched to the heading it stands under rather than counted across the row.
 *
 * As in the text readers, a table with one cell that does not fit is dropped whole.
 */
import { isRoleText, type ProspectusDirector, ROLE, wholeBoard } from "./prospectus-board.ts";
import { add, type CaseParty, cellValue, checked, partyOf, type ProspectusCases, rupees, type Side, unitOf } from "./prospectus-cases.ts";

/** Left edge, right edge, text. */
export type TableCell = [number, number, string];
/** `kind` marks the tables found for one parser, such as prospectus-money.ts; `above` is the text just over them, which can hold their unit. */
export interface PageTable { page: number; rows: TableCell[][]; kind?: "money" | "peers" | "customers" | "suppliers" | "staff"; above?: string }

/** A cell that holds a director number and nothing else: an address can carry an eight-digit telephone number. */
const DIN = /^\W*(?:DIN\W*)?\d{8}\W*$/i;
const MAX_PAGES_ON = 3;
const MAX_HEADER_ROWS = 40;
/** How far a cell's edge may miss the edge it belongs to, in points. */
const EDGE = 4;

const squash = (text: string): string => text.replace(/\s+/g, " ").trim();
interface Edges { left: number; right: number }
const edgesOf = ([left, right]: TableCell): Edges => ({ left, right });
const shared = (cell: TableCell, column: Edges): number => Math.min(cell[1], column.right) - Math.max(cell[0], column.left);
/** Whether a cell and a column cover the same ground: half of the narrower one, at least. */
const isUnder = (cell: TableCell, column: Edges): boolean =>
  shared(cell, column) > Math.min(cell[1] - cell[0], column.right - column.left) / 2;

/** A table and the ones on the pages after it that could carry it on. */
const runFrom = (tables: PageTable[], at: number): TableCell[][] => {
  const { page } = tables[at];
  const next = tables.slice(at + 1).filter((t) => t.page > page && t.page <= page + MAX_PAGES_ON);
  return [...tables[at].rows, ...next.flatMap((t) => t.rows)];
};

const headingUnder = (header: TableCell[], re: RegExp): Edges | null => {
  const cell = header.find((c) => re.test(squash(c[2])));
  return cell ? edgesOf(cell) : null;
};

/** A cell holding a name with the designation on the lines below it. */
function nameAndRole(text: string): ProspectusDirector | null {
  const lines = text.split("\n").map(squash).filter(Boolean);
  const from = lines.findIndex((_, i) => i > 0 && ROLE.test(lines[i]) && isRoleText(lines.slice(i).join(" ")));
  return from < 0 ? null : { name: lines.slice(0, from).join(" "), designation: lines.slice(from).join(" ").replace(/^designation\s*:?\s*/i, "") };
}

/** The rest of a row cut in two, by the foot of a page or by shading behind each line: more of the name, of the title, or only of the address. */
function carriedOn(person: ProspectusDirector, row: TableCell[], name: Edges, role: Edges | null): ProspectusDirector {
  const within = (column: Edges | null) => squash(row.filter((c) => column && isUnder(c, column) && c[1] - c[0] <= column.right - column.left + 4 * EDGE).map((c) => c[2]).join(" "));
  // A shaded line can be read twice, on its own and in the whole cell.
  const joined = (text: string, more: string) => (` ${squash(text)} `.toLowerCase().includes(` ${more} `.toLowerCase()) ? text : squash(`${text} ${more}`));
  const more = within(name);
  if (!role && isRoleText(more)) return { ...person, designation: joined(person.designation, more) };
  return { name: joined(person.name, more), designation: joined(person.designation, within(role)) };
}

const isNumbered = (row: TableCell[]): boolean => row.some((c) => DIN.test(c[2]));
const isBoardHeading = (row: TableCell[]): boolean => row.some((c) => /\b(?:Name|DIN|S(?:r|l)\.? ?No)\b/i.test(c[2]));

/** The table and what carries it on: the first table of each page after it, while that one still lists director numbers. */
function boardTables(tables: PageTable[], at: number): TableCell[][][] {
  const { page } = tables[at];
  const next = Array.from({ length: MAX_PAGES_ON }, (_, n) => tables.find((t) => t.page === page + n + 1)?.rows ?? []);
  const end = next.findIndex((rows) => !rows.some(isNumbered));
  return [tables[at].rows, ...(end < 0 ? next : next.slice(0, end))];
}

/** Whether a table speaks of director numbers; the company's own number, often printed just above the board, is another matter. */
const namesNumbers = (rows: TableCell[][]): boolean => rows.some((row) => row.some((c) => /\bDIN\b|(?<!\b(?:Corporate|Company)\s+)Identification/i.test(c[2])));
/** A table without a single director number carries on over the page only when it is the last on its own page. */
const isBeforeAnother = (tables: PageTable[], at: number): boolean =>
  !tables[at].rows.some(isNumbered) && tables.slice(at + 1).some((t) => t.page === tables[at].page);
/** The second half of a board whose first half is on the page before: never a board of its own. */
const isSecondHalf = (tables: PageTable[], at: number): boolean =>
  tables.find((t) => t.page === tables[at].page) === tables[at] && tables.some((t) => t.page === tables[at].page - 1 && namesNumbers(t.rows) && t.rows.some(isNumbered));

function boardAt(tables: PageTable[], at: number): ProspectusDirector[] | null {
  if (!namesNumbers(tables[at].rows) || isBeforeAnother(tables, at) || isSecondHalf(tables, at)) return null;
  // The heading can stand alone at the foot of a page, with every row on the next.
  const rows = boardTables(tables, at).flat();
  const first = rows.findIndex(isNumbered);
  if (first < 0) return null;
  const header = rows.slice(0, first).flat();
  if (header.some((c) => /birth|occupation|shareholder|\bPAN\b/i.test(c[2]))) return null;
  const name = headingUnder(header, /\bName\b/i);
  const role = headingUnder(header, /Designation/i);
  if (!name) return null;
  const personIn = (row: TableCell[]): ProspectusDirector | null => {
    const others = row.filter((c) => !DIN.test(c[2]));
    const named = others.find((c) => isUnder(c, name));
    const titled = role ? others.find((c) => c !== named && isUnder(c, role)) : undefined;
    if (!named) return null;
    return titled ? { name: squash(named[2]), designation: squash(titled[2]) } : nameAndRole(named[2]);
  };
  const people: ProspectusDirector[] = [];
  for (const row of rows.slice(first)) {
    if (isNumbered(row)) {
      const person = personIn(row);
      if (!person) return null;
      people.push(person);
    } else if (!isBoardHeading(row)) {
      const last = people.pop();
      if (last) people.push(carriedOn(last, row, name, role));
    }
  }
  return wholeBoard(people.map((p) => ({ ...p, name: p.name.replace(/^(?:Name\s*:\s*)/i, "") })));
}

type Measure = "criminal" | "tax" | "indirect" | "regulatory" | "disciplinary" | "civil" | "other" | "amount";
interface Column extends Edges { key: Measure }
const HEADINGS: Array<[Measure, RegExp]> = [
  ["criminal", /Criminal/i], ["tax", /\bTax(?:ation)?\b/i], ["regulatory", /Statutory|Regulat/i], ["disciplinary", /Discipli/i],
  ["civil", /\bCivil\b/i], ["other", /\bOthers?\b/i], ["amount", /Aggregate|Amount/i],
];
const SAYS = /^(by|against)\b/i;
const OPEN_ENDED = /\b(?:our|the|and|&|by|against)$/i;

/** The heading cells as columns, left to right; null unless each stands clear of the next. */
function columnsOf(header: TableCell[]): Column[] | null {
  const bare = header.map(([l, r, t]): TableCell => [l, r, squash(t).replace(/\([^)]*\)?/g, " ")]);
  const criminal = headingUnder(bare, /Criminal/i);
  if (!criminal) return null;
  const right = bare.filter((c) => c[0] >= criminal.left - EDGE);
  const at = (key: Measure, re: RegExp): Column[] => { const found = headingUnder(right, re); return found ? [{ key, ...found }] : []; };
  const direct = at("tax", /\bDirect\b/i), indirect = at("indirect", /\bIndirect\b|^GST$/i);
  const found = HEADINGS.flatMap(([key, re]) => (key === "tax" && direct.length && indirect.length ? [...direct, ...indirect] : at(key, re)));
  const civil = found.some((c) => c.key === "civil") ? [] : at("civil", /\bMaterial\b/i);
  const all = [...found, ...civil].sort((a, b) => a.left - b.left);
  // "Other material litigation" and "Actions against our Promoters" name one column twice.
  const columns = all.filter((c) => !(c.key === "other" && all.some((o) => o.key !== "other" && shared([c.left, c.right, ""], o) > EDGE)));
  const keys = columns.map((c) => c.key);
  const isClear = columns.every((c, i) => i === 0 || c.left >= columns[i - 1].right - EDGE);
  return isClear && keys.includes("tax") && keys.includes("amount") && (keys.includes("civil") || keys.includes("other")) ? columns : null;
}

interface Group { party: CaseParty | "other" | null; side: Side; label: string; cells: Map<Measure, string> }

/** The figures of a row by column; null when one cell answers to two columns or none. */
function figuresIn(row: TableCell[], columns: Column[]): Map<Measure, string> | null {
  const placed = row.map((cell) => ({ cell, under: columns.filter((c) => isUnder(cell, c)) }));
  if (placed.some((p) => p.under.length !== 1)) return null;
  const joined = new Map<Measure, string>();
  for (const { cell, under } of placed) joined.set(under[0].key, squash(`${joined.get(under[0].key) ?? ""} ${cell[2]}`));
  return joined;
}

const figure = (text: string): number | null | undefined =>
  /^not\b/i.test(text) ? null : cellValue(text.replace(/^(?:₹|Rs\.?|INR|[*#^@$])\s*/i, "").replace(/\s+(?=[(*^#@$&])/g, ""));

const OWN_UNIT = /^(?:₹|Rs\.?|INR)?\s*(\d[\d,]*(?:\.\d+)?)\s*(million|mn|lakhs?|lacs?|crores?)\b[\s*#^]*(?:\(\w{1,3}\))*$/i;
const NOT_WORKED_OUT = /ascertain|quantif|determin/i;
const FOREIGN = /US\$|\bUSD\b|[€£]/i;
/** An amount in rupees: null where the company has not worked it out or gives part of it in another currency, undefined for anything else that is not one. */
function amountIn(text: string, unit: number | null): number | null | undefined {
  const own = OWN_UNIT.exec(text);
  if (own) return rupees(Number(own[1].replace(/,/g, "")), unitOf(own[2]));
  if (NOT_WORKED_OUT.test(text.replace(/\s/g, "")) || FOREIGN.test(text)) return null;
  const value = figure(text);
  return value === undefined ? undefined : rupees(value, unit);
}

/** Disciplinary action is asked about promoters only, so some leave that cell empty for the others. Any other blank is a figure not read. */
const mayBeBlank = (key: Measure, party: Group["party"]): boolean => key === "disciplinary" && party !== "promoters" && party !== "leaders";

function rowFrom(group: Group, columns: Column[], unit: number | null): ProspectusCases | null {
  const read = ({ key }: Column): number | null | undefined => {
    const text = group.cells.get(key);
    if (text === undefined) return mayBeBlank(key, group.party) ? null : undefined;
    return key === "amount" ? amountIn(text, unit) : figure(text);
  };
  const values = new Map(columns.map((c) => [c.key, read(c)]));
  if ([...values.values()].some((v) => v === undefined) || !group.party || group.party === "other") return null;
  const of = (key: Measure): number | null => values.get(key) ?? null;
  return {
    party: group.party, side: group.side, criminal: of("criminal"), tax: add(of("tax"), of("indirect")), regulatory: of("regulatory"),
    disciplinary: of("disciplinary"), civil: add(of("civil"), of("other")), amount: of("amount"),
  };
}

/** A heading, joined to the line above when that one left a bracket open: "Directors (other than / Promoters)". */
const headingOn = (above: string, line: string): string => ((above.match(/\(/g) ?? []).length > (above.match(/\)/g) ?? []).length ? `${above} ${line}` : line);

/** One "Not applicable" or "Nil" written across the whole row. */
function acrossRow(row: TableCell[], columns: Column[]): Map<Measure, string> | null {
  if (row.length !== 1 || columns.filter((c) => isUnder(row[0], c)).length < columns.length) return null;
  const text = squash(row[0][2]);
  return figure(text) === null || figure(text) === 0 ? new Map(columns.map((c) => [c.key, text])) : null;
}

/** Rows of the grid put back together: a ruled line can cut "Against our / Company" and its figures in two. */
function groupsIn(rows: TableCell[][], columns: Column[]): Group[] | null {
  const edge = columns[0].left - EDGE;
  const groups: Group[] = [];
  let heading: CaseParty | "other" | null = null;
  let said = "";
  let open: Group | null = null;
  for (const row of rows) {
    const label = squash(row.filter((c) => c[0] < edge).map((c) => c[2]).join(" "));
    const rest = row.filter((c) => c[0] >= edge);
    const says = SAYS.exec(label)?.[1].toLowerCase() as Side | undefined;
    if (!says && open && OPEN_ENDED.test(open.label) && label) open.label = `${open.label} ${label}`;
    else if (!says && rest.length === 0) { said = headingOn(said, label); heading = partyOf(said) ?? heading; open = null; continue; }
    else if (!says && rest.length === 1 && !label && partyOf(rest[0][2]) && figure(squash(rest[0][2])) === undefined) { heading = partyOf(rest[0][2]); open = null; continue; }
    // The headings again, at the top of the next page.
    if (!says && rest.length > 0 && rest.every((c) => figure(squash(c[2])) === undefined)) continue;
    const cells = acrossRow(rest, columns) ?? figuresIn(rest, columns);
    if (says) {
      if (!cells) return null;
      open = { party: heading, side: says, label, cells };
      groups.push(open);
    } else if (open && cells && [...cells.keys()].every((k) => !open?.cells.has(k))) open.cells = new Map([...open.cells, ...cells]);
    else if (label && partyOf(label) !== "other") return groups.length > 2 ? groups : null;
  }
  return groups;
}

function casesAt(tables: PageTable[], at: number): ProspectusCases[] {
  const run = runFrom(tables, at);
  const first = run.findIndex((row) => SAYS.test(squash(row[0][2])));
  if (first < 1 || first > MAX_HEADER_ROWS) return [];
  const above = run.slice(0, first);
  const columns = columnsOf(above.flat());
  if (!columns) return [];
  const edge = columns[0].left - EDGE;
  const opening = [...above].reverse().find((row) => row.length === 1 && row[0][0] < edge);
  const rows = run.slice(first);
  const groups = groupsIn(opening ? [opening, ...rows] : rows, columns);
  if (!groups) return [];
  const unit = unitOf(above.flat().map((c) => squash(c[2])).join(" "));
  const read = groups.map((g) => {
    const named = g.label.replace(/^(?:by|against)\s*(?:our|the)?\s*/i, "");
    return { ...g, party: named ? partyOf(named) ?? "other" : g.party };
  }).filter((g) => g.party !== "other").map((g) => rowFrom(g, columns, unit));
  return read.some((r) => r === null) ? [] : checked(read.flatMap((r) => (r ? [r] : [])));
}

const NAMED_ROWS: Array<["criminal" | "tax" | "regulatory" | "civil", RegExp]> = [
  ["criminal", /Criminal/i], ["tax", /\bTax(?:ation)?\b|\bGST\b/i], ["regulatory", /Statutory|Regulat/i], ["civil", /Civil|Other/i],
];

/** One long list, a kind of case to a row: "Criminal proceedings against our Company", its count and its amount. */
function namedCasesAt(tables: PageTable[], at: number): ProspectusCases[] {
  const rows = runFrom(tables, at).map((row) => row.map((c) => squash(c[2])));
  const first = rows.findIndex((r) => r.length === 3 && /^Criminal\b.*\bagainst\b.*\bCompany\b/i.test(r[0]));
  if (first < 1 || first > 6) return [];
  const unit = unitOf(rows.slice(0, first).flat().join(" "));
  const held = new Map<string, ProspectusCases>();
  let heading: CaseParty | "other" = "company";
  let said = "";
  for (const [label, count, amount] of rows.slice(first)) {
    if (count === undefined) { said = headingOn(said, label); heading = partyOf(said) ?? heading; continue; }
    const key = NAMED_ROWS.find(([, re]) => re.test(label))?.[0];
    const values = [figure(count), figure(amount ?? "")];
    if (!key && values.some((v) => v === undefined)) continue;
    if (!key || values[0] === undefined || values[1] === undefined) return [];
    const says = /\b(against|by)\s+(?:our|the)?\s*(.*)$/i.exec(label);
    const party = partyOf(says?.[2] ?? "") ?? heading;
    if (party === "other") continue;
    const side = says && partyOf(says[2]) ? says[1].toLowerCase() as Side : "against";
    const row = held.get(`${party}|${side}`) ?? { party, side, criminal: null, tax: null, regulatory: null, disciplinary: null, civil: null, amount: null };
    held.set(`${party}|${side}`, { ...row, [key]: add(row[key], values[0]), amount: add(row.amount, rupees(values[1], unit)) });
  }
  return checked([...held.values()]);
}

const firstOf = <T>(tables: PageTable[], read: (at: number) => T[] | null): T[] => {
  for (let i = 0; i < tables.length; i++) { const found = read(i); if (found?.length) return found; }
  return [];
};

export interface TableFacts { directors: ProspectusDirector[]; cases: ProspectusCases[] }
export const parseTables = (found: PageTable[]): TableFacts => {
  const tables = found.filter((t) => !t.kind);
  return {
    directors: firstOf(tables, (i) => boardAt(tables, i)),
    cases: firstOf(tables, (i) => { const grid = casesAt(tables, i); return grid.length ? grid : namedCasesAt(tables, i); }),
  };
};

const COUNTS = ["criminal", "tax", "regulatory", "disciplinary", "civil"] as const;
/** Cases "by" a party with no row for those against it: the table was cut short. */
const isCutShort = (rows: ProspectusCases[]): boolean => rows.some((row) => row.side === "by" && !rows.some((r) => r.party === row.party && r.side === "against"));

/** Words in lower case with one space between them; a comma or a bracket still parts two names. */
const flat = (text: string): string => ` ${text.toLowerCase().replace(/[\s.'\u2019-]+/g, " ").replace(/[^a-z ]+/g, " | ").replace(/ +/g, " ").trim()} `;

/** The board as both readers saw it: the longer one when the other only lost people, nothing when they name different people. */
function joinedBoard(cells: ProspectusDirector[], text: ProspectusDirector[]): ProspectusDirector[] {
  if (!cells.length || !text.length) return cells.length ? cells : text;
  if (cells.length === text.length) return cells;
  const [longer, shorter] = cells.length > text.length ? [cells, text] : [text, cells];
  return shorter.every((p) => longer.some((o) => o.name === p.name)) ? longer : [];
}

/**
 * The board, when every name is sure: found by both readers, or printed whole somewhere in the
 * document. A surname taken for the start of the next person's name is found by one and printed nowhere.
 */
export function agreedBoard(cells: ProspectusDirector[], text: ProspectusDirector[], laidOut: string): ProspectusDirector[] {
  const document = flat(laidOut);
  const has = (people: ProspectusDirector[], name: string) => people.some((p) => p.name === name);
  const board = joinedBoard(cells, text);
  return board.every(({ name }) => (has(cells, name) && has(text, name)) || document.includes(flat(name))) ? board : [];
}

/** The cases as both readers saw them; nothing when they differ on a count, since one of them is wrong. */
export function agreedCases(cells: ProspectusCases[], text: ProspectusCases[]): ProspectusCases[] {
  const rows = cells.length && text.length ? joinedCases(cells, text) : [...cells, ...text];
  return isCutShort(rows) ? [] : rows;
}

function joinedCases(cells: ProspectusCases[], text: ProspectusCases[]): ProspectusCases[] {
  const twin = (row: ProspectusCases, rows: ProspectusCases[]) => rows.find((r) => r.party === row.party && r.side === row.side);
  const differ = cells.some((row) => { const other = twin(row, text); return other && COUNTS.some((k) => (row[k] ?? 0) !== (other[k] ?? 0)); });
  if (differ) return [];
  const [longer, shorter] = cells.length >= text.length ? [cells, text] : [text, cells];
  const missed = shorter.filter((row) => !twin(row, longer));
  return [...longer.map((row) => ({ ...row, amount: row.amount ?? twin(row, shorter)?.amount ?? null })), ...missed];
}
