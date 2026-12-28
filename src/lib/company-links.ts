import { supabase } from "@/integrations/supabase/client";
import type { LinkKind, RelatedPartyLink } from "../../supabase/functions/_shared/filing-links";
import { groupMembers, memberKey, type GroupMember } from "../../supabase/functions/_shared/filing-group";
import type { RelatedParties } from "../../supabase/functions/_shared/filing-related-parties";
import type { Filed } from "@/lib/filing-facts";
import { companyName, withInitials } from "@/lib/names";

/** Dealings between companies on this site (related_party_links, rebuilt nightly by sync-stock-filings). */
export type CompanyLinks = {
  /** Companies this one names in its own filing: only listed companies file, so empty for an unlisted one. */
  named: RelatedPartyLink[];
  /** Other listed companies whose filings name this one, largest dealings first. */
  namedBy: RelatedPartyLink[];
};

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
/** The most any company has is about 60. */
const MAX_LINKS = 500;
const FIELDS = "filer,filer_name,target_kind,target,target_name,relationship,deals,by_subsidiary,period_end,source_url";

export const dealtAmount = (link: RelatedPartyLink): number => link.deals.reduce((sum, d) => sum + d.amount, 0);

export async function loadCompanyLinks(kind: LinkKind, id: string): Promise<CompanyLinks> {
  const read = async (query: ReturnType<ReturnType<typeof table>["select"]>) => {
    const { data, error } = await query.limit(MAX_LINKS);
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as RelatedPartyLink[];
  };
  const [named, namedBy] = await Promise.all([
    kind === "stock" ? read(table("related_party_links").select(FIELDS).eq("filer", id)) : Promise.resolve([]),
    read(table("related_party_links").select(FIELDS).eq("target_kind", kind).eq("target", id)),
  ]);
  return { named, namedBy: [...namedBy].sort((a, b) => dealtAmount(b) - dealtAmount(a)) };
}

export const linkHref = (kind: LinkKind, id: string): string =>
  kind === "stock" ? `/stock/${encodeURIComponent(id)}` : `/unlisted-space/${encodeURIComponent(id)}`;

/** A page on this site for a company named in a filing, or null. */
export type PageFinder = (name: string) => string | null;

export function pageFinder(links: readonly RelatedPartyLink[]): PageFinder {
  const pages = new Map(links.map((l) => [memberKey(l.target_name.replace(/\bunlisted shares?\b/i, " ")), linkHref(l.target_kind, l.target)]));
  return (name) => pages.get(memberKey(name.replace(/^\s*m\/s\.?\s*/i, ""))) ?? null;
}

/** "Tata Power Company Limited" -> "Tata Power Company": the legal suffix says nothing in a list of companies. */
export const shortCompanyName = (name: string): string =>
  withInitials(companyName(name.replace(/&amp;/g, "&").trim())).replace(/(?:\s+(?:limited|ltd\.?|private|pvt\.?))+$/i, "")
    // "SMP Automotive Interiors (Beijing) Co., Ltd." leaves "Co.," behind.
    .replace(/\s+co\.?,$/i, "");

/** Parent, subsidiaries, associates and ventures; worked out from the stored deals when the row predates the list. */
export const groupOf = (filing: Filed<RelatedParties> | null | undefined): GroupMember[] =>
  filing ? filing.data.group ?? groupMembers(filing.data.transactions) : [];
