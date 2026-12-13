// Every NPS scheme and its NAVs into nps_schemes and nps_navs, from NPS Trust.
//
//   {}                                        the daily NAV file: one small request,
//                                             the latest NAV date for every scheme
//   {"part":"backfill","offset":0,"limit":20} up to ten years of history for a slice
//                                             of schemes, one request each, from the
//                                             series behind NPS Trust's NAV chart
//
// Backfilled NAVs are rebuilt from a % series (source 'chart') and never replace a
// NAV from the daily file. Protected by SYNC_SECRET; writes use the service-role key.

import { createClient } from "npm:@supabase/supabase-js@2";
import { classifyNpsScheme, NPS_NAV_URL, navsFromChart, npsHistoryUrl, parseNpsNavFile, pfmShortName } from "../_shared/nps.ts";
import { errorText } from "../_shared/errors.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36";
// NPS Trust lists ~280 schemes; far fewer means a partial or changed file, not a quiet day.
const MIN_SCHEMES = 150;
// One history request at a time with a pause between: it is a small public site.
const BACKFILL_GAP_MS = 1500;
const BACKFILL_MAX = 25;

// deno-lint-ignore no-explicit-any
async function backfill(sb: any, offset: number, limit: number) {
  const { data: latest, error } = await sb.from("nps_scheme_returns").select("scheme_id, nav_date, nav").order("scheme_id").range(offset, offset + limit - 1);
  if (error) throw new Error(`schemes: ${error.message}`);
  const done: { scheme_id: string; navs: number; error?: string }[] = [];
  for (const s of (latest ?? []) as { scheme_id: string; nav_date: string; nav: number }[]) {
    try {
      const res = await fetch(npsHistoryUrl(s.scheme_id), {
        headers: { "User-Agent": UA, Referer: "https://npstrust.org.in/weekly-snapshot-nps-schemes" },
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json().catch(() => null) as { data?: unknown } | null;
      const navs = navsFromChart(body?.data, s.nav_date, Number(s.nav)).map((n) => ({ ...n, scheme_id: s.scheme_id, source: "chart" }));
      for (let i = 0; i < navs.length; i += 1000) {
        const { error: e } = await sb.from("nps_navs").upsert(navs.slice(i, i + 1000), { onConflict: "scheme_id,nav_date", ignoreDuplicates: true });
        if (e) throw new Error(e.message);
      }
      done.push({ scheme_id: s.scheme_id, navs: navs.length });
    } catch (e) {
      done.push({ scheme_id: s.scheme_id, navs: 0, error: errorText(e) });
    }
    await new Promise((r) => setTimeout(r, BACKFILL_GAP_MS));
  }
  return done;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "Unauthorized" }, 401);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const body = await req.json().catch(() => ({})) as { part?: string; offset?: number; limit?: number };

  try {
    if (body.part === "backfill") {
      const offset = Math.max(0, Math.floor(Number(body.offset) || 0));
      const limit = Math.min(BACKFILL_MAX, Math.max(1, Math.floor(Number(body.limit) || 20)));
      const done = await backfill(sb, offset, limit);
      const failed = done.filter((d) => d.error);
      return json({ ok: failed.length === 0, offset, schemes: done.length, navs: done.reduce((a, d) => a + d.navs, 0), failed });
    }

    const res = await fetch(NPS_NAV_URL, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`NPS Trust ${res.status}`);
    const { rows, headerFound } = parseNpsNavFile(await res.text());
    if (!headerFound || rows.length < MIN_SCHEMES) throw new Error(`NAV file unreadable (header ${headerFound}, ${rows.length} rows)`);

    const now = new Date().toISOString();
    const schemes = rows.map((r) => {
      const { group, asset_class, plan } = classifyNpsScheme(r.scheme_name);
      return { scheme_id: r.scheme_id, scheme_name: r.scheme_name, pfm: r.pfm, pfm_short: pfmShortName(r.pfm), scheme_group: group, asset_class, plan, updated_at: now };
    });
    const { error: sErr } = await sb.from("nps_schemes").upsert(schemes, { onConflict: "scheme_id" });
    if (sErr) throw new Error(`schemes: ${sErr.message}`);
    const navs = rows.map((r) => ({ scheme_id: r.scheme_id, nav_date: r.nav_date, nav: r.nav, source: "daily" }));
    const { error: nErr } = await sb.from("nps_navs").upsert(navs, { onConflict: "scheme_id,nav_date" });
    if (nErr) throw new Error(`navs: ${nErr.message}`);

    const dates = [...new Set(rows.map((r) => r.nav_date))].sort();
    return json({ ok: true, schemes: schemes.length, nav_dates: dates });
  } catch (e) {
    const message = errorText(e);
    console.error("sync-nps:", message);
    return json({ ok: false, error: message }, 500);
  }
});
