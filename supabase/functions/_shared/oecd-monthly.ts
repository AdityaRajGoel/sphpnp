/**
 * The OECD's monthly inflation, unemployment and leading indicator, and its
 * quarterly house prices, as rows of macro_monthly. Pure parsing;
 * sync-world/monthly.ts does the network.
 */

export const OECD_MONTHLY = { CPI: "OECDCPI", UNE_LF_M: "OECDUNE", LI: "OECDCLI", HPI: "OECDHPI", RHP: "OECDRHP" } as const;
export type MonthlyRow = { series: string; period: string; value: number; change_pct: number | null };

/** The euro area under our code for it. The OECD's older inflation set still calls it EA20. */
const EURO_AREAS = ["EA", "EA20"];
const YEARS = 10;
const MONTHS_CURRENT = 6;
/** Months the two inflation sets must share, and the most they may differ there, in points, to be joined. */
const MIN_OVERLAP = 12;
const MAX_GAP = 0.2;

/** Inflation and unemployment are not asked for India: MoSPI's inflation is shown, and the OECD has no Indian jobs figure. */
export function monthlyUrls(countries: string[], year: number) {
  const areas = (list: string[]) => list.flatMap((c) => (c === "EMU" ? EURO_AREAS : [c])).join("+");
  const all = areas(countries);
  const abroad = areas(countries.filter((c) => c !== "IND"));
  const url = (flow: string, key: string, since: string) =>
    `https://sdmx.oecd.org/public/rest/data/${flow}/${key}?startPeriod=${since}&dimensionAtObservation=AllDimensions&format=csvfile`;
  const since = `${year - YEARS}-01`;
  const prices = `${abroad}.M.N.CPI.PA._T.N.GY`;
  return {
    cpiNew: url("OECD.SDD.TPS,DSD_PRICES_COICOP2018@DF_PRICES_C2018_ALL,1.0", prices, since),
    cpiOld: url("OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,1.0", prices, since),
    unemployment: url("OECD.SDD.TPS,DSD_LFS@DF_IALFS_UNE_M,1.0", `${abroad}..._Z.Y._T.Y_GE15..M`, since),
    leading: url("OECD.SDD.STES,DSD_STES@DF_CLI,", `${all}.M.LI...AA...H`, since),
    // A year further back, for the first year's change on a year earlier.
    house: url("OECD.ECO.MPD,DSD_AN_HOUSE_PRICES@DF_HOUSE_PRICES,1.0", `${all}.Q.HPI+RHP.`, `${year - YEARS - 1}-Q1`),
  };
}

/** "2026-11" or "2026-Q3" as the first day of the month or quarter; null for anything else. */
function periodDate(text: string): string | null {
  const quarter = /^(\d{4})-Q([1-4])$/.exec(text);
  if (quarter) return `${quarter[1]}-${String(Number(quarter[2]) * 3 - 2).padStart(2, "0")}-01`;
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(text) ? `${text}-01` : null;
}

const bySeriesThenPeriod = (a: MonthlyRow, b: MonthlyRow) => a.series.localeCompare(b.series) || a.period.localeCompare(b.period);

/** One row per series and period, in order. Countries not asked for are left out, as is the harmonised (HICP) inflation. */
export function parseMonthly(csv: string, countries: string[]): MonthlyRow[] {
  const [head = "", ...lines] = csv.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const columns = head.split(",");
  const [area, measure, period, value, method] = ["REF_AREA", "MEASURE", "TIME_PERIOD", "OBS_VALUE", "METHODOLOGY"].map((n) => columns.indexOf(n));
  if ([area, measure, period, value].some((i) => i < 0)) return [];
  const wanted = new Set(countries);
  const found = new Map<string, MonthlyRow>();
  for (const line of lines) {
    const cells = line.split(",");
    const name = OECD_MONTHLY[cells[measure] as keyof typeof OECD_MONTHLY];
    const code = EURO_AREAS.includes(cells[area]) ? "EMU" : cells[area];
    const date = periodDate(cells[period] ?? "");
    const figure = Number(cells[value]);
    if (!name || !wanted.has(code) || !date || !cells[value]?.trim() || !Number.isFinite(figure)) continue;
    if (cells[measure] === "CPI" && method >= 0 && cells[method] !== "N") continue;
    found.set(`${name}:${code} ${date}`, { series: `${name}:${code}`, period: date, value: Number(figure.toFixed(3)), change_pct: null });
  }
  return [...found.values()].sort(bySeriesThenPeriod);
}

/** House price indexes, each quarter with its change on the same quarter a year earlier. */
export function parseHouse(csv: string, countries: string[]): MonthlyRow[] {
  const rows = parseMonthly(csv, countries);
  const values = new Map(rows.map((r) => [`${r.series} ${r.period}`, r.value]));
  return rows.map((r) => {
    const before = values.get(`${r.series} ${Number(r.period.slice(0, 4)) - 1}${r.period.slice(4)}`);
    return before ? { ...r, change_pct: Number(((r.value / before - 1) * 100).toFixed(3)) } : r;
  });
}

const monthNumber = (period: string): number => Number(period.slice(0, 4)) * 12 + Number(period.slice(5, 7));
const lastPeriod = (rows: MonthlyRow[]): string => rows.at(-1)?.period ?? "";

/** The set that runs later, with the earlier months of the other where the two agree. */
function joinSeries(candidates: MonthlyRow[][]): MonthlyRow[] {
  const [main, other = []] = [...candidates].sort((a, b) => lastPeriod(b).localeCompare(lastPeriod(a)));
  const held = new Map(main.map((r) => [r.period, r.value]));
  const shared = other.filter((r) => held.has(r.period)).slice(0, MIN_OVERLAP);
  const agrees = shared.length === MIN_OVERLAP && shared.every((r) => Math.abs(r.value - held.get(r.period)!) <= MAX_GAP);
  return agrees ? [...other.filter((r) => r.period < main[0].period), ...main] : main;
}

/**
 * Inflation from the OECD's two sets, newest first in preference. A country more
 * than six months behind is not stored: should one set not answer, the other's
 * old figures for that country must not be written over the newer ones held.
 */
export function joinCpi(answers: MonthlyRow[][]): MonthlyRow[] {
  const series = [...new Set(answers.flat().map((r) => r.series))].sort();
  const joined = series.map((name) => joinSeries(answers.map((rows) => rows.filter((r) => r.series === name)).filter((rows) => rows.length > 0)));
  const newest = Math.max(0, ...joined.map((rows) => monthNumber(lastPeriod(rows))));
  return joined.filter((rows) => newest - monthNumber(lastPeriod(rows)) <= MONTHS_CURRENT).flat();
}
