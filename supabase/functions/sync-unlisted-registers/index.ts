// Official records for the unlisted company pages.
//
//   {}                                      registers: the next companies' LEI and MCA records
//   {"dataset":"filings","days":5}          NSE debt-segment filings made by our companies
//   {"dataset":"bse-filings","slug":"…","page":{…}}   one company's BSE page, fetched on the host
//                                           (scripts/host-unlisted-filings.mts): BSE refuses Deno
//   {"dataset":"report-pages"}              the companies' own investor pages, for scripts/unlisted-reports.mts
//   {"dataset":"annual-report","report":{…}}  what that job read in one company's newest annual report
//
// GLEIF needs no key and allows 60 calls a minute. MCA's data needs the free data.gov.in key in
// DATA_GOV_IN_API_KEY; without it that part is skipped and the answer says so.
import { createClient } from "npm:@supabase/supabase-js@2";
import { cleanUnlistedReport } from "../_shared/annual-report-clean.ts";
import { cursorAfter, nextBatch } from "../_shared/batch-cursor.ts";
import { fetchNseJsonText } from "../_shared/nse.ts";
import { allPages } from "../_shared/paging.ts";
import { requirePrivateSources } from "../_shared/private-sources.ts";
import { bseDebtStories, nseDebtStories, type FiledStory } from "../_shared/unlisted-exchange-filings.ts";
import { rankProfileRows, SLUG_PATTERN } from "../_shared/unlisted-profile.ts";
import { parentOf, parseMca, pickLei, validCin, type LeiRecord } from "../_shared/unlisted-registers.ts";
import { seedFor } from "../_shared/unlisted-seeds.ts";
import { companyKey } from "../_shared/unlisted-sources.ts";

const JOB = "unlisted-registers";
const BATCH = 20;
const RUN_BUDGET_MS = 110_000;
const SPACING_MS = 1_100;
const FETCH_TIMEOUT_MS = 20_000;
const MAX_FILING_DAYS = 400;
/** NSE answers a month of debt announcements in one go (about 2,600 rows). */
const WINDOW_DAYS = 30;
const DAY_MS = 86_400_000;
const GLEIF = "https://api.gleif.org/api/v1/lei-records";
const MCA_RESOURCE = "https://api.data.gov.in/resource/4dbe5667-7b6b-41d7-82af-211562424d9a";
const MCA_CATALOG = "https://www.data.gov.in/catalog/company-master-data";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const message = (err: unknown): string => (err instanceof Error ? err.message : String(err));

class Refused extends Error {}
type Db = ReturnType<typeof createClient>;

async function getJson(url: string, accept: string): Promise<unknown> {
  // The address carries the key on data.gov.in, and Deno's own errors quote the address: name the host only.
  const { host } = new URL(url);
  const res = await fetch(url, { headers: { Accept: accept }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
    .catch((err: unknown) => { throw new Error(`${host} ${err instanceof DOMException && err.name === "TimeoutError" ? "timed out" : "could not be reached"}`); });
  await sleep(SPACING_MS);
  if (res.ok) return await res.json().catch(() => { throw new Error(`${host} answered with something other than JSON`); });
  await res.body?.cancel();
  const where = `${host} HTTP ${res.status}`;
  if (res.status === 429 || res.status === 403) throw new Refused(where);
  if (res.status === 404) return null;
  throw new Error(where);
}
const gleif = (url: string) => getJson(url, "application/vnd.api+json");

/** One entry per company, slugged exactly as the company pages are. */
async function loadCompanies(db: Db): Promise<Map<string, string>> {
  const [quotes, own] = await Promise.all([
    db.from("unlisted_market_quotes").select("company_name").limit(1000),
    db.from("unlisted_shares").select("name").eq("is_active", true).limit(1000),
  ]);
  const error = quotes.error ?? own.error;
  if (error) throw new Error(`companies: ${error.message}`);
  const companies = new Map<string, string>();
  for (const name of [...(quotes.data ?? []).map((q) => String(q.company_name)), ...(own.data ?? []).map((s) => String(s.name))]) {
    const slug = companyKey(name);
    if (slug && !companies.has(slug)) companies.set(slug, name);
  }
  if (companies.size === 0) throw new Error("no unlisted companies");
  return companies;
}

/** "Hero Fincorp Limited (HFL) Unlisted Shares" as a register would hold it. */
const legalName = (name: string): string =>
  name.replace(/\([^)]*\)/g, " ").replace(/\b(?:unlisted|pre-?ipo|shares?|equity)\b/gi, " ").replace(/\s+/g, " ").trim();

async function findLei(slug: string, name: string, cin: string | null): Promise<LeiRecord | null> {
  const names = [legalName(name), ...seedFor(slug, name).names];
  const search = (params: Record<string, string>) => gleif(`${GLEIF}?${new URLSearchParams({ ...params, "page[size]": "15" })}`);
  const match = (cin ? pickLei(await search({ "filter[entity.registeredAs]": cin }), { cin, slug, names }) : null)
    ?? pickLei(await search({ "filter[entity.legalName]": names[0], "filter[entity.legalAddress.country]": "IN" }), { cin: null, slug, names });
  if (!match) return null;
  const { direct, ultimate } = match.links;
  const direct_parent = direct ? parentOf(await gleif(direct)) : null;
  const ultimate_parent = ultimate ? parentOf(await gleif(ultimate)) : null;
  return { ...match.record, direct_parent, ultimate_parent };
}

async function storeRegister(db: Db, slug: string, source: "lei" | "mca" | "annual-report", data: unknown, source_url: string): Promise<void> {
  const { error } = await db.from("unlisted_registers")
    .upsert({ match_key: slug, source, data, source_url, fetched_at: new Date().toISOString() }, { onConflict: "match_key,source" });
  if (error) throw new Error(`${source} upsert: ${error.message}`);
}

type ProfileKey = { isin: string | null; name_key: string; cin: string | null };

async function syncRegisters(db: Db): Promise<Response> {
  const started = Date.now();
  const companies = await loadCompanies(db);
  const [profiles, details, cursorRow] = await Promise.all([
    allPages<ProfileKey>((a, b) => db.from("unlisted_profiles").select("isin,name_key,cin:profile->facts->>cin").order("page_url").range(a, b)),
    allPages<{ match_key: string; isin: string | null }>((a, b) => db.from("unlisted_company_details").select("match_key,isin").order("match_key").range(a, b)),
    db.from("sync_cursors").select("cursor").eq("job", JOB).maybeSingle(),
  ]);
  if (cursorRow.error) throw new Error(`cursor: ${cursorRow.error.message}`);
  const isins = new Map(details.map((d) => [d.match_key, d.isin]));
  const previous = (cursorRow.data?.cursor as string | null) ?? null;
  const { batch, wrapped } = nextBatch([...companies.keys()].sort(), previous, BATCH);
  const mcaKey = Deno.env.get("DATA_GOV_IN_API_KEY") ?? "";

  const failures: Array<{ company: string; message: string }> = [];
  const stored = { lei: 0, mca: 0 };
  let done = 0;
  let refused: string | null = null;
  let mcaRefused: string | null = null;
  for (const slug of batch) {
    if (Date.now() - started > RUN_BUDGET_MS) break;
    const known = rankProfileRows(slug, isins.get(slug), profiles).map((p) => validCin(p.cin)).find(Boolean) ?? null;
    let cin = known;
    try {
      const lei = await findLei(slug, companies.get(slug)!, known);
      if (lei) {
        await storeRegister(db, slug, "lei", lei, `https://search.gleif.org/#/record/${lei.lei}`);
        stored.lei++;
        // The LEI record is renewed yearly; a directory's CIN can predate a change of state.
        cin = lei.cin ?? known;
      }
    } catch (err) {
      if (err instanceof Refused) {
        refused = err.message;
        break;
      }
      failures.push({ company: slug, message: message(err) });
    }
    // A refusal by one register costs only that register.
    if (mcaKey && cin && !mcaRefused) {
      try {
        const query = new URLSearchParams({ "api-key": mcaKey, format: "json", limit: "5", "filters[CIN]": cin });
        const mca = parseMca(await getJson(`${MCA_RESOURCE}?${query}`, "application/json"), cin);
        if (mca) {
          await storeRegister(db, slug, "mca", mca, MCA_CATALOG);
          stored.mca++;
        }
      } catch (err) {
        if (err instanceof Refused) mcaRefused = err.message;
        failures.push({ company: slug, message: message(err) });
      }
    }
    done++;
  }

  const { error } = await db.from("sync_cursors").upsert(
    { job: JOB, cursor: cursorAfter(previous, batch, done, wrapped), updated_at: new Date().toISOString() }, { onConflict: "job" });
  if (error) throw new Error(`cursor: ${error.message}`);
  const body = {
    companies: done, stored, mca: !mcaKey ? "no DATA_GOV_IN_API_KEY" : mcaRefused ?? "ok", failed: failures.length, refused,
    wrapped: wrapped && done >= batch.length, failures: failures.slice(0, 5),
  };
  if (refused) return json(body, 429);
  return json(body, done > 0 && failures.length >= done ? 502 : 200);
}

async function storeFilings(db: Db, stories: FiledStory[]): Promise<number> {
  if (stories.length === 0) return 0;
  const updated_at = new Date().toISOString();
  const rows = new Map(stories.map((s) => [`${s.match_key}|${s.title_key}`, { ...s, updated_at }]));
  const { error } = await db.from("unlisted_company_news").upsert([...rows.values()], { onConflict: "match_key,title_key" });
  if (error) throw new Error(`filings upsert: ${error.message}`);
  return rows.size;
}

type InvestorPage = { isin: string | null; name_key: string; page: string };
/** Each company whose own site has an investor page, with the report read from it last time. */
async function reportPages(db: Db): Promise<Response> {
  const [companies, profiles, details, read] = await Promise.all([
    loadCompanies(db),
    allPages<InvestorPage>((a, b) => db.from("unlisted_profiles").select("isin,name_key,page:profile->>investor_page").not("profile->>investor_page", "is", null).order("page_url").range(a, b)),
    allPages<{ match_key: string; isin: string | null }>((a, b) => db.from("unlisted_company_details").select("match_key,isin").order("match_key").range(a, b)),
    allPages<{ match_key: string; source_url: string }>((a, b) => db.from("unlisted_registers").select("match_key,source_url").eq("source", "annual-report").order("match_key").range(a, b)),
  ]);
  const isins = new Map(details.map((d) => [d.match_key, d.isin])), held = new Map(read.map((r) => [r.match_key, r.source_url]));
  const pages = [...companies.keys()].flatMap((slug) => { const [own] = rankProfileRows(slug, isins.get(slug), profiles); return own ? [{ slug, page: own.page, read_url: held.get(slug) ?? null }] : []; });
  return json({ pages });
}

async function storeReport(db: Db, input: unknown): Promise<Response> {
  const report = cleanUnlistedReport(input);
  if (!report) return json({ error: "not a report" }, 400);
  const { slug, url, ...data } = report;
  if (!(await loadCompanies(db)).has(slug)) return json({ error: "unknown company" }, 404);
  await storeRegister(db, slug, "annual-report", data, url);
  return json({ dataset: "annual-report", slug, stored: 1 });
}

const nseDay = (time: number) => new Date(time).toISOString().slice(0, 10).split("-").reverse().join("-");

async function syncNseFilings(db: Db, days: number): Promise<Response> {
  const companies = await loadCompanies(db);
  const slugs = new Map([...companies].flatMap(([slug, name]) => [slug, ...seedFor(slug, name).names.map(companyKey)].map((key) => [key, slug] as const)));
  let read = 0;
  let stored = 0;
  for (let to = 0; to < days; to += WINDOW_DAYS) {
    const from = Math.min(to + WINDOW_DAYS, days);
    const url = `https://www.nseindia.in/api/corporate-announcements?index=debt&from_date=${nseDay(Date.now() - from * DAY_MS)}&to_date=${nseDay(Date.now() - to * DAY_MS)}`;
    const rows = JSON.parse(await fetchNseJsonText(url)) as unknown;
    if (!Array.isArray(rows)) throw new Error("NSE debt announcements: not a list");
    read += rows.length;
    stored += await storeFilings(db, nseDebtStories(rows, slugs));
  }
  // Hundreds of issuers file every week: an empty answer means the feed changed.
  return json({ dataset: "filings", days, read, stored }, read === 0 && days >= 5 ? 502 : 200);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const secret = Deno.env.get("SYNC_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) return json({ error: "Unauthorized" }, 401);
  // The filter that keeps the price services' names out of stored text needs these settings.
  try {
    requirePrivateSources();
  } catch (err) {
    return json({ error: message(err) }, 500);
  }
  const body = (await req.json().catch(() => ({}))) as { dataset?: unknown; days?: unknown; slug?: unknown; page?: unknown; report?: unknown };
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    if (body.dataset === "filings") {
      const days = Number(body.days ?? 5);
      if (!Number.isInteger(days) || days < 1 || days > MAX_FILING_DAYS) return json({ error: `days must be 1 to ${MAX_FILING_DAYS}` }, 400);
      return await syncNseFilings(db, days);
    }
    if (body.dataset === "bse-filings") {
      if (typeof body.slug !== "string" || !SLUG_PATTERN.test(body.slug)) return json({ error: "slug is required" }, 400);
      return json({ dataset: "bse-filings", slug: body.slug, stored: await storeFilings(db, bseDebtStories(body.page, body.slug)) });
    }
    if (body.dataset === "report-pages") return await reportPages(db);
    if (body.dataset === "annual-report") return await storeReport(db, body.report);
    if (body.dataset !== undefined) return json({ error: "unknown dataset" }, 400);
    return await syncRegisters(db);
  } catch (err) {
    return json({ error: message(err) }, 502);
  }
});
