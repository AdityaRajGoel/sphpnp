import { supabase } from "@/integrations/supabase/client";
import { shortCompanyName } from "@/lib/company-links";

/**
 * The IPO pipeline: companies that have filed offer documents with SEBI, one
 * row each, rebuilt daily by sync-ipo-pipeline from SEBI's filings lists.
 */
export type PipelineStage = "drhp_filed" | "udrhp_filed" | "rhp_filed" | "launched";

export type PipelineFiling = {
  kind: "drhp" | "udrhp" | "addendum" | "corrigendum" | "rhp" | "prospectus" | "other";
  detail: string;
  filed_on: string;
  url: string;
  extra_links: { label: string; url: string }[];
};

export type PipelineCompany = {
  key: string;
  name: string;
  stage: PipelineStage;
  first_filed_on: string;
  latest_filed_on: string;
  ipo_slug: string | null;
  filings: PipelineFiling[];
  /** Its share page here, once listed (20261230150000_ipo_pipeline_links.sql). */
  symbol?: string | null;
  links?: PipelineLink[];
};

export type PipelineLink =
  | { kind: "unlisted"; path: string }
  | { kind: "group"; symbol: string; company: string; role: "subsidiary" | "associate" | "joint venture" | "parent" };

const GROUP_WORDS: Record<Extract<PipelineLink, { kind: "group" }>["role"], string> = {
  subsidiary: "Subsidiary of", associate: "Associate of", "joint venture": "Joint venture of", parent: "Parent of",
};

/** Where else the company appears here: "Subsidiary of Coal India". */
export function pipelineLinks(c: Pick<PipelineCompany, "symbol" | "links">): { to: string; label: string; name?: string }[] {
  return [
    ...(c.symbol ? [{ to: `/stock/${encodeURIComponent(c.symbol)}`, label: "Share page" }] : []),
    ...(c.links ?? []).map((l) => (l.kind === "unlisted"
      ? { to: l.path, label: "Unlisted company page" }
      : { to: `/stock/${encodeURIComponent(l.symbol)}`, label: GROUP_WORDS[l.role], name: shortCompanyName(l.company) })),
  ].filter((l) => l.label && l.to.startsWith("/"));
}

export const STAGE_LABEL: Record<PipelineStage, string> = {
  drhp_filed: "DRHP filed",
  udrhp_filed: "Updated DRHP filed",
  rhp_filed: "RHP filed - opening soon",
  launched: "Launched",
};

/** What a filing is, in words: SEBI's own detail where it gave one. */
export const FILING_LABEL: Record<PipelineFiling["kind"], string> = {
  drhp: "Draft red herring prospectus (DRHP)",
  udrhp: "Updated DRHP",
  addendum: "Addendum",
  corrigendum: "Corrigendum",
  rhp: "Red herring prospectus (RHP)",
  prospectus: "Prospectus",
  other: "Filing",
};

export type PipelineView = "pipeline" | "launched" | "all";

/** Companies still on their way to market - the view the page opens on. */
const IN_PIPELINE: ReadonlySet<PipelineStage> = new Set(["drhp_filed", "udrhp_filed", "rhp_filed"]);

export function filterPipeline(companies: PipelineCompany[], view: PipelineView, query: string): PipelineCompany[] {
  const q = query.trim().toLowerCase();
  return companies.filter((c) => {
    if (view === "pipeline" && !IN_PIPELINE.has(c.stage)) return false;
    if (view === "launched" && c.stage !== "launched") return false;
    return q === "" || c.name.toLowerCase().includes(q);
  });
}

export function pipelineCounts(companies: PipelineCompany[]): Record<PipelineView, number> {
  const inPipeline = companies.filter((c) => IN_PIPELINE.has(c.stage)).length;
  return { pipeline: inPipeline, launched: companies.length - inPipeline, all: companies.length };
}

/** Only web links are rendered - these URLs come from SEBI's listing. */
export const isSebiUrl = (url: string) => /^https:\/\/www\.sebi\.gov\.in\//.test(url);

const pipelineTable = () => supabase.from("ipo_pipeline" as never) as ReturnType<typeof supabase.from>;
const PIPELINE_FIELDS = "*";

/** Companies whose name contains `word` (letters and digits only). */
export async function searchPipeline(word: string): Promise<PipelineCompany[]> {
  if (!/^[A-Za-z0-9]+$/.test(word)) return [];
  const { data, error } = await pipelineTable().select(PIPELINE_FIELDS).ilike("name", `%${word}%`).limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as PipelineCompany[];
}

/** One IPO's filings with SEBI, or null when it never filed there (SME issues file with the exchange). */
export async function pipelineForIpo(slug: string): Promise<PipelineCompany | null> {
  const { data, error } = await pipelineTable().select(PIPELINE_FIELDS).eq("ipo_slug", slug).limit(1);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as PipelineCompany[])[0] ?? null;
}

/** Addenda and corrigenda on SEBI's site, newest first. */
export function documentChanges(company: Pick<PipelineCompany, "filings"> | null): PipelineFiling[] {
  return (company?.filings ?? [])
    .filter((f) => (f.kind === "addendum" || f.kind === "corrigendum") && isSebiUrl(f.url))
    .sort((a, b) => b.filed_on.localeCompare(a.filed_on));
}

export async function getPipeline(): Promise<PipelineCompany[]> {
  const { data, error } = await pipelineTable()
    .select(PIPELINE_FIELDS)
    .order("latest_filed_on", { ascending: false })
    .limit(1000);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as PipelineCompany[];
}
