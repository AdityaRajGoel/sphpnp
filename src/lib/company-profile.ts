import { supabase } from "@/integrations/supabase/client";
import { directorKind, normalizeWebUrl, type Auditor, type DirectorKind } from "../../supabase/functions/_shared/company-profile";

export { directorKind, normalizeWebUrl };
export type { DirectorKind };

/** Shape of public.company_profiles (migration 20261211170000), as the About card reads it. */
export type CompanyProfileRow = {
  symbol: string; bse_code: string; isin: string | null; website_url: string | null; registered_address: string | null;
  ir_email: string | null; registrar_name: string | null; registrar_email: string | null; registrar_website: string | null;
  cin: string | null; listing_date: string | null; market_lot: number | null; auditors: Auditor[]; secretarial_auditor: string | null;
  sector: string | null; industry: string | null; industry_group: string | null; sub_industry: string | null; updated_at: string; checked_at: string;
};
export type DirectorRow = { position: number; name: string; designation: string };
export type CompanyProfileData = { profile: CompanyProfileRow; directors: DirectorRow[] };

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;

/** The stored profile and board for one symbol; null until the weekly BSE pass has reached it. */
export async function loadCompanyProfile(symbol: string): Promise<CompanyProfileData | null> {
  const [profile, directors] = await Promise.all([
    table("company_profiles").select("*").eq("symbol", symbol).maybeSingle(),
    table("company_directors").select("position,name,designation").eq("symbol", symbol).order("position"),
  ]);
  if (profile.error) throw new Error(profile.error.message);
  if (directors.error) throw new Error(directors.error.message);
  if (!profile.data) return null;
  return { profile: profile.data as unknown as CompanyProfileRow, directors: (directors.data ?? []) as unknown as DirectorRow[] };
}

/** Sector > industry > group > sub-industry with the empty and repeated levels dropped. */
export function industryPath(p: Pick<CompanyProfileRow, "sector" | "industry" | "industry_group" | "sub_industry">): string[] {
  const levels = [p.sector, p.industry, p.industry_group, p.sub_industry].filter((v): v is string => !!v);
  return levels.filter((v, i) => i === 0 || v.toLowerCase() !== levels[i - 1].toLowerCase());
}

/** The company's own site, re-checked at render (the stored value was checked at ingest, this guards a bad row). */
export const companyHref = (url: string | null): string | undefined => (url ? normalizeWebUrl(url) ?? undefined : undefined);

/** "www.ril.com" for a link's visible text. */
export const displayHost = (url: string): string => url.replace(/^https?:\/\//i, "").replace(/\/$/, "");

export const KIND_LABEL: Record<DirectorKind, string | null> = {
  executive: "Executive", independent: "Independent", "non-executive": "Non-executive", director: null, officer: "Officer",
};
