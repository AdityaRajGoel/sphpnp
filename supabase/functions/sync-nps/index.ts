// Every NPS scheme and its latest NAV into nps_schemes and nps_navs, from NPS
// Trust's daily file. One small request a run; the file always holds the latest
// NAV date only, so each run adds that day and history builds over time.
// Protected by SYNC_SECRET; writes use the service-role key, like every sync-*.

import { createClient } from "npm:@supabase/supabase-js@2";
import { classifyNpsScheme, NPS_NAV_URL, parseNpsNavFile, pfmShortName } from "../_shared/nps.ts";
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "Unauthorized" }, 401);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  try {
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
    const navs = rows.map((r) => ({ scheme_id: r.scheme_id, nav_date: r.nav_date, nav: r.nav }));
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
