/**
 * The rest of what MCX publishes, fetched from inside a browser page by
 * scripts/host-mcx.mts (see _shared/mcx.ts for why) and re-validated here, because
 * sync-mcx treats every post as untrusted input:
 *   options   OPTFUT rows of the date-wise bhavcopy (end-of-day, with open interest)
 *   spot      /GetSpotMarketPrice, the exchange's polled spot per commodity
 *   indices   MCX iCOMDEX family, /market-data/mcx-icomdex-indices
 *   calendar  /market-data/contractavailablefortrading, FUTCOM expiry and tender dates
 *   traders   /market-data/pro-cli-details, who the day's trading came from per commodity
 */
import { mcxExpiry } from "./mcx.ts";

const SYMBOL = /^[A-Z0-9]{2,20}$/;
const MS_PER_HOUR = 3_600_000;
const IST_OFFSET_MS = 5.5 * MS_PER_HOUR;
const MONTHS: Record<string, string> = { Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06", Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12" };

const finite = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const nonNeg = (v: unknown): number | null => { const n = finite(v); return n !== null && n >= 0 ? n : null; };
const rows = (v: unknown, cap: number): Record<string, unknown>[] =>
  (Array.isArray(v) ? v : []).slice(0, cap).filter((r): r is Record<string, unknown> => !!r && typeof r === "object");

/** MCX's ASP.NET "/Date(1796996518000)/" -> the IST calendar date; null for anything else. */
export function mcxMsDate(value: unknown): string | null {
  const m = /^\/Date\((-?\d+)\)\/$/.exec(String(value ?? ""));
  if (!m) return null;
  const ms = Number(m[1]);
  return ms > 0 ? new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10) : null;
}

export type McxOption = {
  trade_date: string; symbol: string; expiry: string; option_type: "CE" | "PE"; strike: number;
  open: number | null; high: number | null; low: number | null; close: number; prev_close: number | null;
  volume: number; oi: number; value_lacs: number | null;
};

/**
 * OPTFUT rows of GetDateWiseBhavCopy ("Date" is MM/DD/YYYY, symbols space-padded, volume
 * and open interest in lots, value in lakhs). Strikes with no open interest and no trades
 * carry nothing and are dropped.
 */
export function parseMcxOptions(input: unknown): McxOption[] {
  const out: McxOption[] = [];
  for (const r of rows(input, 6_000)) {
    if (r.InstrumentName !== "OPTFUT") continue;
    const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(r.Date ?? "").trim());
    const symbol = String(r.Symbol ?? "").trim().toUpperCase();
    const expiry = mcxExpiry(r.ExpiryDate);
    const type = r.OptionType;
    const strike = finite(r.StrikePrice);
    const close = nonNeg(r.Close);
    const volume = Math.round(nonNeg(r.Volume) ?? 0);
    const oi = Math.round(nonNeg(r.OpenInterest) ?? 0);
    if (!d || !SYMBOL.test(symbol) || !expiry || (type !== "CE" && type !== "PE") || strike === null || strike <= 0 || close === null) continue;
    if (oi === 0 && volume === 0) continue;
    const prev = nonNeg(r.PreviousClose);
    out.push({
      trade_date: `${d[3]}-${d[1]}-${d[2]}`, symbol, expiry, option_type: type, strike,
      open: nonNeg(r.Open), high: nonNeg(r.High), low: nonNeg(r.Low), close, prev_close: prev,
      volume, oi, value_lacs: finite(r.Value),
    });
  }
  return out;
}

export type McxSpot = {
  trade_date: string; symbol: string; location: string; unit: string;
  price: number; change_pct: number | null; quoted_at: string;
};

/** "11 Dec 2026" + "17:24" (IST) -> ["2026-12-11", "2026-12-11T17:24:00+05:30"]. */
function spotTime(date: unknown, time: unknown): [string, string] | null {
  const d = /^(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})$/.exec(String(date ?? "").trim());
  const t = /^(\d{2}):(\d{2})$/.exec(String(time ?? "").trim());
  if (!d || !t || !MONTHS[d[2]]) return null;
  const day = `${d[3]}-${MONTHS[d[2]]}-${d[1].padStart(2, "0")}`;
  return [day, `${day}T${t[1]}:${t[2]}:00+05:30`];
}

/**
 * GetSpotMarketPrice rows: one price per commodity at one polling centre ("NA" for
 * crude oil and natural gas, whose spot is a derived price). "change" is read as a
 * percentage: it is under 2 for gold at 126,780, which no rupee change would be.
 */
export function parseMcxSpot(input: unknown): McxSpot[] {
  const out: McxSpot[] = [];
  for (const r of rows(input, 200)) {
    const symbol = String(r.symbol ?? "").trim().toUpperCase();
    const price = finite(r.todaysSpotPrice);
    const at = spotTime(r.FormattedDate, r.FormattedTime);
    if (!SYMBOL.test(symbol) || price === null || price <= 0 || !at) continue;
    out.push({
      trade_date: at[0], symbol,
      location: String(r.location ?? "").replace(/[^A-Za-z0-9 *-]/g, "").trim().slice(0, 40) || "NA",
      unit: String(r.unit ?? "").trim().slice(0, 20),
      price, change_pct: finite(r.change), quoted_at: at[1],
    });
  }
  return out;
}

export type McxIndex = {
  trade_date: string; code: string; name: string;
  ltp: number; open: number | null; high: number | null; low: number | null; prev_close: number | null;
  net_change: number | null; change_pct: number | null;
};

/** The iComdex response: { Data: [...], Summary: { AsOn: "/Date(ms)/" } }, dated by AsOn. */
export function parseMcxIndices(input: unknown): McxIndex[] {
  const body = (input && typeof input === "object" ? input : {}) as { Data?: unknown; Summary?: { AsOn?: unknown } };
  const trade_date = mcxMsDate(body.Summary?.AsOn);
  if (!trade_date) return [];
  const out: McxIndex[] = [];
  for (const r of rows(body.Data, 50)) {
    const code = String(r.Instrument_Code ?? "").trim().toUpperCase();
    const ltp = finite(r.LTP);
    if (!SYMBOL.test(code) || ltp === null || ltp <= 0) continue;
    out.push({
      trade_date, code, name: String(r.Instrument_Display_Name ?? code).trim().slice(0, 60), ltp,
      open: finite(r.Open), high: finite(r.High), low: finite(r.Low), prev_close: finite(r.Close),
      net_change: finite(r.NetChange), change_pct: finite(r.PercentChange),
    });
  }
  return out;
}

export type McxCalendarRow = {
  symbol: string; expiry: string; contract_month: string;
  listed_from: string; tender_from: string | null; tender_to: string | null;
};

/**
 * StaggeredProductDetailsCurrent, FUTCOM rows: for each listed contract the day trading
 * starts, the expiry (EndDate) and the tender (delivery) window. ProductDate is the
 * contract month's first day.
 */
export function parseMcxCalendar(input: unknown): McxCalendarRow[] {
  const out: McxCalendarRow[] = [];
  for (const r of rows(input, 1_000)) {
    if (r.InstrumentName !== "FUTCOM") continue;
    const symbol = String(r.Product ?? "").trim().toUpperCase();
    const expiry = mcxMsDate(r.EndDate);
    const month = mcxMsDate(r.ProductDate);
    const listed = mcxMsDate(r.StartDate);
    if (!SYMBOL.test(symbol) || !expiry || !month || !listed) continue;
    out.push({
      symbol, expiry, contract_month: month, listed_from: listed,
      tender_from: mcxMsDate(r.TenderStaggeredStartDate), tender_to: mcxMsDate(r.TenderStaggeredEndDate),
    });
  }
  return out;
}

export type McxTraders = { trade_date: string; symbol: string; value_crore: number; own_pct: number; client_pct: number; algo_pct: number };

const share = (v: unknown): number | null => { const n = nonNeg(v); return n !== null && n <= 100 ? n : null; };
/** Two rounded shares of one whole. */
const isWhole = (a: number, b: number): boolean => Math.abs(a + b - 100) <= 0.1;

/**
 * GetProCLI pages: of each commodity's traded value, the part brokers did on their own account
 * and the part they did for clients (together the whole), and the part placed by algorithms
 * (counted across both).
 */
export function parseMcxTraders(input: unknown): McxTraders[] {
  return rows(input, 60).flatMap((page) => rows((page.Data as { ProCLIDetailsItems?: unknown } | null)?.ProCLIDetailsItems, 100)).flatMap((r) => {
    const symbol = String(r.Commodity ?? "").trim().toUpperCase();
    const trade_date = /^(\d{4}-\d{2}-\d{2})T/.exec(String(r.TradingDateRaw ?? ""))?.[1];
    const value_crore = nonNeg(r.TotalTradeValueInCrores);
    const [own_pct, client_pct, algo_pct] = [share(r.PercentageOfPropTradeToTTV), share(r.PercentageOfClientTradeToTTV), share(r.PercentageOfAlgoHFTTradeToTTV)];
    if (!trade_date || !SYMBOL.test(symbol) || !value_crore || own_pct === null || client_pct === null || algo_pct === null || !isWhole(own_pct, client_pct)) return [];
    return [{ trade_date, symbol, value_crore, own_pct, client_pct, algo_pct }];
  });
}
