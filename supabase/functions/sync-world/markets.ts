// Offshore rupee forwards (DTCC) and coin futures and options (Deribit): loaders for {"step":"producers"}.
import { COINS, deribitUrl, parseDerivatives, type Coin } from "../_shared/crypto-derivatives.ts";
import { DTCC_LIST_URL, parseDeals, pickFile, withDay, type RupeeOffshore, type Spot } from "../_shared/rupee-offshore.ts";
import type { Db } from "../_shared/sync-store.ts";
import { unzipFirstFile } from "../_shared/unzip.ts";

type Rows = { table: string; key: string; rows: object[] };

const TIMEOUT_MS = 60_000;

async function ask(url: string): Promise<Response> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) { await res.body?.cancel(); throw new Error(`HTTP ${res.status}`); }
  return res;
}

const report = (key: string, data: object, source: string, asOf: string): Rows => ({ table: "market_reports", key: "key", rows: [{ key, data, source, as_of: asOf, fetched_at: new Date().toISOString() }] });

async function stored<T>(db: Db, key: string): Promise<{ data: T; fetched_at: string } | null> {
  const { data, error } = await db.from("market_reports").select("data,fetched_at").eq("key", key).limit(1);
  if (error) throw new Error(error.message);
  return (data as { data: T; fetched_at: string }[] | null)?.[0] ?? null;
}

/** The dollar's reference rate of that very day, if it has been collected. */
async function spotOn(db: Db, date: string): Promise<Spot | null> {
  const { data, error } = await db.from("rbi_reference_rates").select("rate,per_units").eq("currency", "USD").eq("rate_date", date).limit(1);
  if (error) throw new Error(error.message);
  const row = (data as { rate: number; per_units: number }[] | null)?.[0];
  const rate = row ? Number(row.rate) / Number(row.per_units) : NaN;
  return rate > 0 ? { rate, date } : null;
}

async function rupeeOffshore(db: Db): Promise<Rows | null> {
  const file = pickFile(await (await ask(DTCC_LIST_URL)).json());
  const held = (await stored<RupeeOffshore>(db, "rupee-offshore"))?.data ?? null;
  if (held && held.date > file.date) return null;
  const spot = await spotOn(db, file.date);
  if (held?.date === file.date) {
    // The reference rate can arrive after the file: add it without reading the file again.
    return !held.spot && spot ? report("rupee-offshore", { ...held, spot }, "dtcc", held.date) : null;
  }
  const day = parseDeals(await unzipFirstFile(new Uint8Array(await (await ask(file.url)).arrayBuffer())), file.date);
  return report("rupee-offshore", { ...day, spot, history: withDay(held?.history ?? [], day) }, "dtcc", day.date);
}

async function derivatives(coin: Coin): Promise<Rows> {
  const [futures, options] = [await (await ask(deribitUrl(coin, "future"))).json(), await (await ask(deribitUrl(coin, "option"))).json()];
  const parsed = parseDerivatives(coin, futures, options, new Date());
  return report(`crypto-derivatives:${coin}`, parsed, "deribit", parsed.at.slice(0, 10));
}

/** A load answers null when there is nothing new to store. */
export function marketSources(db: Db): [string, () => Promise<Rows | null>][] {
  return [
    ["rupee forwards abroad", () => rupeeOffshore(db)],
    ...COINS.map((coin): [string, () => Promise<Rows>] => [`${coin} futures and options`, () => derivatives(coin)]),
  ];
}
