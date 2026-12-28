import type { createClient } from "npm:@supabase/supabase-js@2";
import { parseCompanyEvent, parseEventList, type ListedEvent } from "../_shared/company-events.ts";
import { eventKey } from "../_shared/company-event-text.ts";
import { companyIndex, partyKey } from "../_shared/filing-links.ts";
import { sleep } from "../_shared/nse.ts";
import { allPages } from "../_shared/paging.ts";

type Client = ReturnType<typeof createClient>;
type Io = {
  nseJson: (path: string) => Promise<unknown>;
  readDocument: (url: string) => Promise<string>;
  /** Whether an error is NSE turning us away, which ends the run without counting against the filing. */
  isRefusal: (err: unknown) => boolean;
};
type Window = { from: string; to: string };

/** Para-B holds orders and operations, Reg30 deals and restructuring, agr agreements. "award" was folded into para-b on 20 June 2026. */
const LISTS = ["para-b", "Reg30", "agr"];
const OLD_ORDER_LIST = "award";
const MARKETS = ["equities", "sme"];
const LIST_DELAY_MS = 1_500;
const ARCHIVE_DELAY_MS = 350;
const WRITE_BATCH = 500;
const MAX_ATTEMPTS = 3;
const RETRY_AFTER_MS = 20 * 3_600_000;

/** List the announcements of a window into the queue. "old" adds the list orders were filed in before 20 June 2026. */
export async function listEvents(supabase: Client, io: Io, window: Window, old: boolean) {
  const found = new Map<string, ListedEvent>();
  const counts: Record<string, number> = {};
  for (const type of old ? [...LISTS, OLD_ORDER_LIST] : LISTS) {
    for (const market of MARKETS) {
      const listed = parseEventList(await io.nseJson(`XBRL-announcements?index=${market}&from_date=${window.from}&to_date=${window.to}&type=${type}`));
      counts[`${type}/${market}`] = listed.length;
      for (const e of listed) found.set(e.xbrl_url, e);
      await sleep(LIST_DELAY_MS);
    }
  }
  const rows = [...found.values()];
  let added = 0;
  for (let i = 0; i < rows.length; i += WRITE_BATCH) {
    // Rows already listed are left alone: they know whether they were read.
    const { error, count } = await supabase.from("company_event_filings")
      .upsert(rows.slice(i, i + WRITE_BATCH), { onConflict: "xbrl_url", ignoreDuplicates: true, count: "exact" });
    if (error) throw new Error(`company_event_filings: ${error.message}`);
    added += count ?? 0;
  }
  // Main-board companies announce something every working day; a window of days with none is a changed feed.
  return { ok: rows.length > 0, listed: rows.length, added, counts };
}

async function listedCompanies(supabase: Client) {
  const rows = await allPages<{ symbol: string; name: string }>((a, b) => supabase.from("nse_securities").select("symbol,name").order("symbol").range(a, b));
  if (rows.length === 0) throw new Error("nse_securities is empty");
  const byName = companyIndex(rows.map((r) => ({ key: r.symbol, name: r.name })));
  const symbols = new Set(rows.map((r) => r.symbol));
  /** The symbol a filing gives is used only if it is one; otherwise the name decides. */
  return (party: string | null, filed: string | null, own: string): string | null => {
    const symbol = filed && symbols.has(filed) ? filed : party ? byName.get(partyKey(party))?.key ?? null : null;
    return symbol === own ? null : symbol;
  };
}

async function store(supabase: Client, filing: ListedEvent, xml: string, symbolOf: Awaited<ReturnType<typeof listedCompanies>>): Promise<string | null> {
  const event = parseCompanyEvent(xml);
  if (!event) return null;
  const { date, update, party_symbol, ...rest } = event;
  const { error } = await supabase.rpc("store_company_event", {
    p_event: {
      ...rest, event_key: eventKey(filing.symbol, event), symbol: filing.symbol, company: filing.company, filed_at: filing.filed_at,
      event_date: date ?? filing.filed_at.slice(0, 10), party_symbol: symbolOf(event.party, party_symbol, filing.symbol), is_update: update, source_url: filing.xbrl_url,
    },
  });
  if (error) throw new Error(`store_company_event: ${error.message}`);
  return event.kind;
}

/** Read the queue, newest first, until it is empty or the deadline passes. */
export async function readEvents(supabase: Client, io: Io, limit: number, deadline: number) {
  const { data, error } = await supabase.from("company_event_filings").select("xbrl_url,symbol,company,filed_at,revision,attempts")
    .is("read_at", null).lt("attempts", MAX_ATTEMPTS).or(`last_try_at.is.null,last_try_at.lt.${new Date(Date.now() - RETRY_AFTER_MS).toISOString()}`)
    .order("filed_at", { ascending: false }).limit(limit);
  if (error) throw new Error(`company_event_filings: ${error.message}`);
  const queue = (data ?? []) as (ListedEvent & { attempts: number })[];
  const stored: Record<string, number> = {};
  const failures: { symbol: string; reason: string }[] = [];
  let read = 0;
  let refused: string | null = null;
  if (queue.length === 0) return { queued: 0, read, stored, failures, refused };
  const symbolOf = await listedCompanies(supabase);
  for (const filing of queue) {
    if (Date.now() > deadline) break;
    const now = new Date().toISOString();
    const mark = (values: Record<string, unknown>) => supabase.from("company_event_filings").update(values).eq("xbrl_url", filing.xbrl_url);
    try {
      const kind = await store(supabase, filing, await io.readDocument(filing.xbrl_url), symbolOf);
      if (kind) stored[kind] = (stored[kind] ?? 0) + 1;
      const { error: markError } = await mark({ read_at: now });
      if (markError) throw new Error(`mark read: ${markError.message}`);
      read++;
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      if (io.isRefusal(err)) { refused = reason; break; }
      failures.push({ symbol: filing.symbol, reason });
      const { error: markError } = await mark({ attempts: filing.attempts + 1, last_try_at: now });
      if (markError) throw new Error(`mark failed: ${markError.message}`);
    }
    await sleep(ARCHIVE_DELAY_MS);
  }
  return { queued: queue.length, read, stored, failures, refused };
}
