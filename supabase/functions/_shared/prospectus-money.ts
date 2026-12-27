/**
 * What an IPO's money is for and what the issue itself costs, read from the ruled tables of its
 * prospectus. A table counts only when its rows add up to the total printed under them, so a
 * lost row or a misread figure leaves the whole table out.
 */
import { unitOf } from "./prospectus-cases.ts";
import type { PageTable, TableCell } from "./prospectus-cells.ts";

/** Amount in rupees. */
export interface MoneyLine { label: string; amount: number }
export interface ProspectusMoney { uses: MoneyLine[]; expenses: MoneyLine[] }

interface Column { left: number; right: number }
/** `isPart`: a lettered line, "a." or "(a)", which can be a share of the numbered purpose above it. */
interface Item { label: string; amount: number; isPart: boolean }
interface Kind { total: RegExp; mustName: RegExp; neverNames: RegExp; fewest: number; pick: (columns: Column[], heading: (c: Column) => string, rows: TableCell[][]) => Column | undefined }

const FOOTNOTE = /(?:\s*(?:[*#^@$~\u2020]+|\(\d{1,2}\)))+$/;
const AMOUNT = /^(?:up\s?to\s*)?(?:₹|Rs\.?)?\s*(\d[\d,]*(?:\.\d+)?)$/i;
const NOTHING = /^(?:nil|n\.?\s?a\.?|-|\u2013|\u2014)$/i;
const SUB_TOTAL = /^sub[-\s]?total/i;
/** What a purpose ends with when it was one of a sentence's list. */
const LIST_END = /[\s;,]+(?:and)?$|(?<=[a-z]{4})\.$/i;
const SERIAL = /^\(?(?:\d{1,2}|[ivx]{1,5}|[a-z])[.)]*$/i;
const LEADING_SERIAL = /^(?:\((?:\d{1,2}|[ivx]{1,4}|[a-z])[.)]+\s*|(?:\d{1,2}|[ivx]{1,4}|[a-z])[.)]+\s+|[-\u2013\u2022]\s+)/i;
const UNIT_NOTE = /\([^()]*(?:₹|Rs\.?|INR|rupees)[^()]*\)/gi;
const LETTERED = /^\(?[a-h][.)]+(?:\s|$)/i;
const LONGEST_LABEL = 400;

const squash = (text: string): string => text.replace(/\s+/g, " ").trim();
const bare = (text: string): string => squash(text).replace(FOOTNOTE, "");
/** 0 for "-", undefined for anything that is not an amount, a percentage included. */
function amountIn(text: string): number | undefined {
  const cell = bare(text);
  if (NOTHING.test(cell)) return 0;
  const digits = AMOUNT.exec(cell)?.[1];
  return digits === undefined ? undefined : Number(digits.replace(/,/g, ""));
}
const isUnder = ([left, right]: TableCell, column: Column): boolean => {
  const middle = (left + right) / 2, centre = (column.left + column.right) / 2;
  return (middle > column.left && middle < column.right) || (centre > left && centre < right);
};
const figureUnder = (row: TableCell[], column: Column): number | undefined => {
  const cell = row.find((c) => isUnder(c, column) && amountIn(c[2]) !== undefined && !SERIAL.test(squash(c[2]).replace(/^\d+$/, "0,0")));
  return cell && amountIn(cell[2]);
};
/** Shading can cut the last word of a cell's first line off as a sliver of its own: "availed by / Company" and "our". */
const SLIVER_WIDTH = 30;
const isSliver = (cell: TableCell, before: TableCell | undefined): boolean => before?.[1] === cell[0] && cell[1] - cell[0] < SLIVER_WIDTH && /^[a-z]+$/.test(cell[2]);
const joined = (cells: TableCell[]): string =>
  cells.reduce((text, c, i) => (isSliver(c, cells[i - 1]) ? text.replace(/\n|$/, (end) => ` ${c[2]}${end}`) : `${text} ${c[2]}`), "");
const labelOf = (row: TableCell[], column: Column): string =>
  bare(joined(row.filter((c) => c[0] < column.left && amountIn(c[2]) === undefined && !SERIAL.test(squash(c[2])) && !/^[\d.,]+\s*%$/.test(squash(c[2])))));

const isPercent = (heading: string): boolean => /%|per\s?cent/i.test(heading);
const isYear = (heading: string): boolean => /fiscal|deploy|schedule|\bFY\b|\b20\d\d\b/i.test(heading);

const USES: Kind = {
  total: /^(?:grand )?total\b|^net (?:fresh )?(?:issue |offer )?proceeds\b/i,
  mustName: /general corporate/i, neverNames: /gross proceeds|^less\b/i, fewest: 2,
  pick: (columns, heading, rows) => {
    if (columns.length === 1) return columns[0];
    const paid = columns.filter((c) => /net (?:issue |offer )?proceeds/i.test(heading(c)) && !isYear(heading(c)));
    if (paid.length === 1) return paid[0];
    const [whole, ...others] = columns.filter((c) => !isYear(heading(c))), years = columns.filter((c) => isYear(heading(c)));
    const isSpread = (r: TableCell[]) => Math.abs((figureUnder(r, whole) ?? 0) - years.reduce((sum, c) => sum + (figureUnder(r, c) ?? 0), 0)) < 0.02;
    if (whole && others.length === 0 && years.length > 0 && rows.every(isSpread)) return whole;
    const same = rows.every((r) => new Set(columns.map((c) => figureUnder(r, c)).filter((n) => n !== undefined)).size <= 1);
    return same ? columns[0] : undefined;
  },
};
const EXPENSES: Kind = { total: /^(?:grand )?total\b/i, mustName: /registrar/i, neverNames: /gross proceeds|^less\b/i, fewest: 3, pick: (columns) => columns[0] };

/** A row without a figure is more of the purpose above it when it starts in the middle of a sentence. */
const isMore = (label: string): boolean => /^[a-z]/.test(label) && !LEADING_SERIAL.test(label);

function itemsIn(rows: TableCell[][], column: Column): Item[] {
  return rows.reduce<Item[]>((items, row) => {
    const label = labelOf(row, column), amount = figureUnder(row, column), last = items.at(-1);
    if (amount !== undefined && label) return SUB_TOTAL.test(label) ? items : [...items, { label: label.replace(LEADING_SERIAL, ""), amount, isPart: row.some((c) => c[0] < column.left && LETTERED.test(squash(c[2]))) }];
    return last && amount === undefined && isMore(label) ? [...items.slice(0, -1), { ...last, label: bare(`${last.label} ${label}`) }] : items;
  }, []);
}

/** Printed figures are rounded, each by up to half of its last place. */
function addsUp(items: Item[], total: number): boolean {
  const isWhole = [total, ...items.map((i) => i.amount)].every(Number.isInteger);
  return total > 0 && Math.abs(items.reduce((sum, i) => sum + i.amount, 0) - total) <= (items.length + 1) * (isWhole ? 0.5 : 0.0051);
}

function readAs(kind: Kind, rows: TableCell[][], above: string): MoneyLine[] {
  const end = rows.findIndex((r) => kind.total.test(labelOf(r, { left: Infinity, right: Infinity })) && r.some((c) => amountIn(c[2])));
  if (end < 1) return [];
  const all = rows[end].filter((c) => amountIn(c[2]) !== undefined).map(([left, right]): Column => ({ left, right }));
  const start = rows.findIndex((r) => all.some((c) => figureUnder(r, c) !== undefined) && r.some((c) => /[a-z]{3}/i.test(c[2]) && c[0] < all[0].left));
  const head = rows.slice(0, Math.max(start, 0)), body = rows.slice(Math.max(start, 0), end);
  const heading = (column: Column): string => squash(head.flatMap((r) => r.filter((c) => isUnder(c, column)).map((c) => c[2])).join(" "));
  const column = kind.pick(all.filter((c) => !isPercent(heading(c))), heading, body);
  if (!column) return [];
  const unit = unitOf(heading(column)) ?? unitOf(head.flat().map((c) => c[2]).join(" ")) ?? unitOf(above.match(UNIT_NOTE)?.at(-1) ?? "");
  const total = figureUnder(rows[end], column), listed = itemsIn(body, column);
  const items = total === undefined ? undefined : [listed, listed.filter((i) => !i.isPart)].find((some) => addsUp(some, total));
  const isWhole = unit !== null && items !== undefined && items.filter((i) => i.amount > 0).length >= kind.fewest
    && items.some((i) => kind.mustName.test(i.label)) && items.every((i) => i.label.length <= LONGEST_LABEL && !kind.neverNames.test(i.label));
  return isWhole ? items.filter((i) => i.amount > 0).map((i) => ({ label: i.label.replace(LIST_END, ""), amount: Math.round(i.amount * unit) })) : [];
}

/** The first table that holds together, on its own page or carried on over the next. */
function firstOf(kind: Kind, tables: PageTable[]): MoneyLine[] {
  for (const [at, table] of tables.entries()) {
    const next = tables.slice(at + 1).find((t) => t.page === table.page + 1);
    for (const rows of [table.rows, ...(next ? [[...table.rows, ...next.rows]] : [])]) {
      const lines = readAs(kind, rows, table.above ?? "");
      if (lines.length) return lines;
    }
  }
  return [];
}

export function parseMoney(tables: PageTable[]): ProspectusMoney {
  const found = tables.filter((t) => t.kind === "money");
  return { uses: firstOf(USES, found), expenses: firstOf(EXPENSES, found) };
}
