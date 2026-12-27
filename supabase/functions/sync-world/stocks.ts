// {"step":"stocks"}: every sizeable listed company outside India into world_stocks. One request a
// market and sector, about 320 in 40 seconds from the VPS on 28 Dec 2026.
import { CURRENCIES } from "../_shared/currency-list.ts";
import { liveRates } from "../_shared/market-board.ts";
import { INSTRUMENTS, RESERVED_SLUGS, marketBySlug, type Instrument } from "../_shared/market-catalog.ts";
import type { SyncObservation } from "../_shared/observation.ts";
import type { Facts } from "../_shared/world-company.ts";
import { fxSymbol } from "../_shared/world-markets.ts";
import { SECTOR_OF, STOCK_SOURCES, WORLD_SECTORS, isInSession, isTooFew, listQuotes, listRequest, parseListings, standIns, stockRows, type Known, type Listing, type ParseWith, type StockRow } from "../_shared/world-stocks.ts";
import { getYahooCrumb } from "../_shared/yahoo.ts";
import { chunks, fetchCharts, YAHOO_UA } from "../_shared/yahoo-batch.ts";
import { allPages, store, type Db, type Outcome } from "../_shared/sync-store.ts";

const TABLE = "world_stocks";
const LISTS_AT_ONCE = 4;
const PAUSE_MS = 150;
const TIMEOUT_MS = 15_000;
/** This many refusals is Yahoo turning us away, not a hiccup. */
const MAX_REFUSALS = 12;
const RETRY_AFTER_MS = 4_000;
const QUOTES_PER_CALL = 50;
/** The most companies one run may drop: this share, or this many while the table is small. */
export const MAX_DROP_SHARE = 0.1;
export const MIN_DROP = 25;

type Session = { crumb: string; cookie: string };
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The companies in world_stocks that have no place in the catalog, as instruments, largest first. */
export async function listedCompanies(db: Db): Promise<Instrument[]> {
  const rows = await allPages<{ symbol: string; market: string; slug: string; name: string; currency: string }>((from, to) =>
    db.from(TABLE).select("symbol,market,slug,name,currency").order("cap_usd", { ascending: false }).order("symbol").range(from, to));
  const picked = new Set(INSTRUMENTS.map((i) => i.item.symbol));
  return rows.flatMap((r) => {
    const market = marketBySlug(r.market);
    return market && !picked.has(r.symbol) ? [{ item: { symbol: r.symbol, name: r.name }, market, slug: r.slug }] : [];
  });
}

async function fetchList(market: string, yahooSector: string, { crumb, cookie }: Session): Promise<unknown[]> {
  const res = await fetch(`https://query1.finance.yahoo.com/v1/finance/screener?crumb=${encodeURIComponent(crumb)}&lang=en-US&region=US&formatted=false`, {
    method: "POST", headers: { "User-Agent": YAHOO_UA, Cookie: cookie, "Content-Type": "application/json" },
    body: JSON.stringify(listRequest(market, yahooSector)), signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) { await res.body?.cancel(); throw new Error(`HTTP ${res.status}`); }
  const quotes = listQuotes(await res.json());
  if (!quotes) throw new Error("no list in the answer");
  return quotes;
}

/** Hand-picked companies the ranked lists left out: the whole of the UAE, and a few quoted without a market value. */
async function fetchMissing(symbols: string[], { crumb, cookie }: Session, using: ParseWith): Promise<{ listings: Listing[]; open: string[] }> {
  const bySymbol = new Map(INSTRUMENTS.map((i) => [i.item.symbol, i]));
  const listings: Listing[] = [];
  const open: string[] = [];
  for (const batch of chunks(symbols, QUOTES_PER_CALL)) {
    const url = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(batch.join(","))}&crumb=${encodeURIComponent(crumb)}`;
    const res = await fetch(url, { headers: { "User-Agent": YAHOO_UA, Cookie: cookie }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) { await res.body?.cancel(); continue; }
    const quotes = ((await res.json()) as { quoteResponse?: { result?: { symbol?: string }[] } })?.quoteResponse?.result ?? [];
    for (const q of quotes) {
      const instrument = bySymbol.get(q.symbol ?? "");
      if (!instrument?.item.sector) continue;
      listings.push(...parseListings([q], instrument.market.slug, SECTOR_OF[instrument.item.sector], using));
      if (isInSession([q])) open.push(instrument.market.slug);
    }
  }
  return { listings, open };
}

type Job = { market: string; sector: (typeof WORLD_SECTORS)[number] };
type Lists = { listings: Listing[]; open: Set<string>; failed: Map<Job, string> };

/** Every market and sector, those that failed once more at the end. Stops early when Yahoo is turning us away. */
async function fetchLists(jobs: Job[], ask: (job: Job) => Promise<{ listings: Listing[]; open: boolean }>): Promise<Lists> {
  const listings: Listing[] = [];
  const open = new Set<string>();
  const run = async (list: Job[]): Promise<Map<Job, string>> => {
    const failed = new Map<Job, string>();
    for (const group of chunks(list, LISTS_AT_ONCE)) {
      await Promise.all(group.map(async (job) => {
        try {
          const answer = await ask(job);
          listings.push(...answer.listings);
          if (answer.open) open.add(job.market);
        } catch (err) {
          failed.set(job, `${job.market} ${job.sector.slug}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }));
      if (failed.size > MAX_REFUSALS) return failed;
      await pause(PAUSE_MS);
    }
    return failed;
  };
  const first = await run(jobs);
  if (first.size === 0 || first.size > MAX_REFUSALS) return { listings, open, failed: first };
  await pause(RETRY_AFTER_MS);
  return { listings, open, failed: await run([...first.keys()]) };
}

export async function syncStocks(db: Db, observation: SyncObservation): Promise<Outcome> {
  const session = await getYahooCrumb();
  if (!session) return { written: 0, failed: ["Yahoo gave no session"], blocked: true };
  const rates = liveRates(await fetchCharts(CURRENCIES.map((c) => fxSymbol(c.code)).filter((s): s is string => s !== null), "1d"));
  const perUsd = new Map(Object.entries(rates).map(([code, rate]) => [code, rate.per_usd]));
  if (!perUsd.has("INR")) return { written: 0, failed: ["the rupee rate did not answer"], blocked: true };

  const stored = await allPages<{ symbol: string; facts: Facts }>((from, to) => db.from("world_instruments").select("symbol,facts").not("facts", "is", null).order("symbol").range(from, to));
  const facts = new Map(stored.map((r) => [r.symbol, r.facts]));
  const using: ParseWith = { perUsd, caps: new Map(stored.flatMap((r): [string, number][] => (r.facts.cap_usd ? [[r.symbol, r.facts.cap_usd]] : []))) };
  const held = await allPages<StockRow>((from, to) => db.from(TABLE).select("*").order("symbol").range(from, to));
  const heldIn = (market: string, sector?: string) => held.filter((r) => r.market === market && (!sector || r.sector === sector));

  const markets = Object.entries(STOCK_SOURCES);
  const unpriced = markets.filter(([, s]) => s.currency !== "USD" && !perUsd.has(s.currency)).map(([market]) => market);
  const jobs = markets.filter(([market]) => !unpriced.includes(market)).flatMap(([market]) => WORLD_SECTORS.map((sector): Job => ({ market, sector })));
  const { listings, open, failed } = await fetchLists(jobs, async ({ market, sector }) => {
    const quotes = await fetchList(market, sector.yahoo, session);
    const found = parseListings(quotes, market, sector.slug, using);
    const before = heldIn(market, sector.slug).length;
    if (isTooFew(found.length, before)) throw new Error(`${found.length} companies where we hold ${before}`);
    return { listings: found, open: isInSession(quotes) };
  });
  if (failed.size > MAX_REFUSALS) return { written: 0, failed: [...failed.values()], blocked: true };

  const known = new Map<string, Known>(INSTRUMENTS.filter((i) => i.item.sector).map((i) => [i.item.symbol, { name: i.item.name, slug: i.slug, market: i.market.slug }]));
  const seen = new Set(listings.map((l) => l.symbol));
  const missing = await fetchMissing([...known.keys()].filter((s) => !seen.has(s)), session, using);

  // A market with a sector missing would be ranked wrongly and lose that sector's companies, so it keeps the rows it has.
  const refused = new Set([...unpriced, ...[...failed.keys()].map((job) => job.market)]);
  // So does one that is trading now: its day is not over, and a later run of the three finds it closed.
  const trading = new Set([...open, ...missing.open].filter((market) => heldIn(market).length > 0));
  const isKept = (market: string) => refused.has(market) || trading.has(market);
  const all = [...listings, ...missing.listings].filter((l) => !refused.has(l.market));
  const addresses = new Map(held.map((r) => [r.symbol, r.slug]));
  // With a list missing, a newcomer elsewhere may only be a copy of a company on it, and one that seems to have left may be
  // quoted in the currency without a rate: both wait for the next full run.
  const isSure = (r: StockRow) => refused.size === 0 || addresses.has(r.symbol) || heldIn(r.market).length === 0;
  const rows = stockRows([...all, ...standIns(held.filter((r) => refused.has(r.market)))], known, facts, RESERVED_SLUGS, addresses).filter((r) => !isKept(r.market) && isSure(r));

  const now = new Set(rows.map((r) => r.symbol));
  const gone = refused.size > 0 ? [] : held.filter((r) => !now.has(r.symbol) && !isKept(r.market) && !known.has(r.symbol)).map((r) => r.symbol);
  const stamp = new Date().toISOString();
  const errors = [...await dropGone(db, gone, held.length), ...await store(db, TABLE, rows.map((r) => ({ ...r, updated_at: stamp })), "symbol", observation)];
  return { written: rows.length, failed: [...errors, ...unpriced.map((m) => `${m}: no exchange rate`), ...failed.values()], blocked: errors.length > 0 || rows.length === 0 };
}

/** Rows of companies that have left the lists go first, so that a successor can have the address. */
async function dropGone(db: Db, gone: string[], held: number): Promise<string[]> {
  // Losing a tenth of the companies overnight is a fault at the source, not a wave of delistings.
  if (gone.length > Math.max(MIN_DROP, held * MAX_DROP_SHARE)) return [`refusing to drop ${gone.length} of ${held} companies`];
  const errors: string[] = [];
  for (const batch of chunks(gone, 100)) {
    const { error } = await db.from(TABLE).delete().in("symbol", batch);
    if (error) errors.push(`${TABLE} delete: ${error.message}`);
  }
  return errors;
}
