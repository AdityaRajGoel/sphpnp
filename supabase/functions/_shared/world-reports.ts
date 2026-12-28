/**
 * Public reports shown beside the prices on the global pages: who holds US
 * futures (CFTC), US gas in storage (EIA), interest rates and real exchange
 * rates by country (OECD) and the crypto Fear & Greed index (alternative.me).
 * Pure parsing; sync-world does the network.
 */

/** Yahoo symbol to the CFTC's contract code. */
export const CFTC_CONTRACTS: Record<string, string> = {
  "GC=F": "088691", "SI=F": "084691", "PL=F": "076651", "PA=F": "075651", "HG=F": "085692",
  "CL=F": "067651", "BZ=F": "06765T", "NG=F": "023651", "RB=F": "111659", "HO=F": "022651",
  "ZW=F": "001602", "ZC=F": "002602", "ZS=F": "005602", "SB=F": "080732", "KC=F": "083731", "CT=F": "033661",
  "ZL=F": "007601", "ZM=F": "026603", "ZR=F": "039601", "CC=F": "073732", "OJ=F": "040701", "LE=F": "057642",
  "EURUSD=X": "099741", "GBPUSD=X": "096742", "JPY=X": "097741", "AUDUSD=X": "232741", "CAD=X": "090741", "CHF=X": "092741", "DX-Y.NYB": "098662",
  "BTC-USD": "133741", "ETH-USD": "146021", "^GSPC": "13874A", "^NDX": "209742", "^TNX": "043602",
};
/** What the contract is on, where the page's own name says it another way: the yen future is on the yen, though the pair counts yen to the dollar. */
export const FUTURES_NAMES: Record<string, string> = {
  "EURUSD=X": "Euro", "GBPUSD=X": "British pound", "JPY=X": "Japanese yen", "AUDUSD=X": "Australian dollar", "CAD=X": "Canadian dollar", "CHF=X": "Swiss franc",
  "DX-Y.NYB": "US Dollar Index", "^GSPC": "S&P 500", "^NDX": "Nasdaq 100", "^TNX": "US 10-year note",
};

/** A week's contracts held: all of them, then funds and other speculators, then producers and users. */
export type Positions = [week: string, open: number, fundsLong: number, fundsShort: number, tradeLong: number, tradeShort: number];

const count = (value: unknown): number | null => {
  const n = typeof value === "string" || typeof value === "number" ? Number(value) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** The CFTC's legacy futures report as weeks by contract code, oldest first. */
export function parsePositions(json: unknown): Map<string, Positions[]> {
  const byCode = new Map<string, Positions[]>();
  if (!Array.isArray(json)) return byCode;
  for (const row of json as Record<string, unknown>[]) {
    const code = row?.cftc_contract_market_code;
    const week = typeof row?.report_date_as_yyyy_mm_dd === "string" ? row.report_date_as_yyyy_mm_dd.slice(0, 10) : null;
    const figures = [row?.open_interest_all, row?.noncomm_positions_long_all, row?.noncomm_positions_short_all, row?.comm_positions_long_all, row?.comm_positions_short_all].map(count);
    if (typeof code !== "string" || !week || figures.some((f) => f === null)) continue;
    byCode.set(code, [...(byCode.get(code) ?? []), [week, ...figures] as Positions]);
  }
  return new Map([...byCode].map(([code, weeks]) => [code, weeks.sort((a, b) => a[0].localeCompare(b[0]))]));
}

/** One set of legacy figures for every contract over two years. */
export function positionsUrl(since: string): string {
  const query = new URLSearchParams({
    $select: "report_date_as_yyyy_mm_dd,cftc_contract_market_code,open_interest_all,noncomm_positions_long_all,noncomm_positions_short_all,comm_positions_long_all,comm_positions_short_all",
    $where: `report_date_as_yyyy_mm_dd >= '${since}' AND cftc_contract_market_code in (${Object.values(CFTC_CONTRACTS).map((c) => `'${c}'`).join(",")})`,
    $limit: "5000",
  });
  return `https://publicreporting.cftc.gov/resource/6dca-aqww.json?${query}`;
}

export type GasStorage = { week: string; stock: number; change: number | null; year_ago: number | null; five_year: number | null };

/** The EIA's weekly gas storage report for the lower 48 states, in billion cubic feet. */
export function parseGasStorage(text: string): GasStorage | null {
  let json: { year_ago?: string; series?: { name?: string; calculated?: Record<string, unknown>; data?: [string, number][] }[] };
  // The file starts with a byte-order mark, which JSON.parse refuses.
  try { json = JSON.parse(text.replace(/^\uFEFF/, "")); } catch { return null; }
  const total = json.series?.find((s) => /total/i.test(s.name ?? "")) ?? null;
  const [week, stock] = total?.data?.[0] ?? [];
  if (typeof week !== "string" || typeof stock !== "number") return null;
  const figure = (key: string) => (typeof total?.calculated?.[key] === "number" ? (total.calculated[key] as number) : null);
  return { week, stock, change: figure("net_change"), year_ago: total?.data?.find(([date]) => date === json.year_ago)?.[1] ?? null, five_year: figure("5yr-avg") };
}

export type Mood = [date: string, value: number][];

/** The Fear & Greed index, 0 to 100, oldest first. */
export function parseMood(json: unknown): Mood {
  const data = (json as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) return [];
  return data.flatMap((d: { value?: unknown; timestamp?: unknown } | null): Mood => {
    const [value, at] = [count(d?.value), count(d?.timestamp)];
    return value !== null && value <= 100 && at ? [[new Date(at * 1000).toISOString().slice(0, 10), value]] : [];
  }).sort((a, b) => a[0].localeCompare(b[0]));
}

/** The OECD's name for a rate in our monthly table: long-term government bond yields, overnight money, and what a currency is worth after inflation (2015 = 100). */
export const RATE_SERIES = { IRLT: "OECD10Y", IRSTCI: "OECDON", CCRE: "OECDREER" } as const;
/** Rates are in percent a year; the real exchange rate is an index. */
const RATE_UNIT: Record<keyof typeof RATE_SERIES, string> = { IRLT: "PA", IRSTCI: "PA", CCRE: "IX" };
/** World Bank codes, as the catalog has them, to the OECD's: it writes the euro area as EA20. */
const OECD_AREA: Record<string, string> = { EMU: "EA20" };

export function oecdRatesUrl(measure: keyof typeof RATE_SERIES, countries: string[], since: string): string {
  const areas = countries.map((c) => OECD_AREA[c] ?? c).join("+");
  return `https://sdmx.oecd.org/public/rest/data/OECD.SDD.STES,DSD_STES@DF_FINMARK,/${areas}.M.${measure}.${RATE_UNIT[measure]}.....?startPeriod=${since}&dimensionAtObservation=AllDimensions&format=csvfile`;
}

export type MonthlyRate = { series: string; period: string; value: number };

/** The OECD's CSV as rows of our monthly table, one per country and month. */
export function parseOecdRates(csv: string): MonthlyRate[] {
  const [head = "", ...lines] = csv.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const columns = head.split(",");
  const at = (name: string) => columns.indexOf(name);
  const [area, measure, period, value] = ["REF_AREA", "MEASURE", "TIME_PERIOD", "OBS_VALUE"].map(at);
  if ([area, measure, period, value].some((i) => i < 0)) return [];
  const country = new Map(Object.entries(OECD_AREA).map(([ours, theirs]) => [theirs, ours]));
  return lines.flatMap((line) => {
    const cells = line.split(",");
    const name = RATE_SERIES[cells[measure] as keyof typeof RATE_SERIES];
    const figure = Number(cells[value]);
    if (!name || !/^\d{4}-\d{2}$/.test(cells[period] ?? "") || !cells[value]?.trim() || !Number.isFinite(figure)) return [];
    return [{ series: `${name}:${country.get(cells[area]) ?? cells[area]}`, period: `${cells[period]}-01`, value: Number(figure.toFixed(3)) }];
  });
}
