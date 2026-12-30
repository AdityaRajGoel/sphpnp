// The OECD's monthly inflation, unemployment and leading indicator, and quarterly house prices, into macro_monthly.
import { WORLD_BANK_COUNTRIES } from "../_shared/market-catalog.ts";
import type { SyncObservation } from "../_shared/observation.ts";
import { joinCpi, monthlyUrls, parseHouse, parseMonthly, type MonthlyRow } from "../_shared/oecd-monthly.ts";
import { store, type Db, type Outcome } from "../_shared/sync-store.ts";

const TIMEOUT_MS = 45_000;
const COUNTRIES = ["IND", ...WORLD_BANK_COUNTRIES];

async function read(url: string): Promise<string> {
  // The OECD's server answers 500 to the runtime's default "Accept-Language: *".
  const res = await fetch(url, { headers: { "Accept-Language": "en" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) { await res.body?.cancel(); throw new Error(`HTTP ${res.status}`); }
  return await res.text();
}

export async function syncMonthly(db: Db, observation: SyncObservation): Promise<Outcome> {
  const urls = monthlyUrls(COUNTRIES, new Date().getUTCFullYear());
  const failed: string[] = [];
  let written = 0;
  const miss = (name: string, reason: string) => {
    console.warn(`${name}:`, reason);
    failed.push(name);
    observation.recordFailure(name, 1);
  };
  const load = async (name: string, url: string, parse: typeof parseMonthly): Promise<MonthlyRow[]> => {
    try {
      const rows = parse(await read(url), COUNTRIES);
      if (rows.length === 0) throw new Error("no figures in the answer");
      return rows;
    } catch (err) {
      miss(name, err instanceof Error ? err.message : String(err));
      return [];
    }
  };
  const keep = async (rows: MonthlyRow[]) => {
    const stamp = new Date().toISOString();
    const errors = await store(db, "macro_monthly", rows.map((r) => ({ ...r, source: "oecd", fetched_at: stamp })), "series,period,source", observation);
    failed.push(...errors);
    if (errors.length === 0) written += rows.length;
  };

  // The two inflation sets are stored together, as one fills in what the other lacks.
  await keep(joinCpi([
    await load("OECD inflation (2018 basket)", urls.cpiNew, parseMonthly),
    await load("OECD inflation", urls.cpiOld, parseMonthly),
  ]));
  await keep(await load("OECD unemployment", urls.unemployment, parseMonthly));
  await keep(await load("OECD leading indicator", urls.leading, parseMonthly));
  await keep(await load("OECD house prices", urls.house, parseHouse));
  return { written, failed, blocked: written === 0 };
}
