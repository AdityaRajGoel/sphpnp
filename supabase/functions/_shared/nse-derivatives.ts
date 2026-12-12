/**
 * Two NSE archive files, both plain unquoted CSV:
 *
 *  - Currency derivatives bhavcopy (UDiFF, zipped), the day's close for every currency
 *    future and option:
 *      nsearchives.nseindia.in/archives/cd/bhav/BhavCopy_NSE_CD_0_0_0_<YYYYMMDD>_F_0000.csv.zip
 *    Futures are kept per contract (symbol + expiry); options are summed per pair, because
 *    there are ~1,800 strikes a day and a reader wants the call/put balance, not the strikes.
 *    Turnover is in rupee lakh. Interest-rate rows (IRF/IRO) are ignored.
 *
 *  - F&O daily volatility, one line per underlying (indices and F&O stocks):
 *      nsearchives.nseindia.in/archives/nsccl/volt/FOVOLT_<DDMMYYYY>.csv
 *    NSE's own exponentially weighted estimate: daily volatility E and annualised F = E x sqrt(365).
 */
import { num } from "./market-files.ts";

export type CdFuture = {
  trade_date: string; symbol: string; expiry: string;
  close: number | null; prev_close: number | null; settle: number | null; underlying: number | null;
  oi: number; oi_change: number; volume: number; turnover_lakh: number; trades: number;
};

export type CdOptionSummary = {
  trade_date: string; symbol: string;
  call_oi: number; put_oi: number; call_volume: number; put_volume: number; pcr: number | null;
};

export type FoVolatility = { trade_date: string; symbol: string; close: number | null; daily_vol: number; annual_vol: number };

const header = (line: string) => line.split(",").map((c) => c.trim());
const zero = (v: number | null) => v ?? 0;

/** The currency derivatives bhavcopy: futures per contract, options per pair. */
export function parseCdBhavcopy(csv: string): { futures: CdFuture[]; options: CdOptionSummary[] } {
  const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  const h = header(lines[0] ?? "");
  const col = (name: string) => h.indexOf(name);
  const [iDate, iType, iSym, iExp, iOpt, iClose, iPrev, iUnd, iSettle, iOi, iOiChg, iVol, iVal, iTrades] =
    ["TradDt", "FinInstrmTp", "TckrSymb", "XpryDt", "OptnTp", "ClsPric", "PrvsClsgPric", "UndrlygPric", "SttlmPric", "OpnIntrst", "ChngInOpnIntrst", "TtlTradgVol", "TtlTrfVal", "TtlNbOfTxsExctd"].map(col);
  if ([iDate, iType, iSym, iExp].includes(-1)) return { futures: [], options: [] };

  const futures: CdFuture[] = [];
  const sums = new Map<string, CdOptionSummary>();
  for (const line of lines.slice(1)) {
    const c = line.split(",");
    const type = c[iType]?.trim();
    const trade_date = c[iDate]?.trim();
    const symbol = c[iSym]?.trim();
    if ((type !== "CDF" && type !== "CDO") || !symbol || !/^\d{4}-\d{2}-\d{2}$/.test(trade_date ?? "")) continue;
    const oi = zero(num(c[iOi])), volume = zero(num(c[iVol]));

    if (type === "CDF") {
      // A far-dated contract nobody has opened or traded is a quote, not market activity.
      if (oi === 0 && volume === 0) continue;
      futures.push({
        trade_date, symbol, expiry: c[iExp].trim(),
        close: num(c[iClose]), prev_close: num(c[iPrev]), settle: num(c[iSettle]), underlying: num(c[iUnd]),
        oi, oi_change: zero(num(c[iOiChg])), volume, turnover_lakh: zero(num(c[iVal])), trades: zero(num(c[iTrades])),
      });
      continue;
    }

    const side = c[iOpt]?.trim();
    if (side !== "CE" && side !== "PE") continue;
    const s = sums.get(symbol) ?? { trade_date, symbol, call_oi: 0, put_oi: 0, call_volume: 0, put_volume: 0, pcr: null };
    sums.set(symbol, side === "CE"
      ? { ...s, call_oi: s.call_oi + oi, call_volume: s.call_volume + volume }
      : { ...s, put_oi: s.put_oi + oi, put_volume: s.put_volume + volume });
  }
  const options = [...sums.values()].map((s) => ({ ...s, pcr: s.call_oi > 0 ? Math.round((s.put_oi / s.call_oi) * 1000) / 1000 : null }));
  return { futures, options };
}

const MONTHS: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };

/** "11-Dec-26" (two-digit year, as FOVOLT prints it) -> "2026-12-11". */
export function shortYearDate(s: string): string | null {
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{2}|\d{4})$/.exec(s.trim());
  const mon = m ? MONTHS[m[2].toLowerCase()] : undefined;
  if (!m || !mon) return null;
  return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${mon}-${m[1].padStart(2, "0")}`;
}

/** FOVOLT: columns by position (the header text is long prose): date, symbol, close, ..., daily vol (7th), annualised vol (8th). */
export function parseFoVolatility(csv: string): FoVolatility[] {
  const out: FoVolatility[] = [];
  for (const line of csv.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const c = line.split(",").map((x) => x.trim());
    const trade_date = shortYearDate(c[0] ?? "");
    const daily_vol = num(c[6]), annual_vol = num(c[7]);
    if (!trade_date || !c[1] || daily_vol === null || annual_vol === null) continue;
    out.push({ trade_date, symbol: c[1], close: num(c[2]), daily_vol, annual_vol });
  }
  return out;
}
