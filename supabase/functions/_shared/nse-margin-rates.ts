// The least a buyer of each share must put up, as a percentage of its price, from the clearing
// house's last file of the day (C_VAR1). Line 10 holds the day and the number of lines; each line 20:
// symbol, series, ISIN, the share's own value at risk, the index's, the one used, extreme loss, extra margin, total.
// Pure: sync-nse-extras does the I/O.

export type MarginRate = { symbol: string; as_of: string; series: string; var_pct: number; extreme_pct: number; extra_pct: number; total_pct: number };

export const marginRatesUrl = (day: string) =>
  `https://nsearchives.nseindia.in/archives/nsccl/var/C_VAR1_${day.slice(8, 10)}${day.slice(5, 7)}${day.slice(0, 4)}_6.DAT`;

/** Shares and funds, the main series first: a stock is listed under several, and one row is kept. */
const SERIES = ["EQ", "BE", "BZ", "SM", "ST", "SZ"];
const CELLS = 10;

/** Throws when the file is another day's or is short of the lines it says it has. */
export function parseMarginRates(text: string, day: string): MarginRate[] {
  const lines = text.split(/\r?\n/).filter(Boolean).map((l) => l.split(","));
  const [head] = lines;
  const dated = `${head?.[1]?.slice(4, 8)}-${head?.[1]?.slice(2, 4)}-${head?.[1]?.slice(0, 2)}`;
  if (head?.[0] !== "10" || dated !== day) throw new Error(`margin rate file for ${day} is dated ${dated}`);
  if (lines.length - 1 !== Number(head[4])) throw new Error(`margin rate file for ${day} has ${lines.length - 1} lines of ${Number(head[4])}`);
  const held = new Map<string, MarginRate>();
  for (const cells of lines) {
    const rank = SERIES.indexOf(cells[2]);
    if (cells[0] !== "20" || cells.length !== CELLS || rank < 0) continue;
    const [var_pct, extreme_pct, extra_pct, total_pct] = [6, 7, 8, 9].map((i) => Number(cells[i]));
    if (![var_pct, extreme_pct, extra_pct, total_pct].every(Number.isFinite) || total_pct <= 0) continue;
    const before = held.get(cells[1]);
    if (!before || rank < SERIES.indexOf(before.series)) held.set(cells[1], { symbol: cells[1], as_of: day, series: cells[2], var_pct, extreme_pct, extra_pct, total_pct });
  }
  return [...held.values()];
}
