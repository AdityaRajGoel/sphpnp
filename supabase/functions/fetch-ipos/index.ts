// Public, read-only IPO catalogue endpoint. Collection happens in sync-ipos;
// visitors never trigger third-party scraping.

import { createClient } from "npm:@supabase/supabase-js@2";
import { readJsonObject } from "../_shared/request-body.ts";
import { deriveIpoStatus, isOrphanIpo, istDate } from "../_shared/ipo-status.ts";
import { listingFigures, performanceBySlug, type EodBar, type ListingPerformance, type NseIpoLink, type ShareAction, withoutLatestClose } from "../_shared/ipo-listing.ts";
import { listingFields, type ListingFigures } from "../_shared/ipo-listing-day.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type IpoRow = {
  id: string;
  slug: string;
  name: string;
  board: "mainboard" | "sme";
  status: "upcoming" | "open" | "closed" | "listed";
  price_band_min: number | null;
  price_band_max: number | null;
  lot_size: number | null;
  issue_size_crore: number | null;
  open_date: string | null;
  close_date: string | null;
  allotment_date: string | null;
  listing_date: string | null;
  registrar: string | null;
  rhp_url: string | null;
  drhp_url: string | null;
  subscription_qib: number | null;
  subscription_nii: number | null;
  subscription_retail: number | null;
  listing_price: number | null;
  listing_gain_pct: number | null;
  listing_figures: ListingFigures | null;
  source: string;
  source_url: string | null;
  data_as_of: string;
};

/** Indian digit grouping: "₹1,065–1,119", not "₹1065–1119". */
const inr = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

const formatPriceBand = (ipo: IpoRow) => {
  if (ipo.price_band_min === null) return "TBA";
  if (ipo.price_band_min === ipo.price_band_max || ipo.price_band_max === null) return `₹${inr(ipo.price_band_min)}`;
  return `₹${inr(ipo.price_band_min)}–${inr(ipo.price_band_max)}`;
};

const formatDateRange = (ipo: IpoRow) => {
  if (!ipo.open_date) return "Dates awaited";
  const format = (date: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
  return ipo.close_date ? `${format(ipo.open_date)} – ${format(ipo.close_date)}` : format(ipo.open_date);
};

import { forListing } from "../_shared/ipo-payload.ts";
import { forPublication } from "../_shared/ipo-publication.ts";
import { type ExchangeRecord, withExchangeRecord } from "../_shared/ipo-price-band.ts";
import { withoutWrong } from "../_shared/prospectus-documents.ts";

const client = () => createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_ANON_KEY")!,
);

/** NSE's own band and dates, for what the catalogue lacks. Without them each issue stays as stored. */
async function exchangeRecords(supabase: ReturnType<typeof client>, slug?: string): Promise<Map<string, ExchangeRecord>> {
  let query = supabase.from("nse_ipos").select("ipo_slug,price_band_min,price_band_max,issue_start,issue_end,listing_date").not("ipo_slug", "is", null).order("ipo_slug").limit(1000);
  if (slug) query = query.eq("ipo_slug", slug);
  const { data, error } = await query;
  if (error) console.error("NSE issue records skipped:", error.message);
  return new Map((data ?? []).map((row) => [row.ipo_slug as string, row as ExchangeRecord]));
}

/** Read from the prospectus by sync-ipo-prospectus. The page is complete without it, so a failure is logged and left out. */
async function companyFactsFor(supabase: ReturnType<typeof client>, slug: string): Promise<{ document_url: string; wrong_urls: string[] } | null> {
  const { data, error } = await supabase.from("ipo_company_facts").select("cin,auditors,directors,cases,money,peers,trade,staff,document_kind,document_url,document_date,wrong_urls").eq("ipo_slug", slug).maybeSingle();
  if (error) console.error("company facts skipped:", error.message);
  return data;
}

/** The exchange bars behind each listing, asked for twice: a busy server now and then takes longer than the time allowed. */
async function listingBars(supabase: ReturnType<typeof client>, slugs: string[]): Promise<EodBar[]> {
  const ask = () => supabase.rpc("ipo_listing_bars", { p_slugs: slugs });
  const first = await ask();
  const { data, error } = first.error ? await ask() : first;
  if (error) throw new Error(error.message);
  return (data ?? []) as EodBar[];
}

/** Splits, bonus shares and the like since the oldest listing: without them a share that became six looks like a loss. */
async function shareActions(supabase: ReturnType<typeof client>, links: NseIpoLink[]): Promise<ShareAction[]> {
  const since = links.flatMap((l) => l.listing_date ?? []).sort()[0];
  if (!since) return [];
  const { data, error } = await supabase.from("fundamentals_corporate_actions").select("symbol,ex_date,action_type,description")
    .in("symbol", links.map((l) => l.symbol)).gte("ex_date", since).order("ex_date", { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  return (data ?? []) as ShareAction[];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { ...cors, "Content-Type": "application/json" } });

  try {
    const body = await readJsonObject<{ slug: string }>(req);
    const supabase = client();
    let query = supabase.from("ipos").select("*").order("open_date", { ascending: true, nullsFirst: false });
    if (body.slug) query = query.eq("slug", body.slug);
    const { data, error } = await query;
    if (error) throw error;
    const records = await exchangeRecords(supabase, body.slug);
    const ipos = ((data ?? []) as IpoRow[]).map((stored) => withExchangeRecord(stored, records.get(stored.slug)));

    // Listing performance from exchange bars, for every listed issue. A failure
    // here leaves those fields null rather than failing the catalogue.
    const needsListing = ipos.filter((ipo) => ipo.listing_date).map((ipo) => ipo.slug);
    let performance = new Map<string, ListingPerformance>();
    let pricesRead = true;
    if (needsListing.length > 0) {
      try {
        const { data: links } = await supabase.from("nse_ipos").select("symbol,ipo_slug,issue_price,listing_date").in("ipo_slug", needsListing);
        const linked = (links ?? []) as NseIpoLink[];
        const [bars, actions] = await Promise.all([listingBars(supabase, needsListing), shareActions(supabase, linked)]);
        performance = performanceBySlug(linked, bars, actions);
      } catch (e) {
        pricesRead = false;
        console.error("listing performance skipped:", e instanceof Error ? e.message : e);
      }
    }

    // The company behind the issue, for its own page only.
    const companyFacts = body.slug ? await companyFactsFor(supabase, body.slug) : null;

    // Re-derived on every read, not just at sync time: sync-ipos runs three times
    // a day on weekdays, so a stored status can be up to a weekend old. The
    // stored value only ever moves the answer forward (see ipo-status.ts).
    const today = istDate();
    const single = Boolean(body.slug);
    const payload = ipos.map((ipo) => {
      const perf = performance.get(ipo.slug) ?? null;
      // BSE-only listings have no NSE bars: the figures read from the issue pages stand in.
      const figures = !perf && ipo.listing_figures ? listingFields(ipo.listing_figures) : null;
      const page = pricesRead || !records.has(ipo.slug) ? figures : withoutLatestClose(figures);
      const { listing_figures: _figures, ...row } = ipo;
      return {
        ...row,
        ...listingFigures(ipo, perf, page),
        status: deriveIpoStatus(ipo, ipo.status, today),
        type: ipo.board === "sme" ? "SME" : "Mainboard",
        ...(single ? withoutWrong(ipo.documents ?? null, companyFacts) : {}),
        price: formatPriceBand(ipo),
        date: formatDateRange(ipo),
        size: ipo.issue_size_crore === null ? "—" : `₹${inr(ipo.issue_size_crore)} Cr`,
      };
    })
      .filter((ipo) => single || !isOrphanIpo(ipo))
      // No GMP (SEBI advisory, 16 Dec 2026) and no broker recommendation counts.
      .map((ipo) => forListing(forPublication(ipo), single));

    return new Response(JSON.stringify({ success: true, ipos: payload, fetchedAt: new Date().toISOString() }), { headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "public, max-age=300" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("fetch-ipos failed:", message);
    return new Response(JSON.stringify({ success: false, error: "IPO data is temporarily unavailable" }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});
