// Figures a regulator or industry body publishes about a listed company every month or
// quarter, usually weeks before the company's own results:
//
//   Life Insurance Council   new business premium and policies, by insurer, monthly
//   General Insurance Council  gross premium by insurer and segment, year to date, monthly
//   Reserve Bank of India    credit cards and card spending, by bank, monthly
//   AMFI                     average assets by fund house, quarterly
//   FADA (vehicle dealers)   vehicles registered to buyers, by maker, monthly
//
// scripts/host-company-indicators.mts fetches; everything below turns that untrusted text
// into rows, so the edge function and the tests share one set of rules. Each body's own
// total is kept under INDUSTRY, which gives a company's share.
import { firstOfMonth, type Grid, monthIndex, num, tableRows } from "./monthly-datasets.ts";

export const INDUSTRY = "*";

export type Metric = "life_premium" | "life_policies" | "general_premium" | "general_motor" | "general_health" | "cards" | "card_spend" | "aum"
  | "vehicles_car" | "vehicles_two" | "vehicles_three" | "vehicles_cv" | "vehicles_tractor";
/** First day of the month (a quarter's last month), the figure, and the same figure a year earlier when the same report gives it. */
export type Point = [period: string, value: number, yearAgo: number | null];
export type Indicator = { symbol: string; metric: Metric; points: Point[] };

type Names = [symbol: string, name: RegExp][];

const LIFE: Names = [
  ["LICI", /^life insurance corporation/i], ["HDFCLIFE", /^hdfc (standard )?life/i], ["SBILIFE", /^sbi life/i],
  ["ICICILIFE", /^icici (prudential )?life/i], ["MFSL", /^(axis )?max life/i], ["CANHLIFE", /^canara hsbc/i],
];
const GENERAL: Names = [
  ["ICICIGI", /^icici lombard/i], ["NIACL", /^the new india/i], ["GODIGIT", /^go ?digit general/i],
  ["STARHEALTH", /^star health/i], ["NIVABUPA", /^niva bupa/i],
];
// The card arm of State Bank of India is the listed SBI Cards; the Reserve Bank files its cards under the bank.
const CARDS: Names = [
  ["SBICARD", /^state bank of india$/i], ["HDFCBANK", /^hdfc bank/i], ["ICICIBANK", /^icici bank/i], ["AXISBANK", /^axis bank/i],
  ["KOTAKBANK", /^kotak mahindra bank/i], ["INDUSINDBK", /^indusind bank/i], ["IDFCFIRSTB", /^idfc first bank/i], ["RBLBANK", /^rbl bank/i],
  ["YESBANK", /^yes bank/i], ["FEDERALBNK", /^federal bank/i], ["AUBANK", /^au small finance bank/i], ["BANKBARODA", /^bank of baroda$/i],
];
const FUNDS: Names = [
  ["ICICIAMC", /^icici prudential mutual/i], ["HDFCAMC", /^hdfc mutual/i], ["NAM-INDIA", /^nippon india mutual/i],
  ["ABSLAMC", /^aditya birla sun life mutual/i], ["UTIAMC", /^uti mutual/i], ["CRAMC", /^canara robeco mutual/i],
];

// Eicher Motors makes Royal Enfield and, with Volvo, VE Commercial Vehicles; "Eicher Tractors" belongs to another company.
// A maker named twice is filed as two divisions, which are added.
const VEHICLES: { metric: Metric; table: RegExp; makers: Names }[] = [
  { metric: "vehicles_car", table: /^PV$/i, makers: [
    ["MARUTI", /^maruti suzuki/i], ["TMPV", /^tata motors/i], ["M&M", /^mahindra & mahindra/i], ["HYUNDAI", /^hyundai motor india/i], ["FORCEMOT", /^force motors/i]] },
  { metric: "vehicles_two", table: /^two[- ]?wheeler$/i, makers: [
    ["HEROMOTOCO", /^hero motocorp/i], ["TVSMOTOR", /^tvs motor/i], ["BAJAJ-AUTO", /^bajaj auto/i], ["EICHERMOT", /^royal[- ]enfield/i],
    ["ATHERENERG", /^ather energy/i], ["OLAELEC", /^ola electric/i], ["GREAVESCOT", /^greaves electric/i]] },
  { metric: "vehicles_three", table: /^three[- ]?wheeler$/i, makers: [
    ["BAJAJ-AUTO", /^bajaj auto/i], ["M&M", /^mahindra & mahindra/i], ["TVSMOTOR", /^tvs motor/i], ["ATULAUTO", /^atul auto/i]] },
  { metric: "vehicles_cv", table: /^commercial vehicle$/i, makers: [
    ["TMCV", /^tata motors/i], ["M&M", /^mahindra & mahindra/i], ["ASHOKLEY", /^ashok leyland/i], ["EICHERMOT", /^ve commercial vehicles/i],
    ["MARUTI", /^maruti suzuki/i], ["FORCEMOT", /^force motors/i], ["SMLMAH", /^sml (mahindra|isuzu)/i]] },
  { metric: "vehicles_tractor", table: /^tractor$/i, makers: [["M&M", /^mahindra & mahindra.*\(tractor/i], ["M&M", /^mahindra & mahindra.*\(swaraj/i], ["ESCORTS", /^escorts kubota/i]] },
];

const symbolOf = (names: Names, text: string): string | null => names.find(([, re]) => re.test(text.trim()))?.[0] ?? null;
const cell = (v: unknown): string => String(v ?? "").replace(/\s+/g, " ").trim();
const round2 = (n: number): number => Math.round(n * 100) / 100;

/** The first of the month named in text such as "January-2026" or "November 2026". */
function monthIn(text: string): string | null {
  const m = /\b([A-Za-z]{3,9})[\s-]+(20\d{2})\b/.exec(text);
  const month = m ? monthIndex(m[1]) : -1;
  return m && month >= 0 ? firstOfMonth(Number(m[2]), month) : null;
}

const point = (symbol: string, metric: Metric, period: string, value: number | null, yearAgo: number | null): Indicator[] =>
  value === null || value < 0 ? [] : [{ symbol, metric, points: [[period, value, yearAgo]] }];

/** lifeinscouncil.org, New Business Performance: one month, five kinds of policy and a total under each insurer's name. */
export function parseLifePremium(html: string): Indicator[] {
  const rows = tableRows(html);
  const head = rows.find((r) => r.filter((c) => /^for the month/i.test(c)).length === 4);
  const period = head ? monthIn(head[2] ?? "") : null;
  // The columns are read by place, so a page that moved them is refused.
  if (!head || !period || !/^for the month/i.test(head[4] ?? "") || !/^for the month/i.test(head[7] ?? "")) return [];
  let insurer = "";
  return rows.flatMap((r) => {
    if (/^\d+$/.test(r[0] ?? "") && r[1]) insurer = r[1];
    const label = r[1] ?? "";
    const symbol = /^grand total$/i.test(label) ? INDUSTRY : /^total$/i.test(label) ? symbolOf(LIFE, insurer) : null;
    if (!symbol) return [];
    return [
      ...point(symbol, "life_premium", period, num(r[2]), num(r[4])),
      ...point(symbol, "life_policies", period, num(r[7]), num(r[9])),
    ];
  });
}

const GENERAL_COLUMNS: [Metric, RegExp][] = [["general_premium", /^grand total$/i], ["general_motor", /^motor total$/i], ["general_health", /^health$/i]];

const financialYear = (period: string): string => {
  const [year, month] = period.split("-").map(Number);
  const start = month >= 4 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
};

/**
 * gicouncil.in, segment-wise report: the year so far for each insurer, with last year's row under it.
 * The month comes from the file's address: October 2026's sheet was titled "upto September 2026".
 * A title from another financial year is a wrong file and gives nothing.
 */
export function parseGeneralPremium(report: { month: string; grid: Grid }): Indicator[] {
  const { month: period, grid } = report;
  const title = grid.slice(0, 3).flat().map(cell).find((c) => /for the period up ?to/i.test(c)) ?? "";
  const head = grid.slice(0, 5).find((r) => r.some((c) => /^grand total$/i.test(cell(c))));
  if (!/^20\d{2}-\d{2}-01$/.test(period) || /\bFY (20\d{2}-\d{2})\b/i.exec(title)?.[1] !== financialYear(period) || !head) return [];
  const columns = GENERAL_COLUMNS.map(([metric, re]) => ({ metric, at: head.findIndex((c) => re.test(cell(c))) })).filter((c) => c.at > 0);
  return grid.flatMap((r, i) => {
    const label = cell(r[0]);
    const symbol = /^industry total$/i.test(label) ? INDUSTRY : symbolOf(GENERAL, label);
    if (!symbol) return [];
    const before = grid[i + 1] ?? [];
    const hasBefore = /^previous year/i.test(cell(before[0]));
    const at = (row: unknown[], column: number) => { const n = num(row[column]); return n === null ? null : round2(n); };
    return columns.flatMap((c) => point(symbol, c.metric, period, at(r, c.at), hasBefore ? at(before, c.at) : null));
  });
}

const CARD_CELLS = 28; // serial number, bank, then the 26 numbered columns
const THOUSANDS_PER_CRORE = 10_000;

/** rbi.org.in, bank-wise card statistics: cards at the month's end (column 7) and the value spent on them (10, 12 and 14, in thousands of rupees). */
export function parseCardStatistics(html: string): Indicator[] {
  const title = /Card Statistics for the Month of ([A-Za-z]+ 20\d{2})/i.exec(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "));
  const period = title ? monthIn(title[1]) : null;
  const rows = tableRows(html);
  const numbered = rows.some((r) => r.length >= 26 && r.filter(Boolean).join(",") === Array.from({ length: 26 }, (_, i) => i + 1).join(","));
  const labels = rows.map((r) => r.join("|")).find((r) => /Credit Cards\|Debit Cards/i.test(r)) ?? "";
  if (!period || !numbered || !/^ATMs & CRMs\|PoS\|Micro ATMs\|Bharat QR Codes\|UPI QR Codes\|Credit Cards\|/i.test(labels)) return [];
  const column = (r: string[], n: number) => num(r[n + 1]);
  const banks = rows.filter((r) => r.length === CARD_CELLS && /^\d+$/.test(r[0]) && /[A-Za-z]/.test(r[1]));
  const figures = banks.map((r) => ({
    symbol: symbolOf(CARDS, r[1]), cards: column(r, 7) ?? 0,
    spend: ((column(r, 10) ?? 0) + (column(r, 12) ?? 0) + (column(r, 14) ?? 0)) / THOUSANDS_PER_CRORE,
  }));
  const total = { symbol: INDUSTRY, cards: figures.reduce((n, f) => n + f.cards, 0), spend: figures.reduce((n, f) => n + f.spend, 0) };
  return [...figures, total].flatMap((f) => f.symbol && f.cards > 0
    ? [...point(f.symbol, "cards", period, f.cards, null), ...point(f.symbol, "card_spend", period, round2(f.spend), null)] : []);
}

const LAKH_PER_CRORE = 100;

/** AMFI's fund house averages for one quarter, in lakh of rupees, leaving out money funds hold in each other. */
export function parseFundAssets(payload: unknown): Indicator[] {
  const body = payload as { selectedPeriod?: unknown; data?: unknown } | null;
  const quarter = /^([A-Za-z]+)\s*-\s*([A-Za-z]+)\s+(20\d{2})$/.exec(cell(body?.selectedPeriod));
  const last = quarter ? monthIndex(quarter[2]) : -1;
  if (!quarter || last < 0 || !Array.isArray(body?.data)) return [];
  const period = firstOfMonth(Number(quarter[3]), last);
  const houses = (body.data as { MutualFundName?: unknown; averageAUM?: Record<string, unknown> }[]).map((h) => ({
    symbol: symbolOf(FUNDS, cell(h?.MutualFundName)),
    crore: (num(h?.averageAUM?.average_aum_excluding_domestic_including_overseas) ?? 0) / LAKH_PER_CRORE,
  }));
  const total = { symbol: INDUSTRY, crore: houses.reduce((n, h) => n + h.crore, 0) };
  return [...houses, total].flatMap((h) => (h.symbol && h.crore > 0 ? point(h.symbol, "aum", period, round2(h.crore), null) : []));
}

const VEHICLE_HEAD = /^\s*(\S.*?) OEM\s+([A-Z][a-z]{2,8})['’]\s?(\d{2})\s+(?:Share \(%\)\s+)?([A-Z][a-z]{2,8})['’]\s?(\d{2})\b/;
// The name is missing when a long one was wrapped onto the line above.
const VEHICLE_ROW = /^\s*(\S.*?\s+)?([\d,]+|-)\s+([\d.]+)\s?%\s+([\d,]+|-)\s+([\d.]+)\s?%\s*$/;
const SHARE_ROUNDING = 0.06;
const LONGEST_LINE = 300;
type VehicleRow = { maker: string; value: number; share: number; yearAgo: number };

/** The rows under a heading, down to its total. */
function vehicleRows(lines: string[]): VehicleRow[] {
  const rows: VehicleRow[] = [];
  let above = "";
  for (const line of lines) {
    if (VEHICLE_HEAD.test(line)) break;
    const r = VEHICLE_ROW.exec(line);
    if (!r) { above = cell(line) || above; continue; }
    const maker = cell(r[1]) || above;
    rows.push({ maker, value: num(r[2]) ?? 0, share: Number(r[3]), yearAgo: num(r[4]) ?? 0 });
    if (/^total$/i.test(maker)) break;
  }
  return rows;
}

/**
 * fada.in, the monthly release as text (pdftotext -layout): one table for each kind of vehicle.
 * A group stands above its companies, often with one of the same name, so a maker's first row is
 * the whole of it. A table is dropped when a printed share disagrees with its count.
 */
export function parseVehicleSales(text: string): Indicator[] {
  const lines = text.split("\n").map((l) => l.slice(0, LONGEST_LINE));
  return lines.flatMap((line, at) => {
    const head = VEHICLE_HEAD.exec(line);
    const kind = head && VEHICLES.find((v) => v.table.test(head[1]));
    const month = head ? monthIndex(head[2]) : -1;
    if (!head || !kind || month < 0 || head[4] !== head[2] || Number(head[5]) !== Number(head[3]) - 1) return [];
    const rows = vehicleRows(lines.slice(at + 1));
    const total = rows.find((r) => /^total$/i.test(r.maker));
    const parts = kind.makers.map(([symbol, name]) => ({ symbol, row: rows.find((r) => name.test(r.maker)) }));
    if (!total || parts.some(({ row }) => row && Math.abs((row.value / total.value) * 100 - row.share) > SHARE_ROUNDING)) return [];
    const period = firstOfMonth(2000 + Number(head[3]), month);
    const makers = [...new Set(kind.makers.map(([symbol]) => symbol))].flatMap((symbol) => {
      const own = parts.filter((p) => p.symbol === symbol).map((p) => p.row);
      if (!own.every((r) => r !== undefined)) return [];
      return point(symbol, kind.metric, period, own.reduce((n, r) => n + r.value, 0), own.reduce((n, r) => n + r.yearAgo, 0) || null);
    });
    return [...makers, ...point(INDUSTRY, kind.metric, period, total.value, total.yearAgo)];
  });
}

/** Folds new points into stored ones, a newer report replacing the same month; oldest first. */
export function mergeIndicators(stored: Indicator[], incoming: Indicator[]): Indicator[] {
  const byKey = new Map<string, Indicator>();
  for (const row of [...stored, ...incoming]) {
    const key = `${row.symbol}|${row.metric}`;
    const points = new Map([...(byKey.get(key)?.points ?? []), ...row.points].map((p) => [p[0], p]));
    byKey.set(key, { symbol: row.symbol, metric: row.metric, points: [...points.values()].sort((a, b) => a[0].localeCompare(b[0])) });
  }
  return [...byKey.values()];
}
