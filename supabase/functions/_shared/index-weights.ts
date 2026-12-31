// Each stock's weight in the Nifty 50 and Nifty Next 50, from the monthly spreadsheets of NSE Indices.
// The weights of its other indices come only as PDFs locked against copying, so they are not read.
// Pure: sync-market-data (dataset "index_weights") does the I/O.
import { csvRows, num } from "./market-files.ts";

export type IndexWeight = { index_name: string; symbol: string; as_of: string; weight: number; beta: number | null; volatility: number | null };

/** The two files in the month's archive. */
export const WEIGHT_FILES: Readonly<Record<string, string>> = { "NIFTY 50": "nifty50_mcwb.csv", "NIFTY NEXT 50": "niftynext50_mcwb.csv" };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const FOLDER = "https://www.niftyindices.com/Market_Capitalisation_Weightage_Beta_for_NIFTY_50_And_NIFTY_Next_50";

/** The archives of the months before `today`, newest first: a month's file comes out a few days into the next. */
export function weightUrls(today: string, count = 3): string[] {
  const [year, month] = today.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 2 - i, 1));
    return `${FOLDER}/mcwb_${MONTHS[d.getUTCMonth()]}${String(d.getUTCFullYear()).slice(2)}.zip`;
  });
}

/** A month that is not out yet answers 200 with a web page. */
export const isZip = (bytes: Uint8Array): boolean => bytes[0] === 0x50 && bytes[1] === 0x4b;

const LAST_DAY = /Last day of trading was (\d{2})-([A-Za-z]{3})-(\d{4})/;
/** The weights are rounded to two places, so fifty of them come to 100 give or take this. */
const SLACK = 0.25;

export function parseIndexWeights(csv: string, index_name: string): IndexWeight[] {
  const day = LAST_DAY.exec(csv);
  const month = day ? MONTHS.indexOf(day[2].toLowerCase()) + 1 : 0;
  if (!day || month === 0) throw new Error(`${index_name}: the file does not give its date`);
  const as_of = `${day[3]}-${String(month).padStart(2, "0")}-${day[1]}`;
  const lines = csvRows(csv);
  const header = lines.find((cells) => cells.some((c) => c.trim() === "Security Symbol"))?.map((c) => c.trim()) ?? [];
  const at = (name: string) => header.indexOf(name);
  const [symbolAt, weightAt, betaAt, volatilityAt] = ["Security Symbol", "Weightage (%)", "Beta", "Volatility (%)"].map(at);
  if (symbolAt < 0 || weightAt < 0) throw new Error(`${index_name}: the file's columns have changed`);
  const rows = lines.flatMap((cells): IndexWeight[] => {
    const symbol = cells[symbolAt]?.trim(), weight = num(cells[weightAt]);
    if (!/^\d+$/.test(cells[0]?.trim() ?? "") || !symbol || weight === null) return [];
    return [{ index_name, symbol, as_of, weight, beta: num(cells[betaAt]), volatility: num(cells[volatilityAt]) }];
  });
  const total = rows.reduce((sum, r) => sum + r.weight, 0);
  if (Math.abs(total - 100) > SLACK) throw new Error(`${index_name}: the weights of ${rows.length} stocks come to ${total.toFixed(2)}, not 100`);
  return rows;
}
