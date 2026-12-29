// {"step":"supply"}: the reports behind the oil, farm, Bitcoin, reserves and mandi pages, and the monthly
// sales of Taiwan's companies. Each source
// is asked no more often than it publishes, and one being down costs the others nothing.
import { NETWORK_URLS, parseNetwork } from "../_shared/crypto-reports.ts";
import { farmReportUrls, parseFarmSupply } from "../_shared/farm-supply.ts";
import { unzipFirstFile } from "../_shared/fo-bhavcopy.ts";
import { mandiUrl, parseMandi, parseReserves, RESERVES_LIST_URL, RESERVES_SOURCE, reserveIds, reservesUrl } from "../_shared/india-reports.ts";
import type { SyncObservation } from "../_shared/observation.ts";
import { OIL_URL, parseOilSupply } from "../_shared/oil-supply.ts";
import { allPages, store, type Db, type Outcome } from "../_shared/sync-store.ts";
import { type CompanySales, mergeSales, parseTaiwanSales, salesList, TAIWAN_SALES_FILES } from "../_shared/taiwan-sales.ts";

const TIMEOUT_MS = 60_000;
const DAY_MS = 86_400_000;
/** The oil and farm reports come out once a month. */
const MONTHLY_ASKED_DAYS = 3;
/** The RBI's Friday table is for the Friday before, so the next one is due a fortnight after the last. */
const RESERVES_DUE_DAYS = 14;
/** Two years of weeks, filled in a few runs. */
const RESERVES_WEEKS = 104;
const RESERVES_PER_RUN = 30;
const RESERVES_CATCH_UP = 3;
const RESERVES_PAUSE_MS = 700;
const IST_OFFSET_MS = 5.5 * 3_600_000;
/** rbi.org.in answers an unnamed program with an error page. The US energy agency is the other way round and wants no browser name. */
const NAMED = { "User-Agent": "Mozilla/5.0 (compatible; RajatFinanceBot/1.0; +https://www.sphpnp.com)" };

const SALES_KEY = "monthly-sales:";

type Rows = { table: string; key: string; rows: object[] };

async function ask(url: string, headers: Record<string, string> = {}): Promise<Response> {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) { await res.body?.cancel(); throw new Error(`HTTP ${res.status}`); }
  return res;
}

const report = (key: string, data: object, source: string, asOf: string): Rows => ({ table: "market_reports", key: "key", rows: [{ key, data, source, as_of: asOf, fetched_at: new Date().toISOString() }] });

async function askedWithin(db: Db, key: string, days: number): Promise<boolean> {
  const { data, error } = await db.from("market_reports").select("fetched_at").eq("key", key).gte("fetched_at", new Date(Date.now() - days * DAY_MS).toISOString()).limit(1);
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

async function oil(): Promise<Rows> {
  const parsed = parseOilSupply(await unzipFirstFile(new Uint8Array(await (await ask(OIL_URL)).arrayBuffer())));
  if (!parsed) throw new Error("not the oil file");
  return report("oil-supply", parsed, "eia", `${parsed.month}-01`);
}

async function farm(): Promise<Rows> {
  for (const url of farmReportUrls(new Date())) {
    const res = await fetch(url, { headers: NAMED, signal: AbortSignal.timeout(TIMEOUT_MS) });
    // This month's report may not be out yet. Any other refusal is worth knowing about.
    if (!res.ok) { await res.body?.cancel(); console.warn(`farm supply: ${url} answered HTTP ${res.status}`); continue; }
    const changed = new Date(res.headers.get("last-modified") ?? "");
    const parsed = Number.isNaN(changed.getTime()) ? null : parseFarmSupply(await res.text(), changed.toISOString().slice(0, 10));
    if (parsed) return report("farm-supply", parsed, "usda", parsed.released);
  }
  throw new Error("no report for the last three months");
}

async function network(): Promise<Rows> {
  const answers: Record<string, unknown> = {};
  for (const [name, url] of Object.entries(NETWORK_URLS)) answers[name] = await (await ask(url)).json();
  const today = new Date();
  const parsed = parseNetwork(answers as Parameters<typeof parseNetwork>[0], today);
  if (!parsed) throw new Error("the network's figures are incomplete");
  return report("bitcoin-network", parsed, "mempool.space", today.toISOString().slice(0, 10));
}

async function mandi(): Promise<Rows> {
  const today = new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10);
  const stamp = new Date().toISOString();
  return { table: "mandi_prices", key: "crop,price_date", rows: parseMandi(await (await ask(mandiUrl(today), NAMED)).json()).map((r) => ({ ...r, fetched_at: stamp })) };
}

/** Our Taiwanese companies' newest monthly sales, each with the months already held, and the list of them all. */
async function taiwanSales(db: Db): Promise<Rows> {
  const [companies, stored] = await Promise.all([
    allPages<{ symbol: string; name: string; slug: string }>((from, to) => db.from("world_stocks").select("symbol,name,slug").eq("market", "taiwan").order("symbol").range(from, to)),
    allPages<{ key: string; data: CompanySales }>((from, to) => db.from("market_reports").select("key,data").like("key", `${SALES_KEY}%`).order("key").range(from, to)),
  ]);
  const held = new Map(stored.map((r) => [r.key.slice(SALES_KEY.length), r.data]));
  const fresh = new Map<string, CompanySales>();
  for (const { suffix, url } of TAIWAN_SALES_FILES) {
    const read = parseTaiwanSales(await (await ask(url, NAMED)).text());
    if (read.length === 0) throw new Error(`${url} is not the sales file`);
    for (const { code, ...data } of read) fresh.set(code + suffix, data);
  }
  const ours = companies.flatMap(({ symbol, name, slug }) => { const data = fresh.get(symbol); return data ? [{ symbol, name, slug, data: mergeSales(held.get(symbol) ?? null, data) }] : []; });
  const list = salesList(ours);
  const rows = [...ours.map(({ symbol, data }) => report(`${SALES_KEY}${symbol}`, data, "sfb-taiwan", data.months[0].month)), ...(list ? [report("taiwan-sales", list, "sfb-taiwan", list.month)] : [])];
  return { table: "market_reports", key: "key", rows: rows.flatMap((r) => r.rows) };
}

/** The weeks still missing, or null when the newest one is not due yet. */
async function reserves(db: Db): Promise<Rows | null> {
  const { data, count, error } = await db.from("macro_monthly").select("period", { count: "exact" }).eq("source", RESERVES_SOURCE).eq("series", "RBIFX:TOTAL").order("period", { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  const held = count ?? 0;
  const newest = (data as { period: string }[] | null)?.[0]?.period;
  if (held >= RESERVES_WEEKS && newest && Date.now() - Date.parse(newest) < RESERVES_DUE_DAYS * DAY_MS) return null;
  const ids = reserveIds(await (await ask(RESERVES_LIST_URL, NAMED)).text());
  if (ids.length === 0) throw new Error("the list has no weekly tables");
  // The list is newest first, a table a week, so what is held covers its start. Three at a time after that, in case a run or two was missed.
  const wanted = held >= RESERVES_WEEKS ? ids.slice(0, RESERVES_CATCH_UP) : [...new Set([ids[0], ...ids.slice(held, held + RESERVES_PER_RUN)])];
  const stamp = new Date().toISOString();
  const rows: object[] = [];
  for (const id of wanted) {
    const week = parseReserves(await (await ask(reservesUrl(id), NAMED)).text());
    rows.push(...week.map((r) => ({ ...r, source: RESERVES_SOURCE, fetched_at: stamp })));
    await new Promise((resolve) => setTimeout(resolve, RESERVES_PAUSE_MS));
  }
  return { table: "macro_monthly", key: "series,period,source", rows };
}

export async function syncSupply(db: Db, observation: SyncObservation): Promise<Outcome> {
  const failed: string[] = [];
  let written = 0;
  const sources: [string, () => Promise<Rows | null>][] = [
    ["oil supply", async () => ((await askedWithin(db, "oil-supply", MONTHLY_ASKED_DAYS)) ? null : await oil())],
    ["farm supply", async () => ((await askedWithin(db, "farm-supply", MONTHLY_ASKED_DAYS)) ? null : await farm())],
    ["bitcoin network", network],
    ["mandi prices", mandi],
    ["Taiwan's monthly sales", () => taiwanSales(db)],
    ["foreign exchange reserves", () => reserves(db)],
  ];
  for (const [name, load] of sources) {
    try {
      const answer = await load();
      if (!answer) continue;
      if (answer.rows.length === 0) throw new Error("no figures in the answer");
      const errors = await store(db, answer.table, answer.rows, answer.key, observation);
      failed.push(...errors);
      if (errors.length === 0) written += answer.rows.length;
    } catch (err) {
      console.warn(`${name}:`, err instanceof Error ? err.message : String(err));
      failed.push(name);
      observation.recordFailure(name, 1);
    }
  }
  return { written, failed, blocked: written === 0 };
}
