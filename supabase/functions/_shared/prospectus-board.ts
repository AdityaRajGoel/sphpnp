/**
 * The board table of an IPO prospectus, read from `pdftotext -layout` output: names and
 * designations only. The same table prints home addresses and director numbers; those are
 * used to find the rows and never returned.
 *
 * Every cell is checked as it is read, and one that does not fit drops the whole table.
 */
export interface ProspectusDirector { name: string; designation: string }

const DIN = /(?<![\d/-])\d{8}(?![\d/-])/;
export const ROLE = /\b(?:Chair(?:man|person|woman)?|Managing|Joint|Whole|Non[\s-]|Executive|Independent|Director|Nominee|Additional|Promoter|Founder|Co-founder|Chief|Vice|Group|Deputy|CEO|CFO|CMD|President)/i;
const ROLE_WORDS = new Set(("chairman chairperson chairwoman chair managing director directors joint whole time full part non executive independent nominee additional promoter founder co " +
  "chief vice group deputy ceo cfo coo cto cmd md president cum and of the our board company officer financial finance operating operations technology technical marketing sales strategy " +
  "commercial business development compliance secretary head human resources legal corporate affairs woman women designate designated category professional rotational retire by rotation hr emeritus strategy manufacturing projects production works accounts administration supply chain").split(" "));
const BOARD_END = /^\s*(?:for (?:further|brief|more|detail|additional|a )|brief (?:profile|bio)|(?:our )?company secretary|chief financial|details of|investor|source\b|note\b|registrar\b|legal\b|[*^#@$])/i;
const HEADING_LINE = /^\s*(?:(?:sr|s|sl|no|name|designation|residential|address|din|director|identification|number|of|the|and)\b[.,&/ ]*)+$/i;
const PAGE_LINE = /^\s*(?:page\s+)?\d{1,3}(?:\s*(?:of|\|)\s*\d{1,4})?\s*$/i;
const BOARD_LINES = 150;
const MIN_BOARD = 3;
const MAX_BOARD = 20;

const squash = (text: string): string => text.replace(/\s+/g, " ").trim();
const words = (text: string): string[] => text.toLowerCase().split(/[^a-z\u2019']+/).filter(Boolean);
export const isRoleText = (text: string): boolean => /[a-z]/i.test(text) && !/\d/.test(text) && words(text).every((w) => ROLE_WORDS.has(w));

const isHeader = (lines: string[], i: number): boolean => {
  if (!/\bDIN\b|Director Identification/.test(lines[i])) return false;
  const near = lines.slice(Math.max(0, i - 2), i + 3).join(" ");
  // Some print the designation under the name and give it no heading of its own.
  return /\bName\b/i.test(near) && /Designation|\bAddress\b/i.test(near) && !/birth|occupation|depository|shareholder|pan\b/i.test(near);
};

/** The table's rows page by page, since column positions change from one page to the next, and the line it ends on. */
function pagesFrom(lines: string[], header: number): { pages: string[][]; end: number } {
  const pages: string[][] = [[]];
  const last = () => pages[pages.length - 1];
  let i = header + 1;
  for (; i < Math.min(lines.length, header + BOARD_LINES); i++) {
    const line = lines[i].replace("\f", "");
    if (lines[i].includes("\f") || isHeader(lines, i)) pages.push([]);
    if (BOARD_END.test(line) && pages.some((p) => p.some((l) => DIN.test(l)))) break;
    last().push(PAGE_LINE.test(line) || HEADING_LINE.test(line) || isHeader(lines, i) ? "" : line);
  }
  return { pages: pages.filter((p) => p.some((l) => l.trim())), end: i };
}

interface Chunk { text: string; at: number }
/** Runs of words separated by two or more spaces: a cell, or part of a justified one. */
const chunksOf = (line: string): Chunk[] => [...line.matchAll(/\S+(?: \S+)*/g)].map((m) => ({ text: m[0], at: m.index }));

interface Span { from: number; to: number }
/** Runs of neighbouring lines that carry part of a name: one run for each person, when they do not touch. */
function nameSpans(cells: Chunk[][], nameEnd: number): Span[] {
  const named = cells.map((line) => line.some((c) => c.at <= nameEnd && !isRoleText(c.text)));
  return named.flatMap((on, i): Span[] => {
    if (!on || named[i - 1]) return [];
    const end = named.findIndex((next, j) => j > i && !next);
    return [{ from: i, to: end < 0 ? named.length - 1 : end - 1 }];
  });
}

/** Which lines belong to which person. Cells hang from the row's top line, or are centred on it. */
function rowsOf(lines: string[], anchors: number[], spans: Span[], oneColumn: boolean): number[][] {
  const centred = lines.slice(0, anchors[0]).some((l) => l.trim());
  const paired = spans.length === anchors.length;
  const starts = anchors.map((anchor, k) => {
    if (k === 0) return 0;
    if (paired && oneColumn) return spans[k].from;
    if (!centred) return anchor;
    const above = paired ? Math.max(anchors[k - 1], spans[k - 1].to) : anchors[k - 1];
    const below = paired ? Math.min(anchor, spans[k].from) : anchor;
    const middle = (above + below) / 2;
    const blank = lines.flatMap((l, i) => (i > above && i < below && !l.trim() ? [i] : []));
    return blank.length ? blank.reduce((x, y) => (Math.abs(y - middle) < Math.abs(x - middle) ? y : x)) : Math.ceil(middle);
  });
  return starts.map((from, k) => Array.from({ length: (starts[k + 1] ?? lines.length) - from }, (_, n) => from + n));
}

/** Where the designation comes after the director number: the names left of it, and only whole titles right of it. */
const aroundNumber = (line: string, numberAt: number): Chunk[] =>
  [...chunksOf(line.slice(0, numberAt)), ...chunksOf(line.replace(DIN, (n) => " ".repeat(n.length))).filter((c) => c.at >= numberAt && isRoleText(c.text))];

/** One page of the table, or null when any cell is not what its column should hold. */
function readPage(raw: string[]): ProspectusDirector[] | null {
  const lines = raw.map((l) => l.replace(/^(\s*)(\d{1,2}[.)]?)(?=\s{2,}|\s[A-Z])/, (_, s: string, n: string) => s + " ".repeat(n.length)));
  const anchors = lines.flatMap((l, i) => (DIN.test(l) ? [i] : []));
  if (anchors.length === 0) return lines.some((l) => isRoleText(l)) ? null : [];
  const numberAt = Math.min(...anchors.map((i) => lines[i].search(DIN)));
  const isRoleLeft = lines.some((l) => chunksOf(l.slice(0, numberAt)).some((c) => c.text.search(ROLE) >= 0 && isRoleText(c.text.slice(c.text.search(ROLE)))));
  const cells = lines.map((l) => (isRoleLeft ? chunksOf(l.slice(0, numberAt)) : aroundNumber(l, numberAt)).flatMap((c): Chunk[] => {
    const role = c.text.search(ROLE);
    // A long name can end one space before the designation starts.
    return role > 0 && isRoleText(c.text.slice(role)) ? [{ text: c.text.slice(0, role).trim(), at: c.at }, { text: c.text.slice(role), at: c.at + role }] : [c];
  }));
  const roles = cells.flat().filter((c) => isRoleText(c.text));
  if (roles.length === 0) return null;
  const roleAt = Math.min(...roles.map((c) => c.at));
  const nameAt = Math.min(...cells.flat().filter((c) => !isRoleText(c.text)).map((c) => c.at));
  // Some tables print the designation under the name, in one column.
  const oneColumn = Math.abs(roleAt - nameAt) <= 3;
  const nameEnd = oneColumn ? roleAt + 3 : Math.min(roleAt, numberAt) - 1;
  const addressAt = Math.min(numberAt, ...cells.flat().filter((c) => c.at > nameEnd && !isRoleText(c.text)).map((c) => c.at));
  if (isRoleLeft && !oneColumn && addressAt <= roleAt + 3) return null;
  return rowsOf(lines, anchors, nameSpans(cells, nameEnd), oneColumn).map((row) => {
    const own = row.flatMap((i) => cells[i]);
    return {
      name: squash(own.filter((c) => !isRoleText(c.text) && c.at <= nameEnd).map((c) => c.text).join(" ")),
      designation: squash(own.filter((c) => isRoleText(c.text)).map((c) => c.text).join(" ")),
    };
  });
}

const cleanName = (name: string): string =>
  squash(name.replace(/[*^#@$&~\u2020()\d]+/g, " ").replace(/^(?:Mr|Mrs|Ms|Shri|Smt)\.?\s+/i, "")).replace(/[,.\s]+$/, "");
const cleanRole = (role: string): string => squash(role.replace(/[*^#@$~\u2020()]+/g, " ").replace(/\s*-\s+/g, "-")).replace(/[,;.\s-]+$/, "");
const isName = (name: string): boolean => /^[A-Z][A-Za-z.'\u2019 -]{2,49}$/.test(name) && /\s/.test(name) && name.split(" ").length <= 6 && !ROLE.test(name);
/** A whole title: it holds a board role, ends on a noun and does not run into the next person's. */
const isDesignation = (role: string): boolean =>
  /Director|Chair|Independent|Executive/i.test(role) && role.length <= 110 && !/^(?:and|&|of|officer)\b/i.test(role) && !/(?:\b(?:and|of|the|non|whole|time|managing|joint|chief)|&)$/i.test(role) &&
  !/\bDirector\s+(?:Non|Whole|Managing|Independent|Executive|Additional|Chair|Joint)/i.test(role);

const SPELLINGS: Array<[RegExp, string]> = [
  // A hyphen left by the end of a line, and two misprints that prospectuses do carry.
  [/\b(Chief|time|Executive)-(?=(?:Executive|Director)\b)/gi, "$1 "], [/\bManging\b/gi, "Managing"], [/\bExecutvie\b/gi, "Executive"],
  [/\s*&\s*|\s*\/\s*|\s+cum\s+/gi, " and "], [/\bnon[\s\u2013-]+(executive|independent)\b/gi, "Non-$1"], [/\bwhole[\s\u2013-]*time\b/gi, "Whole-time"],
  [/\bCEO\b/g, "Chief Executive Officer"], [/\bCFO\b/g, "Chief Financial Officer"], [/\b(?:CMD)\b/g, "Chairman and Managing Director"],
  [/\b(executive|independent|director|directors|nominee|managing|chairman|chairperson|additional|promoter|joint|officer|chief|founder)\b/gi, "\u0000$1"],
  [/(?:\bIndependent )?\bNon-Executive(?: Director)?(?:,| and|-)? ?Independent\b(?: Director)?/g, "Non-Executive Independent Director"],
  [/\b(Chairman|Chairperson|Chairwoman),? (?=(?:Managing|Whole-time|Executive|Non-Executive|Independent)\b)/g, "$1 and "],
  [/\bDirector (?=Chief\b)/g, "Director and "], [/\b(Independent|Executive)$/, "$1 Director"], [/^Directors /, ""],
];
/** One spelling for each title: prospectuses write "Whole Time", "whole-time" and "Whole \u2013 Time" for the same post. */
export const tidyTitle = (role: string): string =>
  squash(SPELLINGS.reduce((text, [from, to]) => (to.startsWith("\u0000") ? text.replace(from, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase()) : text.replace(from, to)), role));

/** A company selling shares must have someone running it and someone independent: a list without both is half a board. */
const NON_EXECUTIVE = /\bnon[\s\u2013-]*executive\b/i;
const isRunBy = (role: string): boolean => /Managing|Whole|Chief|\bCEO\b/i.test(role) || (!NON_EXECUTIVE.test(role) && /Executive|Founder/i.test(role));
const isIndependent = (role: string): boolean => /Independent/i.test(role.replace(/\bnon[\s\u2013-]*independent\b/gi, ""));

/** The people read, tidied; null unless every one has a full name and a whole title. */
export function wholeBoard(read: ProspectusDirector[]): ProspectusDirector[] | null {
  const people = read.map((d) => ({ name: cleanName(d.name), designation: cleanRole(d.designation) }));
  const fits = people.length >= MIN_BOARD && people.length <= MAX_BOARD && people.every((d) => isName(d.name) && isDesignation(d.designation));
  const isWhole = people.some((d) => isRunBy(d.designation)) && people.some((d) => isIndependent(d.designation));
  return fits && isWhole && new Set(people.map((d) => d.name)).size === people.length ? people.map((d) => ({ ...d, designation: tidyTitle(d.designation) })) : null;
}

/** The directors on the prospectus date; empty when no table reads cleanly from end to end. */
export function parseBoard(lines: string[], from: number): ProspectusDirector[] {
  for (let i = from; i < lines.length; i++) {
    if (!isHeader(lines, i)) continue;
    const { pages, end } = pagesFrom(lines, i);
    const read = pages.map(readPage);
    const people = read.some((p) => p === null) ? null : wholeBoard(read.flatMap((p) => p ?? []));
    if (people) return people;
    // Its later pages repeat the heading, and must not be taken for a board of their own.
    if (pages.some((p) => p.some((l) => DIN.test(l)))) i = end - 1;
  }
  return [];
}
