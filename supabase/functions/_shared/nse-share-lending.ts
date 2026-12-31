// Shares lent and borrowed through the exchange's lending segment (SLBM), one file a day.
// No heading line; the cells, in order: company, symbol, series, day the shares go back, market,
// previous close, open, high, low, close, (blank), shares, value in rupees, 52-week high and low, day, deals.
// Prices are the fee in rupees for one share until the day it goes back, not the price of the share.
// Pure: sync-nse-extras does the I/O.

import { nseDate } from "./nse-disclosures.ts";

export type LendingRow = { symbol: string; as_of: string; returns_on: string; shares: number; value: number; high: number; low: number; deals: number };

export const lendingUrl = (day: string) =>
  `https://nsearchives.nseindia.in/archives/slbs/bhavcopy/SLBM_BC_${day.slice(8, 10)}${day.slice(5, 7)}${day.slice(0, 4)}.DAT`;

const CELLS = 17;
/** The value is rounded to a paisa a deal, so an average fee may miss the day's range by a hair. */
const SLACK = 0.02;
const figure = (s: string) => (/^\d+(\.\d+)?$/.test(s) ? Number(s) : null);

function rowOf(line: string): LendingRow | null {
  const cells = line.split(",").map((c) => c.trim());
  if (cells.length !== CELLS) return null;
  const [as_of, returns_on] = [nseDate(cells[15]), nseDate(cells[3])];
  const [high, low, shares, value, deals] = [7, 8, 11, 12, 16].map((i) => figure(cells[i]));
  if (!cells[1] || !as_of || !returns_on || high === null || low === null || !shares || value === null || deals === null) return null;
  const fee = value / shares;
  return fee >= low * (1 - SLACK) - 0.01 && fee <= high * (1 + SLACK) + 0.01 ? { symbol: cells[1], as_of, returns_on, shares, value, high, low, deals } : null;
}

/** The same stock and return day can trade in two or three series; a reader sees them as one. */
const together = (a: LendingRow, b: LendingRow): LendingRow =>
  ({ ...a, shares: a.shares + b.shares, value: Math.round((a.value + b.value) * 100) / 100, high: Math.max(a.high, b.high), low: Math.min(a.low, b.low), deals: a.deals + b.deals });

/** Throws when the file is another day's, or when more than one line in twenty cannot be read. */
export function parseShareLending(text: string, day: string): LendingRow[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const rows = lines.flatMap((line) => rowOf(line) ?? []);
  const other = rows.find((r) => r.as_of !== day);
  if (other) throw new Error(`share lending file for ${day} is dated ${other.as_of}`);
  if (rows.length === 0 || rows.length < lines.length * 0.95) throw new Error(`share lending file for ${day}: ${rows.length} of ${lines.length} lines read`);
  const held = new Map<string, LendingRow>();
  for (const row of rows) {
    const key = `${row.symbol}|${row.returns_on}`, before = held.get(key);
    held.set(key, before ? together(before, row) : row);
  }
  return [...held.values()];
}
