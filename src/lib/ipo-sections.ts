import type { Ipo } from "@/lib/ipo";

/** Link captions and widget leftovers the source page printed around a section's facts. */
const JUNK_LINE = /^(reload(?: subscription)?|.{0,120}\bfull data available on \S+|total applications:.*|\*\s*market maker portion.*|check ipo [^.…]{3,60}(?:here)?\W*|view more\W*|ipo .{3,40} (?:details|list)\W*|addendum to d?rhp|\.[\w-]+[^{}]*\{[^{}]*\})$/i;
/** The heading the source puts above its own news feed; nothing from there on is about the issue. */
const NEWS_HEADING = /^\W*(?:[^\w\s]\s*)?.*\bnews updates$/i;

/** A section's text lines without the scraped widget leftovers and the trailing news feed. */
export function cleanSectionLines(lines: string[]): string[] {
  const decoded = lines.map((line) => line.replace(/&raquo;/g, "»").trim());
  const news = decoded.findIndex((line) => NEWS_HEADING.test(line));
  const kept = (news === -1 ? decoded : decoded.slice(0, news)).filter((line) => line !== "" && !JUNK_LINE.test(line));
  return joinBrokenLines(kept);
}

/** A scraped list item the source wrapped mid-sentence: no closing punctuation, and the next line starts lowercase. */
function joinBrokenLines(lines: string[]): string[] {
  return lines.reduce<string[]>((out, line) => {
    const prev = out[out.length - 1];
    if (prev !== undefined && !/[.!?:;,)\]”"']$/.test(prev) && /^[a-z]/.test(line)) return [...out.slice(0, -1), `${prev} ${line}`];
    return [...out, line];
  }, []);
}

const RUPEE = /^₹\s?([\d,]+)(\.\d+)?(\s*Cr\.?)?$/;

/** A column of rupee prices where some have paise is shown to two decimals throughout. */
export function unifyRupeeColumns(rows: string[][]): string[][] {
  const width = Math.max(0, ...rows.map((row) => row.length));
  const padded = new Set<number>();
  for (let col = 1; col < width; col++) {
    // The first row may be the header ("Listing Day Close"): it is not a price and is left as it is.
    const cells = rows.filter((_, i) => i > 0 || RUPEE.test(rows[0][col] ?? "")).map((row) => row[col] ?? "").filter((cell) => cell !== "" && cell !== "—" && cell !== "-");
    const parsed = cells.map((cell) => RUPEE.exec(cell));
    if (cells.length > 1 && parsed.every(Boolean) && parsed.some((m) => m![2] !== undefined)) padded.add(col);
  }
  const plainPad = plainDecimalColumns(rows, width, padded);
  if (padded.size === 0 && plainPad.size === 0) return rows;
  return rows.map((row) => row.map((cell, col) => {
    const places = plainPad.get(col);
    if (places !== undefined) {
      const n = PLAIN.exec(cell);
      return n ? `${n[1]}${(n[2] ?? ".").padEnd(places + 1, "0")}` : cell;
    }
    const m = padded.has(col) ? RUPEE.exec(cell) : null;
    if (!m) return cell;
    const fraction = (m[2] ?? ".").padEnd(3, "0");
    return `₹${m[1]}${fraction}${m[3] ?? ""}`;
  }));
}

const PLAIN = /^(-?[\d,]*\d)(\.\d+)?$/;
const BLANK_CELL = new Set(["", "—", "-", "–"]);

/** Columns of bare numbers where some have decimals (a P/E of 35.4 above 46.32): column index -> places to show (at most 2). */
function plainDecimalColumns(rows: string[][], width: number, skip: Set<number>): Map<number, number> {
  const out = new Map<number, number>();
  for (let col = 1; col < width; col++) {
    if (skip.has(col)) continue;
    const cells = rows.filter((_, i) => i > 0 || PLAIN.test(rows[0][col] ?? "")).map((row) => row[col] ?? "").filter((cell) => !BLANK_CELL.has(cell));
    const parsed = cells.map((cell) => PLAIN.exec(cell));
    if (cells.length < 2 || !parsed.every(Boolean)) continue;
    const places = Math.max(...parsed.map((m) => (m![2] ?? ".").length - 1));
    if (places >= 1 && places <= 2) out.set(col, places);
  }
  return out;
}

/** The "price journey" cards the peer widget drew: Issue / Listing day / Today for one unnamed company. */
export const isPriceJourneyTable = (rows: string[][]): boolean =>
  rows.length === 3 && rows.every((row) => row.length === 2)
  && /^issue$/i.test(rows[0][0]) && /^listing day$/i.test(rows[1][0]) && /^today$/i.test(rows[2][0]);

/** Two columns, no header: a label and its value. */
export const isKeyValueTable = (rows: string[][]): boolean => rows.length > 0 && rows.every((row) => row.length === 2);

/** Consecutive label/value tables read as one list; every other table stays as it is. */
export function joinKeyValueTables(tables: string[][][]): string[][][] {
  return tables.reduce<string[][][]>((out, table) => {
    const prev = out[out.length - 1];
    const joins = prev !== undefined && isKeyValueTable(prev) && isKeyValueTable(table);
    return joins ? [...out.slice(0, -1), [...prev, ...table]] : [...out, table];
  }, []);
}

/**
 * Rows with nothing to show: a lone group heading inside a wider table ("Firm Reservations"),
 * or a label whose value is blank in a label/value table. The first row of a wide table is its header.
 */
export function dropEmptyRows(rows: string[][]): string[][] {
  const kv = isKeyValueTable(rows);
  const wide = rows.some((row) => row.length >= 3);
  return rows.filter((row, i) => {
    const filled = row.filter((cell) => cell.trim() !== "").length;
    if (filled === 0) return false;
    if (kv) return row[1].trim() !== "";
    // A lone first cell is a group heading with no figures of its own.
    if (wide && i > 0 && filled === 1 && row[0].trim() !== "") return false;
    return true;
  });
}

/** Category rows that all read 0 under "Total Applications" while the total row has a count: not published per category. */
export function hideEmptyCategoryApplications(rows: string[][]): string[][] {
  const col = rows[0]?.findIndex((cell) => /total applications/i.test(cell)) ?? -1;
  if (col === -1) return rows;
  const body = rows.slice(1);
  const total = body.find((row) => /^total\b/i.test(row[0]));
  const categories = body.filter((row) => row !== total);
  const isZero = (cell: string | undefined) => /^0+$/.test((cell ?? "").trim());
  if (!total || isZero(total[col]) || categories.length === 0 || !categories.every((row) => isZero(row[col]))) return rows;
  return rows.map((row, i) => (i === 0 || row === total ? row : row.map((cell, c) => (c === col ? "—" : cell))));
}
