import type { createClient } from "npm:@supabase/supabase-js@2";
import { groupMembers } from "../_shared/filing-group.ts";
import { relatedPartyLinks, type DealFiling, type NamedCompany } from "../_shared/filing-links.ts";
import { couldBePerson, withoutRelatives } from "../_shared/filing-privacy.ts";
import type { RelatedParties } from "../_shared/filing-related-parties.ts";
import { allPages } from "../_shared/paging.ts";
import { companyKey } from "../_shared/unlisted-sources.ts";

type Client = ReturnType<typeof createClient>;
type StoredDeals = { symbol: string; kind: string; period_end: string; source_url: string | null; data: RelatedParties };

/** Forty deals a row: a small page keeps each answer well under a megabyte. */
const DEALS_PAGE = 200;
const WRITE_BATCH = 200;
/** A rebuild that finds far fewer links than are stored is a broken read, not companies ending their dealings. */
const MIN_SHARE_OF_STORED = 0.5;

/** The row as it should read today: relatives unnamed and the group listed, whichever parser stored it. */
function refreshed(row: StoredDeals): StoredDeals | null {
  const transactions = row.data.transactions.map((t) => ({ ...t, ...withoutRelatives(t.party, t.relationship) }));
  const unchanged = transactions.every((t, i) => t.party === row.data.transactions[i].party && t.relationship === row.data.transactions[i].relationship);
  const group = row.data.group?.filter((m) => !couldBePerson(m.name)) ?? groupMembers(transactions);
  if (unchanged && group.length === row.data.group?.length) return null;
  return { ...row, data: { ...row.data, transactions, group } };
}

async function refreshStored(supabase: Client, rows: StoredDeals[]): Promise<number> {
  const stale = rows.flatMap((r) => refreshed(r) ?? []);
  for (const row of stale) {
    const { error } = await supabase.from("stock_filing_facts").update({ data: row.data })
      .eq("symbol", row.symbol).eq("kind", "related_parties").eq("period_end", row.period_end);
    if (error) throw new Error(`stock_filing_facts ${row.symbol}: ${error.message}`);
  }
  return stale.length;
}

async function loadCompanies(supabase: Client): Promise<{ stocks: NamedCompany[]; unlisted: NamedCompany[] }> {
  const [stocks, quotes, own] = await Promise.all([
    allPages<{ symbol: string; name: string }>((a, b) => supabase.from("nse_securities").select("symbol,name").order("symbol").range(a, b)),
    allPages<{ company_name: string }>((a, b) => supabase.from("unlisted_market_quotes").select("company_name").order("source").order("match_key").range(a, b)),
    allPages<{ name: string }>((a, b) => supabase.from("unlisted_shares").select("name").eq("is_active", true).order("id").range(a, b)),
  ]);
  const unlisted = new Map<string, NamedCompany>();
  for (const name of [...quotes.map((q) => q.company_name), ...own.map((s) => s.name)]) {
    const key = companyKey(name);
    if (key && !unlisted.has(key)) unlisted.set(key, { key, name });
  }
  if (stocks.length === 0 || unlisted.size === 0) throw new Error("no companies to match deals against");
  return { stocks: stocks.map((s) => ({ key: s.symbol, name: s.name })), unlisted: [...unlisted.values()] };
}

/** Rebuild related_party_links from each company's latest related-party filing. */
export async function syncLinks(supabase: Client) {
  const [rows, { stocks, unlisted }] = await Promise.all([
    allPages<StoredDeals>((a, b) => supabase.from("stock_filing_facts").select("symbol,kind,period_end,source_url,data")
      .eq("kind", "related_parties").order("symbol").order("period_end", { ascending: false }).range(a, b), DEALS_PAGE),
    loadCompanies(supabase),
  ]);
  const cleaned = await refreshStored(supabase, rows);

  const latest = new Map<string, DealFiling>();
  for (const r of rows) {
    if (!latest.has(r.symbol)) latest.set(r.symbol, { symbol: r.symbol, period_end: r.period_end, source_url: r.source_url, transactions: r.data.transactions });
  }
  const links = relatedPartyLinks([...latest.values()], stocks, unlisted);
  const { count, error: countError } = await supabase.from("related_party_links").select("filer", { count: "exact", head: true });
  if (countError) throw new Error(`related_party_links: ${countError.message}`);
  if (links.length < (count ?? 0) * MIN_SHARE_OF_STORED) return { ok: false, filings: latest.size, links: links.length, stored: count, cleaned };

  const updatedAt = new Date().toISOString();
  for (let i = 0; i < links.length; i += WRITE_BATCH) {
    const { error } = await supabase.from("related_party_links")
      .upsert(links.slice(i, i + WRITE_BATCH).map((l) => ({ ...l, updated_at: updatedAt })), { onConflict: "filer,target_kind,target" });
    if (error) throw new Error(`related_party_links: ${error.message}`);
  }
  const { error } = await supabase.from("related_party_links").delete().lt("updated_at", updatedAt);
  if (error) throw new Error(`related_party_links: ${error.message}`);
  return { ok: links.length > 0, filings: latest.size, links: links.length, cleaned };
}
