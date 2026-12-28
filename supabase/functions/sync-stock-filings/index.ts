// Deeper facts from companies' own exchange filings, for every NSE company: business
// segments, the board and investor complaints, related-party deals, sustainability figures
// and shareholder votes, and what companies announce (orders, deals, new plants). Tables:
// stock_filings and company_event_filings (the queues), stock_filing_facts, company_events.
//
//   {"dataset":"list","days":5}    list new filings for the whole market (a few calls)
//   {"dataset":"votes","days":10}  shareholder votes filed in the last days (one call a week)
//   {"dataset":"links"}            which companies deal with each other, from the stored deals (no NSE calls)
//   {"dataset":"directors"}        one record per director with every board they sit on (no NSE calls)
//   {"dataset":"events","days":4}  list new announcements: orders won, deals, agreements, new capacity
//   {"dataset":"events","days":30,"back":60,"old":true}  the 30 days ending 60 days ago
//   {"dataset":"events","history":true}  the three weeks before the oldest one held, until a year is in
//   {}                             read the next filings in the queue, then the next announcements;
//                                  "wrapped" once both are empty
//   {"limit":20}                   the same, stopping after that many of each
//
// NSE's lists cover the whole market, so nothing is asked stock by stock and a night's
// reading is only what is new. A refusal (403 or 429) ends the run without counting against
// the filing. Protected by SYNC_SECRET.
import { createClient } from "npm:@supabase/supabase-js@2";
import { parseGovernance } from "../_shared/filing-governance.ts";
import { parseFilingPage, parseSustainabilityList, type FilingKind, type ListedFiling } from "../_shared/filing-registry.ts";
import { parseRelatedParties } from "../_shared/filing-related-parties.ts";
import { parseSegments } from "../_shared/filing-segments.ts";
import { parseSustainability } from "../_shared/filing-sustainability.ts";
import { parseVotes } from "../_shared/filing-votes.ts";
import { fetchNseJsonText, NSE_HEADERS, sleep } from "../_shared/nse.ts";
import { syncDirectors } from "./directors.ts";
import { olderWindow } from "../_shared/event-coverage.ts";
import { listEvents, readEvents } from "./events.ts";
import { syncLinks } from "./links.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const RUN_BUDGET_MS = 125_000;
const LIST_PAGE = 1000;
const MAX_LIST_DAYS = 600;
const MAX_VOTE_DAYS = 400;
const MAX_EVENT_DAYS = 62;
/** A fortnight of the September meeting season is 12 MB of JSON; a week at a time keeps the worker small. */
const VOTE_WINDOW_DAYS = 7;
const READ_LIMIT = 200;
const LIST_DELAY_MS = 1_200;
const ARCHIVE_DELAY_MS = 350;
const DAY_MS = 86_400_000;
const IST_MS = 5.5 * 3_600_000;

type Client = ReturnType<typeof createClient>;
type Queued = ListedFiling & { take_segments: boolean };
type FactKind = "segments" | "governance" | "related_parties" | "sustainability" | "votes";
type FactRow = { symbol: string; kind: FactKind; period_end: string; basis: string | null; data: unknown; source_url: string | null; filed_at: string | null; fetched_at: string };

class Refused extends Error {}

const istDay = (ms: number): string => new Date(ms + IST_MS).toISOString().slice(0, 10);
const nseDay = (ms: number): string => istDay(ms).split("-").reverse().join("-");
const clamp = (value: unknown, fallback: number, max: number): number => Math.min(Math.max(Math.floor(Number(value) || fallback), 1), max);
const nseJson = async (path: string): Promise<unknown> => JSON.parse(await fetchNseJsonText(`https://www.nseindia.in/api/${path}`));

async function storeListed(supabase: Client, filings: ListedFiling[]): Promise<number> {
  const rows = [...new Map(filings.map((f) => [f.xbrl_url, f])).values()];
  if (rows.length === 0) return 0;
  // Existing rows are left alone: they know whether they were read.
  const { error, count } = await supabase.from("stock_filings").upsert(rows, { onConflict: "xbrl_url", ignoreDuplicates: true, count: "exact" });
  if (error) throw new Error(`stock_filings: ${error.message}`);
  return count ?? 0;
}

async function listFilings(supabase: Client, days: number, started: number) {
  const window = `from_date=${nseDay(started - days * DAY_MS)}&to_date=${nseDay(started)}`;
  let listed = 0, added = 0, total = 0, complete = false;
  for (let page = 1; Date.now() - started < RUN_BUDGET_MS; page++) {
    const result = parseFilingPage(await nseJson(`integrated-filing-results?index=equities&${window}&page=${page}&size=${LIST_PAGE}`));
    listed += result.rows;
    total = Math.max(total, result.total);
    added += await storeListed(supabase, result.filings);
    if (result.rows < LIST_PAGE) { complete = true; break; }
    await sleep(LIST_DELAY_MS);
  }
  await sleep(LIST_DELAY_MS);
  const reports = parseSustainabilityList(await nseJson("corporate-bussiness-sustainabilitiy?index=equities"));
  added += await storeListed(supabase, reports);
  // Any window of a few days has filings, and the report list always has a year's: none is a changed feed.
  return { ok: complete && reports.length > 0, listed, total, sustainability: reports.length, added };
}

async function storeFacts(supabase: Client, rows: FactRow[]): Promise<void> {
  if (rows.length === 0) return;
  const { error } = await supabase.from("stock_filing_facts").upsert(rows, { onConflict: "symbol,kind,period_end" });
  if (error) throw new Error(`stock_filing_facts: ${error.message}`);
}

async function syncVotes(supabase: Client, days: number, started: number) {
  let meetings = 0, left = days;
  // Oldest week first, so a correction filed later overwrites what it corrects.
  while (left > 0 && Date.now() - started < RUN_BUDGET_MS) {
    const to = Math.max(left - VOTE_WINDOW_DAYS, 0);
    const votes = parseVotes(await nseJson(`corporate-voting-results?index=equities&from_date=${nseDay(started - left * DAY_MS)}&to_date=${nseDay(started - to * DAY_MS)}`), istDay(started));
    await storeFacts(supabase, votes.map(({ symbol, ...vote }) => ({
      symbol, kind: "votes", period_end: vote.date, basis: null, data: vote, source_url: vote.url, filed_at: null, fetched_at: new Date().toISOString(),
    })));
    meetings += votes.length;
    left = to;
    await sleep(LIST_DELAY_MS);
  }
  return { ok: left === 0, meetings, days_left: left };
}

/** What a filing's document holds. A company with one line of business has no segments: that is an answer, not a failure. */
function factsOf(filing: Queued, xml: string): { kind: FactKind; data: unknown }[] {
  const readers: Record<FilingKind, () => { kind: FactKind; data: unknown }[]> = {
    financials: () => [
      { kind: "segments", data: filing.take_segments ? parseSegments(xml) : null },
      { kind: "related_parties", data: filing.basis === "standalone" ? parseRelatedParties(xml) : null },
    ],
    governance: () => [{ kind: "governance", data: parseGovernance(xml) }],
    sustainability: () => [{ kind: "sustainability", data: parseSustainability(xml) }],
  };
  return readers[filing.kind]().filter((f) => f.data !== null);
}

async function readDocument(url: string): Promise<string> {
  const res = await fetch(url, { headers: NSE_HEADERS, signal: AbortSignal.timeout(30_000) });
  if (res.ok) return await res.text();
  await res.body?.cancel();
  if (res.status === 403 || res.status === 429) throw new Refused(`NSE HTTP ${res.status}`);
  throw new Error(`HTTP ${res.status}`);
}

const eventIo = { nseJson, readDocument, isRefusal: (err: unknown) => err instanceof Refused };

async function readQueue(supabase: Client, limit: number, started: number) {
  const { data, error } = await supabase.rpc("next_stock_filings", { p_limit: limit });
  if (error) throw new Error(`next_stock_filings: ${error.message}`);
  const queue = (data ?? []) as Queued[];
  const failures: { symbol: string; kind: string; reason: string }[] = [];
  const stored: Partial<Record<FactKind, number>> = {};
  let read = 0;
  let refused: string | null = null;
  for (const filing of queue) {
    if (Date.now() - started > RUN_BUDGET_MS) break;
    const now = new Date().toISOString();
    try {
      const facts = factsOf(filing, await readDocument(filing.xbrl_url));
      await storeFacts(supabase, facts.map((f) => ({
        symbol: filing.symbol, kind: f.kind, period_end: filing.period_end, basis: filing.basis,
        data: f.data, source_url: filing.xbrl_url, filed_at: filing.filed_at, fetched_at: now,
      })));
      for (const f of facts) stored[f.kind] = (stored[f.kind] ?? 0) + 1;
      const { error: markError } = await supabase.from("stock_filings").update({ read_at: now }).eq("xbrl_url", filing.xbrl_url);
      if (markError) throw new Error(`mark read: ${markError.message}`);
      read++;
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      if (err instanceof Refused) { refused = reason; break; }
      failures.push({ symbol: filing.symbol, kind: filing.kind, reason });
      const { data: row } = await supabase.from("stock_filings").select("attempts").eq("xbrl_url", filing.xbrl_url).maybeSingle();
      await supabase.from("stock_filings").update({ attempts: Number(row?.attempts ?? 0) + 1, last_try_at: now }).eq("xbrl_url", filing.xbrl_url);
    }
    await sleep(ARCHIVE_DELAY_MS);
  }
  const events = refused || queue.length > 0 ? null : await readEvents(supabase, eventIo, limit, started + RUN_BUDGET_MS);
  const body = {
    queued: queue.length, read, stored, failed: failures.length, failures: failures.slice(0, 10), refused: refused ?? events?.refused ?? null,
    ...(events && { events: { ...events, failed: events.failures.length, failures: events.failures.slice(0, 10) } }),
    wrapped: queue.length === 0 && events?.queued === 0,
  };
  if (body.refused) return { status: 429, body };
  // Everything failing is NSE's archive or the format changing, not a few missing documents.
  const allFailed = (failures.length >= 5 && read === 0) || (events !== null && events.failures.length >= 5 && events.read === 0);
  return { status: allFailed ? 502 : 200, body };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "Unauthorized" }, 401);
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const started = Date.now();
  const body = (await req.json().catch(() => ({}))) as { dataset?: string; days?: number; back?: number; old?: boolean; history?: boolean; force?: boolean; limit?: number };
  try {
    if (body.dataset === "links") {
      const result = await syncLinks(supabase);
      return json({ dataset: "links", ...result }, result.ok ? 200 : 502);
    }
    if (body.dataset === "directors") {
      const result = await syncDirectors(supabase, body.force === true);
      return json({ dataset: "directors", ...result }, result.ok ? 200 : 502);
    }
    if (body.dataset === "events" && body.history) {
      const { data, error } = await supabase.from("company_event_filings").select("filed_at").order("filed_at", { ascending: true }).limit(1);
      if (error) throw new Error(`company_event_filings: ${error.message}`);
      const older = data?.[0] ? olderWindow(istDay(Date.parse(data[0].filed_at)), istDay(started)) : null;
      if (!older) return json({ dataset: "events", history: "complete", ok: true });
      const window = { from: nseDay(Date.parse(older.from)), to: nseDay(Date.parse(older.to)) };
      const result = await listEvents(supabase, eventIo, window, true);
      return json({ dataset: "events", history: window, ...result }, result.ok ? 200 : 502);
    }
    if (body.dataset === "events") {
      const to = started - (body.back ? clamp(body.back, 1, MAX_LIST_DAYS) : 0) * DAY_MS;
      const window = { from: nseDay(to - clamp(body.days, 4, MAX_EVENT_DAYS) * DAY_MS), to: nseDay(to) };
      const result = await listEvents(supabase, eventIo, window, body.old === true);
      return json({ dataset: "events", ...window, ...result }, result.ok ? 200 : 502);
    }
    if (body.dataset === "list" || body.dataset === "votes") {
      const result = body.dataset === "list"
        ? await listFilings(supabase, clamp(body.days, 5, MAX_LIST_DAYS), started)
        : await syncVotes(supabase, clamp(body.days, 10, MAX_VOTE_DAYS), started);
      return json({ dataset: body.dataset, ...result }, result.ok ? 200 : 502);
    }
    const { status, body: result } = await readQueue(supabase, clamp(body.limit, READ_LIMIT, READ_LIMIT), started);
    return json(result, status);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err) }, 500);
  }
});
