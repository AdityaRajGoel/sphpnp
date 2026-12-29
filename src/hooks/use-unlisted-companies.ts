import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { groupUnlistedCompanies, type DealerQuote, type OwnUnlistedShare, type UnlistedCompany } from "@/lib/unlisted";
import type { CompanyDetails } from "../../supabase/functions/_shared/unlisted-company";
import type { LeiRecord, McaRecord } from "../../supabase/functions/_shared/unlisted-registers";
import type { ReportFacts } from "../../supabase/functions/_shared/annual-report";
import type { AnnualFacts } from "@/lib/annual-report";
import type { CompanyStory } from "../../supabase/functions/_shared/unlisted-news";
import { allPages } from "../../supabase/functions/_shared/paging";
import { companyKey } from "../../supabase/functions/_shared/unlisted-sources";
import { searchPipeline, type PipelineCompany } from "@/lib/ipo-pipeline";
import { mergeProfiles, profileCandidateFilter, rankProfileRows, type Profile } from "../../supabase/functions/_shared/unlisted-profile";

/** These tables post-date the generated types; same cast the bulk-deals hook uses. */
const quotesTable = () => supabase.from("unlisted_market_quotes" as never) as ReturnType<typeof supabase.from>;
const profilesTable = () => supabase.from("unlisted_profiles" as never) as ReturnType<typeof supabase.from>;
const detailsTable = () => supabase.from("unlisted_company_details" as never) as ReturnType<typeof supabase.from>;

const newsTable = () => supabase.from("unlisted_company_news" as never) as ReturnType<typeof supabase.from>;
/** The most stories one page loads; the busiest companies keep about this many a year. */
const MAX_STORIES = 150;

const QUOTE_FIELDS = "company_name,price,fetched_at,sector,lot_size,as_of";
/** The whole dealer feed is ~120 rows; a cap keeps a runaway sync from turning into a huge download. */
const MAX_QUOTES = 1000;

type ApiShare = {
  is_active?: boolean; name: string; sector?: string | null; company_description?: string | null;
  founded_year?: string | null; headquarters?: string | null; min_qty?: string | null;
};

async function loadDealerQuotes(): Promise<DealerQuote[]> {
  const { data, error } = await quotesTable().select(QUOTE_FIELDS).limit(MAX_QUOTES);
  if (error) throw new Error(`Dealer rates did not load: ${error.message}`);
  return (data ?? []) as unknown as DealerQuote[];
}

/** Our own list, minus our price: the company pages never show it (live pricing is by contact). */
async function loadOwnShares(): Promise<OwnUnlistedShare[]> {
  const { data, error } = await supabase.functions.invoke("manage-unlisted-shares", { body: { action: "list" } });
  if (error || !data?.success || !Array.isArray(data.data)) return []; // the dealer feed alone still builds every page
  return (data.data as ApiShare[])
    .filter((s) => s.is_active !== false)
    .map((s) => ({
      name: s.name,
      sector: s.sector ?? null,
      description: s.company_description ?? null,
      foundedYear: s.founded_year ?? null,
      headquarters: s.headquarters ?? null,
      minQty: s.min_qty ?? null,
    }));
}

/** Companies that have since listed on NSE (sync-unlisted-details keeps this current). Optional: a failure means no labels, never no page. */
async function loadListedMatches(): Promise<Map<string, string>> {
  const { data, error } = await (supabase.from("unlisted_listed_matches" as never) as ReturnType<typeof supabase.from>).select("match_key,symbol").limit(1000);
  if (error) return new Map();
  return new Map((data ?? []).map((r) => [String((r as { match_key: string }).match_key), String((r as { symbol: string }).symbol)]));
}

/** Every unlisted company with a page: the price feeds and our own list, merged by company. */
export function useUnlistedCompanies() {
  return useQuery<UnlistedCompany[]>({
    queryKey: ["unlisted-companies"],
    queryFn: async () => {
      const [quotes, own, listed] = await Promise.all([loadDealerQuotes(), loadOwnShares(), loadListedMatches()]);
      return groupUnlistedCompanies(quotes, own, Date.now(), listed);
    },
    staleTime: 30 * 60_000,
  });
}

export type UnlistedDetails = CompanyDetails & { fetched_at: string | null };

/** One company's details (about, financials, price history), or null before the nightly job has reached it. */
export function useUnlistedDetails(slug: string) {
  return useQuery<UnlistedDetails | null>({
    queryKey: ["unlisted-details", slug],
    queryFn: async () => {
      const { data, error } = await detailsTable()
        .select("about,isin,shares_outstanding,price_series,financials,shareholding,fetched_at")
        .eq("match_key", slug)
        .maybeSingle();
      if (error) throw new Error(`Company details did not load: ${error.message}`);
      return (data ?? null) as unknown as UnlistedDetails | null;
    },
    enabled: slug !== "",
    staleTime: 60 * 60_000,
    // Details are extra: one retry, then the page carries on without them.
    retry: 1,
  });
}

/** The estimated price we stored each day, for a company whose price feed has no history of its own. */
export function useUnlistedPriceHistory(slug: string, enabled: boolean) {
  return useQuery<Array<[string, number]>>({
    queryKey: ["unlisted-price-history", slug],
    queryFn: async () => {
      const rows = await allPages<{ price_date: string; price: number }>((from, to) =>
        (supabase.from("unlisted_price_history" as never) as ReturnType<typeof supabase.from>)
          .select("price_date,price").eq("match_key", slug).order("price_date").range(from, to) as never);
      return rows.map((r) => [r.price_date, Number(r.price)]);
    },
    enabled: enabled && slug !== "",
    staleTime: 60 * 60_000,
    retry: 1,
  });
}

export type UnlistedStory = Pick<CompanyStory, "title" | "source" | "url" | "published_at" | "topic" | "kind">;

/** News and filings naming one company, newest first (sync-unlisted-news). */
export function useUnlistedNews(slug: string) {
  return useQuery<UnlistedStory[]>({
    queryKey: ["unlisted-news", slug],
    queryFn: async () => {
      const { data, error } = await newsTable()
        .select("title,source,url,published_at,topic,kind")
        .eq("match_key", slug)
        .order("published_at", { ascending: false })
        .limit(MAX_STORIES);
      if (error) throw new Error(`Company news did not load: ${error.message}`);
      return (data ?? []) as unknown as UnlistedStory[];
    },
    enabled: slug !== "",
    staleTime: 60 * 60_000,
    retry: 1,
  });
}

export type UnlistedRegisters = { lei: LeiRecord | null; leiUrl: string | null; mca: McaRecord | null; mcaUrl: string | null; report: AnnualFacts | null };

/** The register's row in the shape the stock pages use for the same facts. */
function annualFacts(row: { data: unknown; source_url: string } | undefined): AnnualFacts | null {
  if (!row) return null;
  const { foreign, ...rest } = row.data as ReportFacts & { fiscal_year: number };
  return { ...rest, foreign_exchange: foreign, document_url: row.source_url };
}

/** What the LEI index and the Ministry of Corporate Affairs' register say about one company (sync-unlisted-registers). */
export function useUnlistedRegisters(slug: string) {
  return useQuery<UnlistedRegisters>({
    queryKey: ["unlisted-registers", slug],
    queryFn: async () => {
      const { data, error } = await (supabase.from("unlisted_registers" as never) as ReturnType<typeof supabase.from>)
        .select("source,data,source_url").eq("match_key", slug);
      if (error) throw new Error(`Company registers did not load: ${error.message}`);
      const rows = (data ?? []) as unknown as Array<{ source: string; data: unknown; source_url: string }>;
      const of = (source: string) => rows.find((r) => r.source === source);
      return {
        lei: (of("lei")?.data as LeiRecord | undefined) ?? null, leiUrl: of("lei")?.source_url ?? null,
        mca: (of("mca")?.data as McaRecord | undefined) ?? null, mcaUrl: of("mca")?.source_url ?? null,
        report: annualFacts(of("annual-report")),
      };
    },
    enabled: slug !== "",
    staleTime: 60 * 60_000,
    // An extra, like the details: the page carries on without it.
    retry: 1,
  });
}

/** A company's offer documents filed with SEBI, or null when it has filed none. */
export function useUnlistedIpoFilings(slug: string, name: string | undefined) {
  // The name's first word narrows the list on the server; the company key decides the match.
  const word = name?.match(/[A-Za-z0-9]{3,}/)?.[0];
  return useQuery<PipelineCompany | null>({
    queryKey: ["unlisted-ipo-filings", slug],
    queryFn: async () => (await searchPipeline(word ?? "")).find((c) => companyKey(c.name) === slug) ?? null,
    enabled: slug !== "" && word !== undefined,
    staleTime: 60 * 60_000,
    retry: 1,
  });
}

/**
 * One company's profile (about, strengths and risks, facts, reported valuation, statements),
 * merged across the rows stored for it; null when none has been collected yet. Rows match by
 * ISIN or a name the matcher accepts (stored keys differ a little from our slugs), best match
 * first, and the stored rank (not the hidden source) decides who wins a conflict.
 */
export function useUnlistedProfile(slug: string, isin: string | null | undefined) {
  const filter = profileCandidateFilter(slug, isin);
  return useQuery<Profile | null>({
    queryKey: ["unlisted-profile", slug, isin ?? null],
    queryFn: async () => {
      const { data, error } = await profilesTable().select("isin,name_key,profile,fetched_at").or(filter ?? "");
      if (error) throw new Error(`Company profile did not load: ${error.message}`);
      type Row = { isin: string | null; name_key: string; profile: Profile | null; fetched_at: string | null };
      const found = ((data ?? []) as unknown as Row[]).filter((r) => r.fetched_at && r.profile);
      const rows = rankProfileRows(slug, isin, found);
      return rows.length ? mergeProfiles(rows.map((r) => r.profile as Profile)) : null;
    },
    enabled: filter !== null,
    staleTime: 60 * 60_000,
    retry: 1,
  });
}
