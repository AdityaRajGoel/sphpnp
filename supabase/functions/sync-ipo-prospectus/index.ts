// Stores what an IPO's prospectus says about the company (ipo_company_facts). The document is
// read on a GitHub machine by scripts/ipo-prospectus.mts, because the server has no PDF reader;
// only the figures arrive here, and each is checked again (cleanReading). Protected by SYNC_SECRET.
//
//   POST { action: "due" }         -> { ipos: [{ slug, name, open_date, documents, read_url }] }, unread first, newest first
//   POST { readings: [...] }       -> { stored, kept, refused }
import { createClient } from "npm:@supabase/supabase-js@2";
import { cleanReading, completeness, type ProspectusReading } from "../_shared/prospectus.ts";
import type { IpoToRead } from "../_shared/prospectus-documents.ts";
import { withSymbols } from "../_shared/prospectus-peers.ts";
import { tradeWithSymbols } from "../_shared/prospectus-trade.ts";
import { allPages } from "../_shared/paging.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const MAX_READINGS = 50;

type Client = ReturnType<typeof createClient>;
type Stored = { ipo_slug: string; cin: string | null; auditors: string[]; directors: ProspectusReading["directors"]; cases: ProspectusReading["cases"]; money: ProspectusReading["money"]; peers: ProspectusReading["peers"]; trade: ProspectusReading["trade"]; staff: ProspectusReading["staff"]; document_url: string; tried_url: string };

async function due(sb: Client): Promise<Response> {
  const [ipos, facts] = await Promise.all([
    sb.from("ipos").select("slug,name,open_date,documents").order("open_date", { ascending: false, nullsFirst: true }),
    sb.from("ipo_company_facts").select("ipo_slug,tried_url"),
  ]);
  const error = ipos.error ?? facts.error;
  if (error) { console.error("sync-ipo-prospectus read failed:", error); return json({ error: "could not read the IPO list" }, 500); }
  const tried = new Map((facts.data as Pick<Stored, "ipo_slug" | "tried_url">[]).map((f) => [f.ipo_slug, f.tried_url]));
  const list = (ipos.data as Omit<IpoToRead, "read_url">[]).map((ipo): IpoToRead => ({ ...ipo, read_url: tried.get(ipo.slug) ?? null }));
  return json({ ipos: [...list.filter((i) => !i.read_url), ...list.filter((i) => i.read_url)] });
}

/** Every company listed on NSE, to link the ones an issue names. Without the list the names are stored unlinked. */
async function listedCompanies(sb: Client): Promise<{ symbol: string; name: string }[]> {
  try {
    return await allPages<{ symbol: string; name: string }>((from, to) => sb.from("nse_securities").select("symbol,name").order("symbol").range(from, to));
  } catch (e) { console.error("listed companies not read:", e instanceof Error ? e.message : e); return []; }
}

async function store(sb: Client, input: unknown[]): Promise<Response> {
  const readings = input.slice(0, MAX_READINGS).map(cleanReading).filter((r): r is ProspectusReading => r !== null);
  const slugs = readings.map((r) => r.slug);
  const [known, held, companies] = await Promise.all([
    sb.from("ipos").select("slug").in("slug", slugs),
    sb.from("ipo_company_facts").select("ipo_slug,cin,auditors,directors,cases,money,peers,trade,staff,document_url,tried_url").in("ipo_slug", slugs),
    readings.some((r) => r.peers.rows.length > 0 || r.trade.customers?.named.length || r.trade.suppliers?.named.length) ? listedCompanies(sb) : [],
  ]);
  const failed = known.error ?? held.error;
  if (failed) { console.error("sync-ipo-prospectus read failed:", failed); return json({ error: "could not read stored facts" }, 500); }
  const listed = new Set((known.data as { slug: string }[]).map((i) => i.slug));
  const before = new Map((held.data as Stored[]).map((f) => [f.ipo_slug, f]));
  const now = new Date().toISOString();
  let stored = 0, kept = 0;
  for (const r of readings.filter((x) => listed.has(x.slug))) {
    const old = before.get(r.slug);
    // A later document that reads less completely than the one held changes nothing but the note that it was tried,
    // unless the one held was another company's.
    const poorer = old !== undefined && !r.wrong.includes(old.document_url) && completeness(r) < completeness(old);
    const { error } = poorer
      ? await sb.from("ipo_company_facts").update({ tried_url: r.tried, wrong_urls: r.wrong }).eq("ipo_slug", r.slug)
      : await sb.from("ipo_company_facts").upsert({
        ipo_slug: r.slug, cin: r.cin, auditors: r.auditors, directors: r.directors, cases: r.cases, money: r.money,
        peers: { ...r.peers, rows: withSymbols(r.peers.rows, companies) }, trade: tradeWithSymbols(r.trade, companies), staff: r.staff,
        document_kind: r.document.kind, document_url: r.document.url, document_date: r.document.date, tried_url: r.tried, wrong_urls: r.wrong, read_at: now,
      });
    if (error) { console.error(`sync-ipo-prospectus write failed for ${r.slug}:`, error); return json({ error: "could not store the facts", stored }, 500); }
    if (poorer) kept += 1; else stored += 1;
  }
  return json({ stored, kept, refused: input.length - stored - kept });
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "unauthorized" }, 401);
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const body = (await req.json().catch(() => null)) as { action?: unknown; readings?: unknown } | null;
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (body?.action === "due") return due(sb);
  if (Array.isArray(body?.readings)) return store(sb, body.readings);
  return json({ error: "send an action or readings" }, 400);
});
