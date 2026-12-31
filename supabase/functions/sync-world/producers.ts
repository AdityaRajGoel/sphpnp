// Oil by country (JODI), US bond auctions (TreasuryDirect) and crops by country (USDA PSD): one
// report each, in the same [name, load] form as the sources in supply.ts.
import { CROPS, cropYears, parseCrop, parseCropsByCountry, PSD_COUNTRIES_URL, psdNames, psdUrl, type CropDef } from "../_shared/crop-countries.ts";
import type { SyncObservation } from "../_shared/observation.ts";
import { jodiUrls, oilByCountry, scanJodi, type OilPoint } from "../_shared/oil-countries.ts";
import { store, type Db, type Outcome } from "../_shared/sync-store.ts";
import { announcedUrl, auctionedUrl, parseAuctions } from "../_shared/us-auctions.ts";
import { marketSources } from "./markets.ts";

const TIMEOUT_MS = 60_000;
/** A year's JODI file took 72 seconds when tried. */
const JODI_TIMEOUT_MS = 150_000;
const DAY_MS = 86_400_000;
const OIL_ASKED_DAYS = 7;
const CROPS_ASKED_DAYS = 7;
/** Under a day, so a daily run is not skipped for arriving a few minutes early. */
const AUCTIONS_ASKED_DAYS = 0.5;
/** A year file with fewer countries than this has been cut short or changed. */
const MIN_COUNTRIES = 40;
/** Named: an unnamed program is turned away by some government sites. */
const NAMED = { "User-Agent": "Mozilla/5.0 (compatible; RajatFinanceBot/1.0; +https://www.sphpnp.com)" };

type Rows = { table: string; key: string; rows: object[] };
type Source = [string, () => Promise<Rows | null>];

async function ask(url: string, headers: Record<string, string> = {}, timeout = TIMEOUT_MS): Promise<Response> {
  const res = await fetch(url, { headers: { ...NAMED, ...headers }, signal: AbortSignal.timeout(timeout) });
  if (!res.ok) { await res.body?.cancel(); throw new Error(`HTTP ${res.status}`); }
  return res;
}

const report = (key: string, data: object, source: string, asOf: string): Rows => ({ table: "market_reports", key: "key", rows: [{ key, data, source, as_of: asOf, fetched_at: new Date().toISOString() }] });

async function askedWithin(db: Db, key: string, days: number): Promise<boolean> {
  const { data, error } = await db.from("market_reports").select("fetched_at").eq("key", key).gte("fetched_at", new Date(Date.now() - days * DAY_MS).toISOString()).limit(1);
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

/** One year's lines, or null when the file is not there under any of its names. */
async function jodiYear(year: number, current: boolean): Promise<OilPoint[] | null> {
  for (const url of jodiUrls(year, current)) {
    const res = await fetch(url, { headers: NAMED, signal: AbortSignal.timeout(JODI_TIMEOUT_MS) });
    if (res.ok) return scanJodi(await res.text());
    await res.body?.cancel();
    if (res.status !== 404) throw new Error(`HTTP ${res.status}`);
  }
  return null;
}

async function oil(): Promise<Rows> {
  const year = new Date().getUTCFullYear();
  // Three years, as many a country's newest month is still last year's, and is set beside the year before that.
  // All at once: one after the other would outlast the call.
  const [older, before, now] = await Promise.all([jodiYear(year - 2, false), jodiYear(year - 1, false), jodiYear(year, true)]);
  if (!older || !before) throw new Error("the JODI year files are missing");
  // Early in January the new year has no file yet.
  const parsed = oilByCountry([...older, ...before, ...(now ?? [])]);
  if (parsed.countries.length < MIN_COUNTRIES) throw new Error(`only ${parsed.countries.length} countries in the JODI files`);
  return report("oil-by-country", parsed, "jodi", `${parsed.month}-01`);
}

async function auctions(): Promise<Rows> {
  const [results, coming] = await Promise.all([auctionedUrl, announcedUrl].map(async (url) => (await ask(url)).json()));
  const parsed = parseAuctions(results, coming, new Date().toISOString().slice(0, 10));
  return report("us-auctions", parsed, "treasurydirect", parsed.results[0].date);
}

/** One crop's seasons together, one crop after another: quick enough, and a refusal stops the run after at most five requests. */
async function crops(key: string): Promise<Rows> {
  // In a header: an address can end up in a log with the key in it.
  const get = async (url: string) => (await ask(url, { "X-Api-Key": key })).json();
  const names = psdNames(await get(PSD_COUNTRIES_URL));
  const years = cropYears(new Date());
  const one = async (crop: CropDef) => {
    return parseCrop(crop, await Promise.all(years.map((year) => get(psdUrl(crop.code, year)))), names);
  };
  const read = [];
  for (const crop of CROPS) read.push(await one(crop));
  const parsed = parseCropsByCountry(read);
  return report("crops-by-country", parsed, "usda-psd", `${parsed.released}-01`);
}

/** The three loaders; `skipped` collects the reason for one that was not tried. */
export function producerSources(db: Db, skipped: string[] = []): Source[] {
  const due = async (key: string, days: number, load: () => Promise<Rows>) => ((await askedWithin(db, key, days)) ? null : await load());
  return [
    ["oil by country", () => due("oil-by-country", OIL_ASKED_DAYS, oil)],
    ["US bond auctions", () => due("us-auctions", AUCTIONS_ASKED_DAYS, auctions)],
    ["crops by country", async () => {
      const key = Deno.env.get("USDA_PSD_API_KEY");
      if (key) return due("crops-by-country", CROPS_ASKED_DAYS, () => crops(key));
      skipped.push("crops by country: USDA_PSD_API_KEY is not set");
      return null;
    }],
  ];
}

/** These and the ones in markets.ts, all at once: each waits on a server of its own, and the oil files alone take over a minute. */
export async function syncProducers(db: Db, observation: SyncObservation): Promise<Outcome & { skipped: string[] }> {
  const skipped: string[] = [];
  const failed: string[] = [];
  let written = 0;
  await Promise.all([...producerSources(db, skipped), ...marketSources(db)].map(async ([name, load]) => {
    try {
      const answer = await load();
      if (!answer) return;
      const errors = await store(db, answer.table, answer.rows, answer.key, observation);
      failed.push(...errors);
      if (errors.length === 0) written += answer.rows.length;
    } catch (err) {
      console.warn(`${name}:`, err instanceof Error ? err.message : String(err));
      failed.push(name);
      observation.recordFailure(name, 1);
    }
  }));
  return { written, failed, skipped, blocked: written === 0 && failed.length > 0 };
}
