// Stores the economy feeds scripts/host-economy.mts fetched from the VPS host: RBI press
// releases and notifications, SEBI's RSS, NSE circulars (-> regulatory_updates) and RBI's
// reference-rate archive (-> rbi_reference_rates). The host fetches because rbi.org.in
// wants a browser User-Agent and a form post; parsing and writing stay here, tested in
// src/test/economy-feeds.test.ts.
//
// Body: { dataset: "rbi-press" | "rbi-notifications" | "sebi" | "nse-circulars" | "rbi-reference-rates"
//   | "fbil-tbill" | "fbil-mibor" | "india-economy", body: string }
// "india-economy" carries the finished reports of scripts/india-economy.mts (-> market_reports).
// Protected by SYNC_SECRET; writes use the service-role key.

import { createClient } from "npm:@supabase/supabase-js@2";
import {
  isMonetaryPolicyStatement, parseFbilMibor, parseFbilTbill, parseNseCirculars, parseRbiRss, parseReferenceRates, parseSebiRss,
  type RegulatoryUpdate,
} from "../_shared/economy-feeds.ts";
import { reportRow } from "../_shared/india-economy.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const FEEDS: Record<string, (body: string) => RegulatoryUpdate[]> = {
  "rbi-press": (b) => parseRbiRss(b, "press"),
  "rbi-notifications": (b) => parseRbiRss(b, "notification"),
  "sebi": parseSebiRss,
  "nse-circulars": (b) => parseNseCirculars(JSON.parse(b)),
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "Unauthorized" }, 401);

  let payload: { dataset?: string; body?: string };
  try { payload = await req.json(); } catch { return json({ error: "Body must be JSON" }, 400); }
  const { dataset, body } = payload;
  if (!dataset || typeof body !== "string") return json({ error: "dataset and body are required" }, 400);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  try {
    if (dataset === "rbi-reference-rates") {
      const rows = parseReferenceRates(body);
      // A page that parses to nothing is RBI's maintenance page or a changed layout: fail loudly, not "ok, 0".
      if (rows.length === 0) return json({ error: "no reference rates found in the page" }, 502);
      const { error } = await supabase.from("rbi_reference_rates").upsert(rows, { onConflict: "currency,rate_date" });
      if (error) throw new Error(error.message);
      return json({ ok: true, dataset, rows: rows.length, newest: rows.map((r) => r.rate_date).sort().at(-1) });
    }

    if (dataset === "fbil-tbill" || dataset === "fbil-mibor") {
      const rows = dataset === "fbil-tbill" ? parseFbilTbill(JSON.parse(body)) : parseFbilMibor(JSON.parse(body));
      if (rows.length === 0) return json({ error: `${dataset}: nothing found in the response` }, 502);
      const [name, key] = dataset === "fbil-tbill" ? ["fbil_tbill_curve", "as_of,tenor"] : ["fbil_mibor", "benchmark,rate_date"];
      const { error } = await supabase.from(name).upsert(rows, { onConflict: key });
      if (error) throw new Error(error.message);
      return json({ ok: true, dataset, rows: rows.length });
    }

    if (dataset === "india-economy") {
      const posted: unknown = JSON.parse(body);
      const rows = (Array.isArray(posted) ? posted : []).flatMap((r: { key?: unknown; data?: unknown }) => reportRow(r?.key, r?.data) ?? []);
      if (rows.length === 0) return json({ error: "india-economy: no whole report in the body" }, 502);
      const { error } = await supabase.from("market_reports").upsert(rows.map((r) => ({ ...r, fetched_at: new Date().toISOString() })), { onConflict: "key" });
      if (error) throw new Error(error.message);
      return json({ ok: true, dataset, stored: rows.map((r) => `${r.key} ${r.as_of}`) });
    }

    const parse = FEEDS[dataset];
    if (!parse) return json({ error: `unknown dataset ${dataset}` }, 400);
    const rows = parse(body);
    if (rows.length === 0) return json({ error: `${dataset}: no items found in the feed` }, 502);
    const { error } = await supabase.from("regulatory_updates").upsert(rows, { onConflict: "source,url", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
    // The rate table is a reviewed manual insert; this line in the sync log is the reminder to do it.
    const policy = rows.filter(isMonetaryPolicyStatement).map((r) => r.title);
    return json({ ok: true, dataset, rows: rows.length, monetaryPolicyStatements: policy });
  } catch (e) {
    console.error(`sync-economy ${dataset}:`, e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
