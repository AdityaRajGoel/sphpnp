/**
 * How many people work for a company and in which departments, from the ruled tables of its
 * prospectus. A table counts only when its rows add up to the total printed under them, and
 * that total is the whole company's: "Total (Administration)" and "Total (A)" are of one part.
 */
import type { PageTable, TableCell } from "./prospectus-cells.ts";
import { isUnder } from "./prospectus-peers.ts";
import { datesIn } from "./prospectus-periods.ts";

export interface ProspectusStaff { total: number; /** The day the count was made, when the document gives it. */ on: string | null; departments: { name: string; count: number }[] }

const COUNT = /^(\d{1,3}(?:,\d{2,3})+|\d{1,6})\s*(?:[*#^@$]|\(\d\))*$/;
const NONE = /^(?:[-\u2013\u2014]+|nil)$/i;
const TOTAL = /^(?:grand\s+)?total\b/i;
const WORKFORCE = String.raw`employees?|manpower|personnel|people|persons|staff|workers|workforce|head\s?count|strength`;
/** A total of everybody. What is left after these words names a part, or something other than people. */
const WHOLE = new RegExp(String.raw`^(?:grand\s+)?total(?:\s*(?:nos?\.?|number|count|of|our|the|permanent|full[-\s]time|(?:on|pay)[-\s]?roll|${WORKFORCE}|(?:as\s+(?:at|on|of)|in\s+the\s+company|at\s+the\s+end)\b.*|\(\d\)|[([]\s*\w+(?:\s*\+\s*\w+)+\s*[)\]]|[\d,]+|[*#^:=–-]))*$`, "i");
const GRAND = /^grand\s+total\b|^total\b.*[([]\s*\w+\s*\+\s*\w+/i;
const PEOPLE = /employee|manpower|personnel|staff|head\s?count|workforce|work force|workers/i;
/** Words a department goes by. A list of people, machines or plants has none of them. */
const DEPARTMENT = /\b(?:accounts?|accounting|finance|sales|production|manufacturing|marketing|admin\w*|human resources?|hr|operations?|management|purchase|procurement|quality|stores?|engineering|engineers?|design|legal|compliance|secretarial|maintenance|logistics|dispatch|technical|technology|it|research|r&d|security|housekeeping|projects?|service|skilled|unskilled|workers?|labou?r|directors?|executives?|managers?|supervisors?)\b/i;
const NOT_PEOPLE = /₹|\bRs\b|lakh|million|crore|amount|salary|remuneration|years?\s+of|age\b|quantity|%/i;
const SERIAL = /^\(?(?:\d{1,2}|[ivx]{1,5}|[a-z])[.)]*$/i;
const FEWEST = 3, MOST = 30, LONGEST_NAME = 80, LARGEST = 1_000_000;

const squash = (text: string): string => text.replace(/\s+/g, " ").trim();
function countIn(text: string): number | undefined {
  const cell = squash(text);
  if (NONE.test(cell)) return 0;
  const digits = COUNT.exec(cell)?.[1];
  return digits === undefined ? undefined : Number(digits.replace(/,/g, ""));
}
const labelOf = (row: TableCell[], left: number): string => squash(row.filter((c) => c[0] < left && !SERIAL.test(squash(c[2])) && countIn(c[2]) === undefined).map((c) => c[2]).join(" "));
const cleanName = (label: string): string => label.replace(/^\(?\d{1,2}[.)]\s*/, "").replace(/(?:\s*(?:[*#^@$]|\(\d\)))+$/, "").replace(/\s+(?:department|dept\.?|team)$/i, "").trim();

const firstWords = (row: TableCell[]): string => squash(row.find((c) => /[a-z]/i.test(c[2]))?.[2] ?? "");

/** The table read down to its last total; to an earlier one only where no other grand total follows. */
function readTable(rows: TableCell[][], after: TableCell[][], above: string): ProspectusStaff | null {
  const ends = rows.flatMap((r, at) => (at >= FEWEST && WHOLE.test(firstWords(r)) && r.some((c) => countIn(c[2])) ? [at] : [])).reverse();
  for (const end of ends) {
    const staff = readTo(rows, end, above);
    if (staff) return [...rows.slice(end + 1), ...after].some((r) => GRAND.test(firstWords(r)) && !r.some((c) => countIn(c[2]) === staff.total)) ? null : staff;
  }
  return null;
}

function readTo(rows: TableCell[][], end: number, above: string): ProspectusStaff | null {
  const columns = rows[end].filter((c) => countIn(c[2])).map(([left, right]) => ({ left, right })), first = columns[0].left;
  const start = rows.findIndex((r) => labelOf(r, first) !== "" && columns.some((column) => r.some((c) => isUnder(c, column) && countIn(c[2]) !== undefined)));
  const head = rows.slice(0, Math.max(start, 0)).flat(), body = rows.slice(Math.max(start, 0), end);
  const headingOf = (column: { left: number; right: number }): string => squash(head.filter((c) => isUnder(c, column)).map((c) => c[2]).join(" "));
  const title = squash(head.map((c) => c[2]).join(" "));
  if (!PEOPLE.test(`${title} ${above}`) || /name of (?:the )?(?:employee|person|personnel)/i.test(title)) return null;
  const readings = columns.filter((column) => !NOT_PEOPLE.test(headingOf(column))).flatMap((column) => {
    const at = (r: TableCell[]) => { const cell = r.find((c) => isUnder(c, column) && countIn(c[2]) !== undefined); return cell && countIn(cell[2]); };
    const total = at(rows[end])!, departments = body.flatMap((r) => { const count = at(r), name = cleanName(labelOf(r, first)); return count && name && !/^sub[-\s]?total/i.test(name) && !TOTAL.test(name) ? [{ name, count }] : []; });
    const holds = departments.length >= FEWEST && departments.length <= MOST && total <= LARGEST && departments.reduce((sum, d) => sum + d.count, 0) === total
      && departments.every((d) => d.name.length <= LONGEST_NAME) && departments.filter((d) => DEPARTMENT.test(d.name)).length * 2 >= departments.length;
    return holds ? [{ heading: headingOf(column), staff: { total, on: datesIn(headingOf(column)).at(-1) ?? datesIn(above).at(-1) ?? null, departments: departments.sort((a, b) => b.count - a.count) } }] : [];
  });
  return (readings.find((r) => /total/i.test(r.heading)) ?? readings[0])?.staff ?? null;
}

/** The first table that holds together, on its own page or carried on over the next. */
export function parseStaff(tables: PageTable[]): ProspectusStaff | null {
  const found = tables.filter((t) => t.kind === "staff");
  for (const [at, table] of found.entries()) {
    const next = found.slice(at + 1).find((t) => t.page === table.page + 1);
    const staff = readTable(table.rows, next?.rows ?? [], table.above ?? "") ?? (next ? readTable([...table.rows, ...next.rows], [], table.above ?? "") : null);
    if (staff) return staff;
  }
  return null;
}
