/**
 * What rupee forwards settled in dollars (NDFs) were dealt at, from the trades reported in the United
 * States (DTCC's public price dissemination). Not an Indian exchange price. Pure parsing.
 */
export const DTCC_LIST_URL = "https://pddata.dtcc.com/ppd/api/cumulative/CFTC/FX";
const FISN = "NA/Fwd NDF INR USD";
/** Cheap to look for before a line is split. */
const MARK = "NDF INR USD";
export const MIN_DEALS = 25;
/** A weekend's file holds a few dozen rows. */
const MIN_FILE_ROWS = 1000;
/** A rate this far from the day's middle one is a reporting slip (100000, say). */
const RATE_BAND = 0.3;
/** Rupees per dollar outside this means the column changed. */
const SANE: [number, number] = [40, 250];
export const HISTORY_DAYS = 260;
const TENOR_SLACK_DAYS = 15;
const DAY_MS = 86_400_000;
const COLUMNS = ["Action type", "Event type", "Execution Timestamp", "Expiration Date", "Notional amount-Leg 1", "Notional amount-Leg 2", "Notional currency-Leg 1", "Notional currency-Leg 2", "Exchange rate", "Exchange rate basis", "UPI FISN"] as const;

export type Expiry = { expiry: string; median: number; low: number; high: number; deals: number; /** At least: the public file caps large notionals. */ usd: number };
export type Day = { date: string; expiries: Expiry[] };
export type HistoryPoint = [date: string, oneMonth: number | null, threeMonth: number | null];
export type Spot = { rate: number; date: string };
export type RupeeOffshore = Day & { spot: Spot | null; history: HistoryPoint[] };

const fail = (what: string): never => { throw new Error(`DTCC: ${what}`); };

export function pickFile(list: unknown): { date: string; url: string } {
  if (!Array.isArray(list)) return fail("the list of files is not a list");
  const files = list.flatMap((f) => {
    const m = /^CFTC_CUMULATIVE_FOREX_(\d{4})_(\d{2})_(\d{2})\.zip$/.exec(f?.fileName ?? "");
    const url = typeof f?.fullFilePath === "string" && /^https:\/\/[\w.-]+\.amazonaws\.com\//.test(f.fullFilePath) ? f.fullFilePath : null;
    if (!m || !url || !(f.rowCount >= MIN_FILE_ROWS)) return [];
    const date = `${m[1]}-${m[2]}-${m[3]}`;
    return new Date(`${date}T00:00:00Z`).getUTCDay() % 6 === 0 ? [] : [{ date, url: url as string }];
  });
  return files.sort((a, b) => b.date.localeCompare(a.date))[0] ?? fail("no working day's file in the list");
}

/** One CSV line. Fields are quoted and carry commas ("47,000,000"). */
const cells = (line: string): string[] => Array.from(line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g), (m) => m[1]?.replace(/""/g, '"') ?? m[2]);
const number = (value: string): number => Number(value.replace(/[,+]/g, "") || NaN);

/** Only the lines that name the contract are split: the file has 50,000 and the function about 10 s of processor. */
function* contractLines(csv: string): Generator<string> {
  for (let at = csv.indexOf(MARK); at !== -1;) {
    const start = csv.lastIndexOf("\n", at) + 1;
    const end = csv.indexOf("\n", at);
    yield csv.slice(start, end === -1 ? csv.length : end).replace(/\r$/, "");
    at = end === -1 ? -1 : csv.indexOf(MARK, end);
  }
}

type Deal = { expiry: string; rate: number; usd: number };

function dealsOf(csv: string, date: string): Deal[] {
  const header = cells(csv.slice(0, csv.indexOf("\n")).replace(/\r$/, ""));
  const col = Object.fromEntries(COLUMNS.map((name) => [name, header.indexOf(name)])) as Record<(typeof COLUMNS)[number], number>;
  const gone = COLUMNS.filter((name) => col[name] === -1);
  if (gone.length > 0) fail(`column missing: ${gone.join(", ")}`);
  const deals: Deal[] = [];
  for (const line of contractLines(csv)) {
    const row = cells(line);
    const at = (name: (typeof COLUMNS)[number]) => row[col[name]] ?? "";
    if (at("UPI FISN") !== FISN || at("Action type") !== "NEWT" || at("Event type") !== "TRAD" || !at("Execution Timestamp").startsWith(date)) continue;
    const [expiry, raw] = [at("Expiration Date"), number(at("Exchange rate"))];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || expiry <= date || !(raw > 0)) continue;
    // Reported under either basis, a few are dollars per rupee: those are turned over.
    const leg = at("Notional currency-Leg 1") === "USD" ? at("Notional amount-Leg 1") : at("Notional currency-Leg 2") === "USD" ? at("Notional amount-Leg 2") : "";
    deals.push({ expiry, rate: raw < 1 ? 1 / raw : raw, usd: number(leg) || 0 });
  }
  return deals;
}

const middle = (sorted: number[]) => (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2;
const at = (sorted: number[], share: number) => sorted[Math.floor(sorted.length * share)];
const round = (value: number) => Number(value.toFixed(4));

export function parseDeals(csv: string, date: string): Day {
  const all = dealsOf(csv, date);
  const centre = all.length > 0 ? middle(all.map((d) => d.rate).sort((a, b) => a - b)) : NaN;
  if (all.length > 0 && !(centre > SANE[0] && centre < SANE[1])) fail(`rates around ${centre} are not rupees per dollar`);
  const groups = new Map<string, Deal[]>();
  for (const deal of all) {
    if (Math.abs(deal.rate / centre - 1) > RATE_BAND) continue;
    if (!groups.has(deal.expiry)) groups.set(deal.expiry, []);
    groups.get(deal.expiry)!.push(deal);
  }
  const expiries = [...groups].filter(([, deals]) => deals.length >= MIN_DEALS).sort(([a], [b]) => a.localeCompare(b)).map(([expiry, deals]) => {
    const rates = deals.map((d) => d.rate).sort((a, b) => a - b);
    return { expiry, median: round(middle(rates)), low: round(at(rates, 0.1)), high: round(at(rates, 0.9)), deals: deals.length, usd: Math.round(deals.reduce((sum, d) => sum + d.usd, 0)) };
  });
  return expiries.length > 0 ? { date, expiries } : fail(`no expiry with ${MIN_DEALS} deals on ${date}`);
}

export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

/** The median of the expiry nearest so many days out, if one is within a fortnight of it. */
export function tenorMedian(day: Day, days: number): number | null {
  const gap = (e: Expiry) => Math.abs(daysBetween(day.date, e.expiry) - days);
  const nearest = [...day.expiries].sort((a, b) => gap(a) - gap(b))[0];
  return nearest && gap(nearest) <= TENOR_SLACK_DAYS ? nearest.median : null;
}

export function withDay(history: HistoryPoint[], day: Day): HistoryPoint[] {
  const point: HistoryPoint = [day.date, tenorMedian(day, 30), tenorMedian(day, 91)];
  return [...history.filter(([date]) => date !== day.date), point].sort(([a], [b]) => a.localeCompare(b)).slice(-HISTORY_DAYS);
}

/** The spot rate is of one hour and the deals of a whole day: over a few days, that gap swamps the answer. */
const MIN_DAYS_FOR_YEARLY = 20;
/** How far a rate stands from spot, in percent a year; null when it settles too soon to say. */
export function annualRate(rate: number, spot: number, date: string, expiry: string): number | null {
  const days = daysBetween(date, expiry);
  return days < MIN_DAYS_FOR_YEARLY ? null : ((rate / spot - 1) * 36_500) / days;
}
