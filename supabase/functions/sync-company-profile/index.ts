// Company profiles (about, directors, registrar, auditors, website) from BSE, for the stock
// page's About card. BSE's CDN refuses the edge runtime, so scripts/host-company-profile.mts
// fetches with Node and calls this function:
//   plan   - the stocks due a refresh (never fetched, or last checked over 7 days ago),
//            oldest first, with their BSE codes and the two URLs to read.
//   ingest - one stock's two raw responses: parsed, and written only if the profile changed
//            (an unchanged one just moves checked_at).
// The BSE code comes from our own stock_profiles table, never from the caller.
//
// Protected by SYNC_SECRET; writes use the service-role key. Parsing: _shared/company-profile.ts.

import { createClient } from "npm:@supabase/supabase-js@2";
import { parseCompanyProfile, profileHash } from "../_shared/company-profile.ts";
import { allPages } from "../_shared/paging.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const REFRESH_DAYS = 7;
const MAX_PLAN = 400;
const BSE_API = "https://api.bseindia.com/BseIndiaAPI/api";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "Unauthorized" }, 401);
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  let tracked: { symbol: string; bse_code: string }[];
  try {
    tracked = (await allPages<{ symbol: string; bse_code: string }>((from, to) =>
      supabase.from("stock_profiles").select("symbol,bse_code").not("bse_code", "is", null).order("symbol").range(from, to) as never))
      .filter((p) => /^\d{6}$/.test(String(p.bse_code)));
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }

  if (body.mode === "plan") {
    // Paged: one read stops at 1,000 rows, so every profile past that looked never checked
    // and was read again daily while the rest went stale (1,407 profiles on 24 Dec 2026).
    let checked: Map<string, number>;
    try {
      const rows = await allPages<{ symbol: string; checked_at: string }>((from, to) =>
        supabase.from("company_profiles").select("symbol,checked_at").order("symbol").range(from, to) as never);
      checked = new Map(rows.map((r) => [r.symbol, Date.parse(r.checked_at)]));
    } catch (e) {
      return json({ error: (e as Error).message }, 500);
    }
    const cutoff = Date.now() - REFRESH_DAYS * 86_400_000;
    const due = tracked
      .filter((p) => (checked.get(p.symbol) ?? 0) < cutoff)
      .sort((a, b) => (checked.get(a.symbol) ?? 0) - (checked.get(b.symbol) ?? 0))
      .slice(0, MAX_PLAN);
    return json({
      ok: true, tracked: tracked.length,
      batch: due.map((p) => ({
        symbol: p.symbol,
        corpUrl: `${BSE_API}/CorpInfoNew/w?scripcode=${p.bse_code}`,
        headerUrl: `${BSE_API}/ComHeadernew/w?quotetype=EQ&scripcode=${p.bse_code}&seriesid=`,
      })),
    });
  }

  if (body.mode !== "ingest") return json({ error: "mode must be plan or ingest" }, 400);
  const symbol = typeof body.symbol === "string" ? body.symbol : "";
  const code = tracked.find((p) => p.symbol === symbol)?.bse_code;
  if (!code) return json({ ok: false, error: `no BSE code for ${symbol || "(none)"}` }, 400);

  try {
    const parsed = parseCompanyProfile(body.corp, body.header, symbol, code);
    // BSE answers an unknown or delisted scrip with empty tables: report it, keep what is stored.
    if (!parsed) return json({ ok: false, symbol, error: "BSE returned no profile" }, 502);
    const hash = await profileHash(parsed);
    const now = new Date().toISOString();
    const { data: existing, error: readError } = await supabase.from("company_profiles").select("content_hash").eq("symbol", symbol).maybeSingle();
    if (readError) throw new Error(readError.message);
    if (existing?.content_hash === hash) {
      const { error } = await supabase.from("company_profiles").update({ checked_at: now }).eq("symbol", symbol);
      if (error) throw new Error(error.message);
      return json({ ok: true, symbol, changed: false });
    }
    const { error: upsertError } = await supabase.from("company_profiles")
      .upsert({ ...parsed.profile, content_hash: hash, updated_at: now, checked_at: now }, { onConflict: "symbol" });
    if (upsertError) throw new Error(upsertError.message);
    // The board is replaced as a set: a director who left must not linger.
    const { error: deleteError } = await supabase.from("company_directors").delete().eq("symbol", symbol);
    if (deleteError) throw new Error(deleteError.message);
    if (parsed.directors.length > 0) {
      const { error } = await supabase.from("company_directors").insert(parsed.directors.map((d) => ({ ...d, symbol })));
      if (error) throw new Error(error.message);
    }
    return json({ ok: true, symbol, changed: true, directors: parsed.directors.length });
  } catch (e) {
    console.error(`sync-company-profile ${symbol}:`, e);
    return json({ ok: false, symbol, error: (e as Error).message }, 500);
  }
});
