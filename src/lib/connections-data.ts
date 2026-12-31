/** Reads for /connections. The joining and the wording are in connections.ts and connection-facts.ts. */
import { supabase } from "@/integrations/supabase/client";
import { mergeGroup } from "@/lib/company-business";
import { loadCompanyEvents } from "@/lib/company-events";
import { groupOf, loadCompanyLinks } from "@/lib/company-links";
import { nameIndex, type BoardEntry, type ConnectionInput, type GroupEntry, type Names } from "@/lib/connections";
import { loadFilingFacts, type FilingFacts } from "@/lib/filing-facts";
import { foreignParentOf } from "@/lib/foreign-parents";
import type { Deal } from "@/lib/market-data";
import { allPages } from "../../supabase/functions/_shared/paging";
import { memberKey } from "../../supabase/functions/_shared/filing-group";
import type { RelatedPartyLink } from "../../supabase/functions/_shared/filing-links";

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
const DEALS_READ = 500;

export async function loadNames(): Promise<Names> {
  const rows = await allPages<{ symbol: string; name: string }>((from, to) => table("nse_securities").select("symbol,name").order("symbol").range(from, to) as unknown as Page<{ symbol: string; name: string }>);
  return nameIndex(rows);
}

export const loadLinkPairs = () =>
  allPages<Pick<RelatedPartyLink, "filer" | "target" | "target_kind">>((from, to) =>
    table("related_party_links").select("filer,target,target_kind").order("filer").order("target_kind").order("target").range(from, to) as unknown as Page<RelatedPartyLink>);

async function loadDeals(symbol: string): Promise<Deal[]> {
  const { data, error } = await (table("deal_history").select("deal_key,trade_date,kind,symbol,company,client,side,quantity,price")
    .eq("symbol", symbol).in("kind", ["bulk", "block"]).order("trade_date", { ascending: false }).order("deal_key").limit(DEALS_READ) as unknown as Page<Deal>);
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** The yearly report lists the whole group; the half-yearly filing only the companies dealt with. */
export function groupEntries(facts: Pick<FilingFacts, "relatedParties" | "sustainability">): GroupEntry[] {
  const { relatedParties: dealt, sustainability: report } = facts;
  const holdings = report?.data.business?.holdings ?? [];
  const inReport = new Set(holdings.map((h) => memberKey(h.name)));
  return mergeGroup(groupOf(dealt), holdings).flatMap((m): GroupEntry[] => {
    const fromReport = inReport.has(memberKey(m.name));
    const from = fromReport ? report : dealt;
    if (!from) return [];
    return [{ name: m.name, role: m.role, pct: m.pct, period_end: from.period_end, source: { label: fromReport ? "The yearly report" : "The filing at NSE", url: from.source_url } }];
  });
}

export function boardEntries(symbol: string, facts: Pick<FilingFacts, "governance" | "members">): BoardEntry[] {
  const { governance, members } = facts;
  if (!governance) return [];
  const names = new Map(governance.data.directors.flatMap((d) => (d.din ? [[d.din, d.name] as const] : [])));
  return members.flatMap((m): BoardEntry[] => {
    const name = names.get(m.din);
    const symbols = [...new Set(m.symbols)].filter((s) => s !== symbol);
    return name && symbols.length > 0 ? [{ name, slug: m.slug, symbols, source: { label: "The board filing", url: governance.source_url } }] : [];
  });
}

export type Records = Omit<ConnectionInput, "self" | "names"> & {
  /** True when a read failed, so the page says the list may be short. */
  partial: boolean;
};

export async function loadRecords(symbol: string): Promise<Records> {
  const [links, filings, events, deals] = await Promise.allSettled([loadCompanyLinks("stock", symbol), loadFilingFacts(symbol), loadCompanyEvents(symbol), loadDeals(symbol)]);
  const all = [links, filings, events, deals];
  if (all.every((r) => r.status === "rejected")) throw new Error("The records could not be read");
  const facts = filings.status === "fulfilled" ? filings.value : null;
  return {
    links: links.status === "fulfilled" ? links.value : { named: [], namedBy: [] },
    group: facts ? groupEntries(facts) : [],
    board: facts ? boardEntries(symbol, facts) : [],
    foreignParent: foreignParentOf(symbol),
    events: events.status === "fulfilled" ? events.value : { own: [], naming: [] },
    deals: deals.status === "fulfilled" ? deals.value : [],
    partial: all.some((r) => r.status === "rejected"),
  };
}
