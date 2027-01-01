// India's GDP by quarter, prices by item, factory output by industry and the monthly labour force
// survey, from the statistics ministry's API, as four reports for /economy/growth, /inflation,
// /industry and /jobs, and the government's monthly accounts for /economy/government (lib/cga.mts).
// Parsing: supabase/functions/_shared/india-economy.ts and government-accounts.ts; stored by sync-economy.
// A report that cannot be made whole is skipped and the others still go.
//
// Run: node --experimental-strip-types scripts/india-economy.mts [--dry out.json]
// Env: SUPABASE_ANON_KEY, SYNC_SECRET, SYNC_URL (sync-economy).

import { writeFileSync } from "node:fs";
import { growthReport, industryReport, jobsReport, pricesReport, reportRow, type IndiaReports } from "../supabase/functions/_shared/india-economy.ts";
import { accounts } from "./lib/cga.mts";
import { rowsOf, type Row } from "./lib/mospi.mts";

const MONTHS_BACK = 5;
const LARGE = 200;
const dry = process.argv.includes("--dry") ? process.argv[process.argv.indexOf("--dry") + 1] : null;
const today = new Date();
const thisYear = today.getUTCFullYear();
type Month = { year: number; month: number };
const back = ({ year, month }: Month, by: number): Month => { const d = new Date(Date.UTC(year, month - 1 - by, 1)); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 }; };
const monthQuery = (m: Month) => `year=${m.year}&month_code=${m.month}`;
/** The newest month a query has rows for. */
async function newest(path: string): Promise<Month> {
  for (let by = 1; by <= MONTHS_BACK; by++) {
    const month = back({ year: thisYear, month: today.getUTCMonth() + 1 }, by);
    if ((await rowsOf(`${path}&${monthQuery(month)}`, { rows: 10, pages: 1 })).length > 0) return month;
  }
  throw new Error(`nothing published in ${MONTHS_BACK} months: ${path}`);
}

async function growth() {
  const quarterly = (indicator: number, rows = LARGE) => rowsOf(`nas/getNASData?base_year=2022-23&series=Current&frequency_code=2&account_code=1&indicator_code=${indicator}`, { rows });
  return growthReport({
    gdp: await quarterly(5), gdpGrowth: await quarterly(22), gva: await quarterly(1), gvaGrowth: await quarterly(21),
    years: await rowsOf("nas/getNASData?base_year=2022-23&series=Current&frequency_code=1&account_code=1&indicator_code=22"),
    spending: { households: await quarterly(10), investment: await quarterly(9), government: await quarterly(11), exports: await quarterly(14), imports: await quarterly(15) },
  });
}

async function prices() {
  const [cpi, wpi] = ["cpi/getCPIData?base_year=2024&series=Current", "wpi/getWpiRecords?base_year=2022-23"];
  const [month, wholesale] = [await newest(`${cpi}&state_code=1&sector_code=3`), await newest(wpi)];
  const [states, last] = [`${cpi}&division_code=00&sector_code=3`, back(month, 1)];
  const areas: Row[] = [];
  for (const sector of [1, 2]) areas.push(...await rowsOf(`${cpi}&division_code=00&state_code=1&sector_code=${sector}&${monthQuery(month)}`, { pages: 1 }));
  return pricesReport({
    cpi: await rowsOf(`${cpi}&state_code=1&sector_code=3&${monthQuery(month)}`), cpiBefore: await rowsOf(`${cpi}&state_code=1&sector_code=3&${monthQuery(last)}`, { pages: 1 }), areas,
    states: await rowsOf(`${states}&${monthQuery(month)}`), statesBefore: await rowsOf(`${states}&${monthQuery(last)}`),
    wpi: await rowsOf(`${wpi}&${monthQuery(wholesale)}`, { rows: LARGE }), wpiYearAgo: await rowsOf(`${wpi}&${monthQuery(back(wholesale, 12))}`, { rows: LARGE }),
  });
}

async function industry() {
  const rows: Row[] = [];
  for (const year of [thisYear - 2, thisYear - 1, thisYear]) rows.push(...await rowsOf(`iip/getIIPMonthly?base_year=2022-23&year=${year}`, { rows: LARGE }));
  return industryReport(rows);
}

async function jobs() {
  const monthly = async (indicator: number) => [...await rowsOf(`plfs/getData?frequency_code=3&indicator_code=${indicator}&year=${thisYear - 1}`, { rows: LARGE }), ...await rowsOf(`plfs/getData?frequency_code=3&indicator_code=${indicator}&year=${thisYear}`, { rows: LARGE })];
  const states = (year: number) => rowsOf(`plfs/getData?frequency_code=2&indicator_code=3&gender_code=3&sector_code=3&age_code=1&year=${year}`, { rows: LARGE });
  return jobsReport({ unemployment: await monthly(3), taking: await monthly(1), states: [...await states(thisYear - 1), ...await states(thisYear)] });
}

const reports: { key: keyof IndiaReports; data: unknown }[] = [];
const problems: string[] = [];
const collect = { "india-growth": growth, "india-prices": prices, "india-industry": industry, "india-jobs": jobs, "india-accounts": accounts } satisfies Record<keyof IndiaReports, () => Promise<unknown>>;
for (const [key, make] of Object.entries(collect) as [keyof IndiaReports, () => Promise<unknown>][]) {
  try {
    const data = await make();
    if (!reportRow(key, data)) throw new Error("the report is not whole");
    reports.push({ key, data });
  } catch (e) { problems.push(`${key}: ${e instanceof Error ? e.message : e}`); }
}
console.log(JSON.stringify({ made: reports.map((r) => `${r.key} ${(r.data as { period: string }).period}`), problems }));
if (dry) { writeFileSync(dry, JSON.stringify(Object.fromEntries(reports.map((r) => [r.key, r.data])))); process.exit(problems.length > 0 ? 1 : 0); }
if (reports.length > 0) {
  const res = await fetch(process.env.SYNC_URL ?? "https://api.sphpnp.com/functions/v1/sync-economy", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.SUPABASE_ANON_KEY}`, "x-sync-secret": process.env.SYNC_SECRET ?? "" },
    body: JSON.stringify({ dataset: "india-economy", body: JSON.stringify(reports) }),
  });
  console.log(res.status, await res.text());
  if (!res.ok) process.exit(1);
}
if (problems.length > 0) process.exit(1);
