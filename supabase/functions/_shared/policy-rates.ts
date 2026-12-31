/**
 * Central bank policy rates from the Bank for International Settlements' one-file download
 * (https://data.bis.org/topics/CBPOL): a row per country and frequency, a column per month or day.
 * Use is free if the BIS is named as the source. Pure parsing; sync-world does the network.
 *
 * Stored in our monthly table under source "bis":
 *   BISPOL:<World Bank code>   the rate at the end of each month from 2010
 *   BISPOLD:<World Bank code>  single days: the newest, the day of the last change and the day
 *                              before it, and the day of the highest rate
 */
import { unzipFirstFile } from "./fo-bhavcopy.ts";

export const POLICY_RATES_URL = "https://data.bis.org/static/bulk/WS_CBPOL_csv_col.zip";
export const POLICY_SOURCE = "bis";
const SINCE = "2010-01";
/** A series whose newest figure is this much older than the file's newest has stopped. */
const STALE_DAYS = 183;
/** Fewer current countries than this means the file was not read properly. */
const MIN_CURRENT = 25;
const MAX_ZIP_BYTES = 3_000_000;
const MAX_CSV_BYTES = 40_000_000;

/** The BIS's two-letter areas to World Bank codes; XM is the euro area. Members that joined the euro are not here. */
export const POLICY_AREAS: Record<string, string> = {
  AR: "ARG", AU: "AUS", BR: "BRA", CA: "CAN", CH: "CHE", CL: "CHL", CN: "CHN", CO: "COL", CZ: "CZE", DK: "DNK",
  GB: "GBR", HK: "HKG", HU: "HUN", ID: "IDN", IL: "ISR", IN: "IND", IS: "ISL", JP: "JPN", KR: "KOR", KW: "KWT",
  MA: "MAR", MK: "MKD", MX: "MEX", MY: "MYS", NO: "NOR", NZ: "NZL", PE: "PER", PH: "PHL", PL: "POL", RO: "ROU",
  RS: "SRB", RU: "RUS", SA: "SAU", SE: "SWE", TH: "THA", TR: "TUR", US: "USA", XM: "EMU", ZA: "ZAF",
};

export type PolicyRow = { series: string; period: string; value: number };
type Point = [period: string, value: number];

/** The zip's one file as text, refused when either size is past what this download has ever been. */
export async function unzipPolicyRates(bytes: Uint8Array): Promise<string> {
  if (bytes.length > MAX_ZIP_BYTES) throw new Error("policy rate zip is too large");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = bytes.length - 22; i >= 0; i--) {
    if (view.getUint32(i, true) !== 0x06054b50) continue;
    if (view.getUint32(view.getUint32(i + 16, true) + 24, true) > MAX_CSV_BYTES) throw new Error("policy rate file is too large");
    break;
  }
  return await unzipFirstFile(bytes);
}

/**
 * Walks the CSV one cell at a time and copies out only the wanted columns, so 30,000 columns are
 * never held. Quoted cells may hold commas, quotes and line breaks.
 */
function eachRecord(text: string, wanted: (column: number) => boolean, record: (cells: [number, string][]) => void): void {
  let cells: [number, string][] = [];
  let column = 0;
  for (let at = 0; at < text.length;) {
    let end = at;
    const quoted = text[at] === '"';
    if (quoted) {
      for (end = at + 1; end < text.length; end++) {
        if (text[end] !== '"') continue;
        if (text[end + 1] !== '"') break;
        end++;
      }
      end++;
    }
    while (end < text.length && text[end] !== "," && text[end] !== "\n") end++;
    if (wanted(column)) {
      const raw = text.slice(at, end).replace(/\r$/, "");
      if (raw) cells.push([column, quoted ? raw.slice(1, -1) : raw]);
    }
    if (text[end] === ",") column++;
    else {
      record(cells);
      cells = [];
      column = 0;
    }
    at = end + 1;
  }
}

/** The newest day, the last change with the day before it, and the first day of the highest rate. */
function markedDays(days: Point[]): Point[] {
  let change = 0;
  let peak = 0;
  for (let i = 1; i < days.length; i++) {
    if (days[i][1] !== days[i - 1][1]) change = i;
    if (days[i][1] > days[peak][1]) peak = i;
  }
  const picked = [peak, ...(change > 0 ? [change - 1, change] : []), days.length - 1];
  return [...new Set(picked)].sort((a, b) => a - b).map((i) => days[i]);
}

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/** Rows of our monthly table for every country still reporting. Throws rather than write part of a file. */
export function parsePolicyRates(csv: string): PolicyRow[] {
  const text = csv.replace(/^\uFEFF/, "");
  const headEnd = text.indexOf("\n");
  const head = text.slice(0, headEnd).replace(/\r$/, "").split(",");
  const freqAt = head.indexOf("FREQ");
  const areaAt = head.indexOf("REF_AREA");
  if (headEnd < 0 || freqAt < 0 || areaAt < 0) throw new Error("policy rate file has other columns");
  const length = head.map((h) => (/^\d{4}-\d{2}(-\d{2})?$/.test(h) && h >= SINCE ? h.length : 0));
  const months = new Map<string, Point[]>();
  const days = new Map<string, Point[]>();
  eachRecord(text.slice(headEnd + 1), (c) => c === freqAt || c === areaAt || length[c] > 0, (cells) => {
    const at = new Map(cells);
    const frequency = at.get(freqAt);
    const code = POLICY_AREAS[at.get(areaAt) ?? ""];
    const size = frequency === "M" ? 7 : frequency === "D" ? 10 : 0;
    if (!code || !size) return;
    const points = cells.flatMap(([c, cell]): Point[] => (length[c] === size && Number.isFinite(Number(cell)) && cell.trim() ? [[head[c], Number(Number(cell).toFixed(4))]] : []));
    if (points.length > 0) (frequency === "M" ? months : days).set(code, points.sort((a, b) => a[0].localeCompare(b[0])));
  });
  const newest = [...days.values()].reduce((last, p) => (p[p.length - 1][0] > last ? p[p.length - 1][0] : last), "");
  const current = [...days].filter(([, p]) => daysBetween(p[p.length - 1][0], newest) <= STALE_DAYS);
  if (current.length < MIN_CURRENT) throw new Error(`only ${current.length} current policy rates`);
  return current.flatMap(([code, daily]) => [
    ...(months.get(code) ?? []).map(([month, value]) => ({ series: `BISPOL:${code}`, period: `${month}-01`, value })),
    ...markedDays(daily).map(([period, value]) => ({ series: `BISPOLD:${code}`, period, value })),
  ]);
}
