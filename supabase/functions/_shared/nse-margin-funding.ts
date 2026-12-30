// NSE's daily margin trading facility file: shares bought with money a broker lent,
// published a day behind as a zip holding one CSV. Amounts are in Rs lakh.
// Pure: sync-nse-extras does the I/O.

import { nseDate } from "./nse-disclosures.ts";

export type MarginRow = { symbol: string; as_of: string; shares: number; amount: number };
export type MarginTotals = { as_of: string; opening: number; fresh: number; liquidated: number; closing: number; stocks: number };

export const marginUrl = (day: string) =>
  `https://nsearchives.nseindia.in/content/equities/mrg_trading_${day.slice(8, 10)}${day.slice(5, 7)}${day.slice(2, 4)}.zip`;

const amountOf = (s: string | undefined) => (s && /^\d+(\.\d+)?$/.test(s.trim()) ? Number(s) : null);

/**
 * A file NSE has revised holds the first figures on the left and the revised ones on the right, three commas
 * apart. Only the right half is kept: it includes what brokers sent in late.
 */
function currentLines(csv: string): string[] {
  const lines = csv.split(/\r?\n/);
  return /^,*Data Revised/im.test(csv) ? lines.map((l) => l.slice(l.lastIndexOf(",,,") + 3)) : lines;
}

/** The four numbered market-wide lines, in the file's order. */
function totalsOf(lines: string[]): number[] {
  const out = [1, 2, 3, 4].map((n) => amountOf(lines.find((l) => l.startsWith(`${n},`))?.split(",").filter((c) => c.trim()).at(-1)));
  if (out.some((v) => v === null)) throw new Error("margin funding file has no market totals");
  return out as number[];
}

function rowsOf(lines: string[], as_of: string): MarginRow[] {
  const head = lines.findIndex((l) => l.startsWith("Symbol,Name,"));
  if (head < 0) return [];
  return lines.slice(head + 1).flatMap((line) => {
    // Counted from the end: a company name may hold a comma.
    const cells = line.split(",");
    const symbol = cells[0].trim();
    const shares = amountOf(cells.at(-2)), amount = amountOf(cells.at(-1));
    return symbol && shares !== null && amount !== null ? [{ symbol, as_of, shares, amount }] : [];
  });
}

/** Throws unless the file is for `day` and its stock rows add up to its own market total. */
export function parseMarginFunding(csv: string, day: string): { totals: MarginTotals; rows: MarginRow[] } {
  const lines = currentLines(csv);
  const as_of = nseDate(/Reporting date (\d{1,2}-[A-Za-z]{3}-\d{4})/i.exec(csv)?.[1]);
  if (as_of !== day) throw new Error(`margin funding file for ${day} is dated ${as_of ?? "nothing"}`);
  const [opening, fresh, liquidated, closing] = totalsOf(lines);
  const rows = rowsOf(lines, as_of);
  const sum = rows.reduce((a, r) => a + r.amount, 0);
  // Each row is rounded to 0.01 lakh; a tenth of a percent is far beyond that.
  if (rows.length === 0 || Math.abs(sum - closing) > closing * 0.001) {
    throw new Error(`margin funding rows for ${day} do not add up to the market total (${sum.toFixed(2)} against ${closing})`);
  }
  return { totals: { as_of, opening, fresh, liquidated, closing, stocks: rows.length }, rows };
}
