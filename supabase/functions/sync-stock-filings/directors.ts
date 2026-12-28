import type { createClient } from "npm:@supabase/supabase-js@2";
import { buildDirectors, type BoardFiling } from "../_shared/directors.ts";
import type { Governance } from "../_shared/filing-governance.ts";
import { allPages } from "../_shared/paging.ts";
import { nameKey } from "../_shared/site-index.ts";

type Client = ReturnType<typeof createClient>;
type StoredBoard = { symbol: string; period_end: string; source_url: string | null; directors: Governance["directors"] | null; committees: Governance["committees"] | null };

const BOARD_PAGE = 200;
const WRITE_BATCH = 400;
/** A rebuild that finds far fewer people than are stored is a broken read, not boards emptying. */
const MIN_SHARE_OF_STORED = 0.8;

async function newest(supabase: Client, table: string, column: string, kind?: string): Promise<string> {
  let query = supabase.from(table).select(column).order(column, { ascending: false }).limit(1);
  if (kind) query = query.eq("kind", kind);
  const { data, error } = await query;
  if (error) throw new Error(`${table}: ${error.message}`);
  return String((data?.[0] as unknown as Record<string, unknown> | undefined)?.[column] ?? "");
}

/** Each listed company's latest board. */
async function latestBoards(supabase: Client): Promise<BoardFiling[]> {
  const [rows, companies] = await Promise.all([
    allPages<StoredBoard>((a, b) => supabase.from("stock_filing_facts").select("symbol,period_end,source_url,directors:data->directors,committees:data->committees")
      .eq("kind", "governance").order("symbol").order("period_end", { ascending: false }).range(a, b), BOARD_PAGE),
    allPages<{ symbol: string; name: string }>((a, b) => supabase.from("nse_securities").select("symbol,name").order("symbol").range(a, b)),
  ]);
  const names = new Map(companies.map((c) => [c.symbol, c.name]));
  const latest = new Map<string, BoardFiling>();
  for (const r of rows) {
    const company = names.get(r.symbol);
    if (company && !latest.has(r.symbol)) latest.set(r.symbol, { ...r, company, directors: r.directors ?? [], committees: r.committees ?? [] });
  }
  return [...latest.values()];
}

/** Rebuild the directors table, unless no board filing has been read since the last rebuild. */
export async function syncDirectors(supabase: Client, force: boolean) {
  const [filed, built] = await Promise.all([newest(supabase, "stock_filing_facts", "fetched_at", "governance"), newest(supabase, "directors", "updated_at")]);
  if (!force && built && filed <= built) return { ok: true, unchanged: true, built };

  const stored = await allPages<{ din: string; slug: string }>((a, b) => supabase.from("directors").select("din,slug").order("din").range(a, b));
  const boards = await latestBoards(supabase);
  const rows = buildDirectors(boards, new Map(stored.map((s) => [s.din, s.slug])));
  if (rows.length === 0 || rows.length < stored.length * MIN_SHARE_OF_STORED) return { ok: false, companies: boards.length, directors: rows.length, stored: stored.length };

  const updatedAt = new Date().toISOString();
  for (let i = 0; i < rows.length; i += WRITE_BATCH) {
    const { error } = await supabase.from("directors")
      .upsert(rows.slice(i, i + WRITE_BATCH).map((r) => ({ ...r, name_key: nameKey(r.name), updated_at: updatedAt })), { onConflict: "din" });
    if (error) throw new Error(`directors: ${error.message}`);
  }
  // Whoever has left every listed board.
  const { error, count } = await supabase.from("directors").delete({ count: "exact" }).lt("updated_at", updatedAt);
  if (error) throw new Error(`directors: ${error.message}`);
  return { ok: true, companies: boards.length, directors: rows.length, on_several: rows.filter((r) => r.boards > 1).length, left: count ?? 0 };
}
