/**
 * World indices, Indian sector indices and Indian ETFs from Yahoo's chart
 * endpoint, summarised for a board. Pure parsing lives here so the site's
 * tests exercise it; fetch-world-markets does the network.
 *
 * The country list follows the one worldmonitor used for its per-country index
 * view. ETF "flow" is an ESTIMATE from price direction and traded value - no
 * Indian exchange publishes daily ETF creations - and is labelled as such.
 */

export type BoardGroup = "world" | "sectors" | "etfs";
export type BoardItem = {
  symbol: string;
  name: string;
  group: BoardGroup;
  region?: string;
  country?: string;
  /** Sector tiles: the index_name in index_valuation_daily this tile is read from. */
  nse?: string;
};

export const WORLD_INDICES: BoardItem[] = [
  ["^NSEI", "Nifty 50", "Asia", "IN"], ["^BSESN", "BSE Sensex", "Asia", "IN"],
  ["^GSPC", "S&P 500", "Americas", "US"], ["^IXIC", "Nasdaq Composite", "Americas", "US"], ["^DJI", "Dow Jones", "Americas", "US"],
  ["^GSPTSE", "TSX Composite", "Americas", "CA"], ["^BVSP", "Bovespa", "Americas", "BR"], ["^MXX", "IPC Mexico", "Americas", "MX"],
  ["^MERV", "MERVAL", "Americas", "AR"],
  ["^FTSE", "FTSE 100", "Europe", "GB"], ["^GDAXI", "DAX", "Europe", "DE"], ["^FCHI", "CAC 40", "Europe", "FR"],
  ["FTSEMIB.MI", "FTSE MIB", "Europe", "IT"], ["^IBEX", "IBEX 35", "Europe", "ES"], ["^AEX", "AEX", "Europe", "NL"],
  ["^SSMI", "SMI", "Europe", "CH"], ["^OMX", "OMX Stockholm 30", "Europe", "SE"],
  ["^OMXC25", "OMX Copenhagen 25", "Europe", "DK"], ["^OMXH25", "OMX Helsinki 25", "Europe", "FI"], ["^BFX", "BEL 20", "Europe", "BE"],
  ["^ATX", "ATX", "Europe", "AT"], ["^ISEQ", "ISEQ Overall", "Europe", "IE"],
  ["XU100.IS", "BIST 100", "Europe", "TR"],
  ["^N225", "Nikkei 225", "Asia", "JP"], ["000001.SS", "SSE Composite", "Asia", "CN"], ["^HSI", "Hang Seng", "Asia", "HK"],
  ["^KS11", "KOSPI", "Asia", "KR"], ["^TWII", "TAIEX", "Asia", "TW"], ["^STI", "STI", "Asia", "SG"],
  ["^KLSE", "KLCI", "Asia", "MY"], ["^JKSE", "Jakarta Composite", "Asia", "ID"],
  ["^AXJO", "ASX 200", "Asia", "AU"], ["^NZ50", "NZX 50", "Asia", "NZ"],
  // Oslo, Thailand, Philippines, Saudi and Dubai were dropped on 2026-09-18:
  // Yahoo returned nothing for them on every run.
  ["^TA125.TA", "TA-125", "Middle East & Africa", "IL"], ["^J203.JO", "JSE All Share", "Middle East & Africa", "ZA"],
].map(([symbol, name, region, country]) => ({ symbol, name, region, country, group: "world" as const }));

// Read from index_valuation_daily - NSE's own daily index file, loaded every
// evening by sync-market-data - not from Yahoo, where ten of these fifteen
// symbols (^CNXAUTO, ^CNXFMCG, NIFTY_FIN_SERVICE.NS, ...) had stopped resolving.
// The symbol stays as the tile's stable key.
export const INDIA_SECTORS: BoardItem[] = [
  ["^NSEBANK", "Bank", "Nifty Bank"], ["NIFTY_FIN_SERVICE.NS", "Financial Services", "Nifty Financial Services"],
  ["^CNXPSUBANK", "PSU Bank", "Nifty PSU Bank"], ["^CNXIT", "IT", "Nifty IT"], ["^CNXAUTO", "Auto", "Nifty Auto"],
  ["^CNXFMCG", "FMCG", "Nifty FMCG"], ["^CNXPHARMA", "Pharma", "Nifty Pharma"], ["^CNXMETAL", "Metal", "Nifty Metal"],
  ["^CNXREALTY", "Realty", "Nifty Realty"], ["^CNXENERGY", "Energy", "Nifty Energy"],
  ["^CNXINFRA", "Infrastructure", "Nifty Infrastructure"], ["^CNXMEDIA", "Media", "Nifty Media"], ["^CNXPSE", "PSE", "Nifty PSE"],
  ["^NSEMDCP50", "Midcap 50", "Nifty Midcap 50"], ["^INDIAVIX", "India VIX", "India VIX"],
].map(([symbol, name, nse]) => ({ symbol, name, nse, group: "sectors" as const }));

export const INDIA_ETFS: BoardItem[] = [
  ["NIFTYBEES.NS", "Nippon Nifty BeES"], ["JUNIORBEES.NS", "Nippon Junior BeES"], ["BANKBEES.NS", "Nippon Bank BeES"],
  ["PSUBNKBEES.NS", "Nippon PSU Bank BeES"], ["ITBEES.NS", "Nippon IT BeES"], ["GOLDBEES.NS", "Nippon Gold BeES"],
  ["SILVERBEES.NS", "Nippon Silver BeES"], ["LIQUIDBEES.NS", "Nippon Liquid BeES"], ["CPSEETF.NS", "CPSE ETF"], ["MON100.NS", "Motilal Nasdaq 100"],
].map(([symbol, name]) => ({ symbol, name, group: "etfs" as const }));

export const BOARD: BoardItem[] = [...WORLD_INDICES, ...INDIA_SECTORS, ...INDIA_ETFS];

export type BoardRow = BoardItem & {
  last: number;
  currency: string | null;
  as_of: string;
  day: number | null;
  week: number | null;
  month: number | null;
  quarter: number | null;
  /** Latest session's volume against the average of the previous 20. */
  volume_ratio: number | null;
  /** ETFs only: traded value signed by the day's direction, in ₹ crore. An estimate, not reported creations. */
  est_flow_cr: number | null;
  spark: number[];
  /** World markets outside the US: the same returns as a dollar holder saw them. */
  usd?: { day: number | null; week: number | null; month: number | null; quarter: number | null } | null;
};

const change = (closes: number[], sessions: number): number | null =>
  closes.length > sessions && closes[closes.length - 1 - sessions] > 0
    ? (closes[closes.length - 1] / closes[closes.length - 1 - sessions] - 1) * 100
    : null;

export type DailyPoint = { date: string; close: number; volume: number | null };

/** A price this many times its neighbour is a units slip at the source (pounds sent for pence), not a move. */
export const UNIT_SLIP = 50;
/** Hundredths in a whole unit: what a slip is nearly always made of. */
const HUNDREDTHS = 100;
/** How far a mended close may still stand from the next one, over a day or a month. */
const MENDED_WITHIN = 2;
export const timesApart = (a: number, b: number) => Math.max(a / b, b / a);

/**
 * Closes in the unit of the newest one, oldest first. Yahoo sent Tel Aviv in shekels until May 2026 and in
 * agorot since, and sends the odd day in pounds for pence. A close no unit explains is left out.
 */
export function inOneUnit(points: DailyPoint[]): DailyPoint[] {
  const kept: DailyPoint[] = [];
  let next: number | null = null;
  for (const p of [...points].reverse()) {
    if (!Number.isFinite(p.close) || p.close <= 0) continue;
    const later: number = next ?? p.close;
    const close: number | undefined = timesApart(p.close, later) < UNIT_SLIP ? p.close : [p.close * HUNDREDTHS, p.close / HUNDREDTHS].find((c) => timesApart(c, later) <= MENDED_WITHIN);
    if (close === undefined) continue;
    kept.push(close === p.close ? p : { ...p, close });
    next = close;
  }
  return kept.reverse();
}

/** A false spike: this many times away from the day before, over at most this many sessions, and back to within this of it. */
export const SPIKE_TIMES = 2.5;
const SPIKE_SESSIONS = 3;
const BACK_WITHIN = 1.3;

/**
 * Daily closes without a short run at a level the share never traded at. Yahoo gave Nomura's TOPIX fund a tenth of
 * its price on 30 and 31 March 2026, which read as a 948% day. For daily closes only: months can really move so far.
 */
export function withoutSpikes(points: DailyPoint[]): DailyPoint[] {
  const kept: DailyPoint[] = [];
  for (let i = 0; i < points.length; i++) {
    const before = kept.at(-1)?.close;
    const away = before !== undefined && timesApart(points[i].close, before) > SPIKE_TIMES;
    const back = away ? points.slice(i + 1, i + 1 + SPIKE_SESSIONS).findIndex((p) => timesApart(p.close, before) < BACK_WITHIN) : -1;
    if (back >= 0) i += back;
    else kept.push(points[i]);
  }
  return kept;
}

/** A volume ratio needs this many earlier sessions with volume to average over. */
const MIN_VOLUME_SESSIONS = 10;
/** Above this the ratio is a data artefact (a near-empty average), not a real spike:
    the board showed one world index at 4,392x on 21 Dec 2026. */
const MAX_VOLUME_RATIO = 50;

const volumeRatio = (lastVol: number, prior: number[]): number | null => {
  if (lastVol <= 0 || prior.length < MIN_VOLUME_SESSIONS) return null;
  const ratio = lastVol / (prior.reduce((a, b) => a + b, 0) / prior.length);
  return ratio > MAX_VOLUME_RATIO ? null : ratio;
};

/** Daily closes (oldest first) → a board row, or null without two usable closes. */
export function summariseSeries(item: BoardItem, points: DailyPoint[], currency: string | null): BoardRow | null {
  const usable = points.filter((p) => Number.isFinite(p.close) && p.close > 0);
  if (usable.length < 2) return null;

  const closes = usable.map((p) => p.close);
  const volumes = usable.map((p) => p.volume ?? 0);
  const lastVol = volumes[volumes.length - 1];
  const prior = volumes.slice(-21, -1).filter((v) => v > 0);
  const day = change(closes, 1);
  const last = closes[closes.length - 1];

  return {
    ...item,
    last,
    currency,
    as_of: usable[usable.length - 1].date,
    day,
    week: change(closes, 5),
    month: change(closes, 21),
    quarter: change(closes, 62),
    volume_ratio: volumeRatio(lastVol, prior),
    est_flow_cr: item.group === "etfs" && day !== null && lastVol > 0 ? (Math.sign(day) * lastVol * last) / 1e7 : null,
    spark: closes.slice(-22),
  };
}

/** Yahoo quotes some markets in minor units; a return converts at the major currency's rate. */
export const MAJOR_UNIT: Record<string, string> = { GBp: "GBP", GBX: "GBP", ZAc: "ZAR", ZAC: "ZAR", ILA: "ILS", USX: "USD", USc: "USD" };

/** Yahoo's units-per-dollar rate for a quote currency ("JPY=X"), or null for dollars / unknown. */
export function fxSymbol(currency: string | null): string | null {
  if (!currency) return null;
  const major = MAJOR_UNIT[currency] ?? currency.toUpperCase();
  return major === "USD" ? null : `${major}=X`;
}

/**
 * A local-currency series in dollars: each close divided by the units-per-dollar
 * rate on that date, or the latest one before it (rates and markets keep
 * different holidays). Dates before the first rate are dropped, not guessed.
 */
export function inDollars(points: DailyPoint[], unitsPerDollar: DailyPoint[]): DailyPoint[] {
  const rates = unitsPerDollar.filter((r) => r.close > 0).sort((a, b) => a.date.localeCompare(b.date));
  const out: DailyPoint[] = [];
  let i = 0;
  let rate: number | null = null;
  for (const p of points) {
    while (i < rates.length && rates[i].date <= p.date) rate = rates[i++].close;
    if (rate !== null) out.push({ ...p, close: p.close / rate });
  }
  return out;
}

/**
 * A bar's calendar date where it traded. Sydney and Wellington open while it is
 * still yesterday in UTC, so reading the date in UTC put their closes a day early.
 */
function dateReader(timeZone: string | undefined): (seconds: number) => string {
  try {
    const format = new Intl.DateTimeFormat("sv-SE", { timeZone: timeZone ?? "UTC", year: "numeric", month: "2-digit", day: "2-digit" });
    return (seconds) => format.format(seconds * 1000);
  } catch {
    return (seconds) => new Date(seconds * 1000).toISOString().slice(0, 10);
  }
}

/**
 * The dated closes in a Yahoo chart response, oldest first. For a day or so after an Asian session
 * Yahoo sends its bar without a close, while the header of the same answer has the closing price:
 * without it the Nifty and the Nikkei stood one session behind (30 Dec 2026).
 */
export function chartPoints(raw: unknown): { points: DailyPoint[]; currency: string | null } {
  const result = (raw as { chart?: { result?: unknown[] } })?.chart?.result?.[0] as
    | { meta?: { currency?: string; exchangeTimezoneName?: string; regularMarketPrice?: number; regularMarketTime?: number }; timestamp?: number[]; indicators?: { quote?: { close?: (number | null)[]; volume?: (number | null)[] }[] } }
    | undefined;
  const quote = result?.indicators?.quote?.[0];
  const dateOf = dateReader(result?.meta?.exchangeTimezoneName);
  const times = result?.timestamp ?? [];
  const { regularMarketPrice: price, regularMarketTime: at } = result?.meta ?? {};
  const latest = typeof price === "number" && price > 0 && typeof at === "number" && times.length > 0 && dateOf(at) === dateOf(times[times.length - 1]) ? price : null;
  const points = times.flatMap((t, i) => {
    const close = quote?.close?.[i] ?? (i === times.length - 1 ? latest : null);
    return typeof close === "number"
      ? [{ date: dateOf(t), close, volume: quote?.volume?.[i] ?? null }]
      : [];
  });
  // The latest session can come twice, as its daily bar and as the last trade
  // (Sydney, 24 Dec 2026), which made every one-day change there 0.00%.
  const byDate = new Map<string, DailyPoint>();
  for (const p of points) byDate.set(p.date, { ...p, volume: p.volume || byDate.get(p.date)?.volume || p.volume });
  return { points: [...byDate.values()], currency: result?.meta?.currency ?? null };
}

/** One Yahoo chart response → a board row, or null when there are not two usable closes. */
export function summariseChart(item: BoardItem, raw: unknown): BoardRow | null {
  const { points, currency } = chartPoints(raw);
  return summariseSeries(item, points, currency);
}
