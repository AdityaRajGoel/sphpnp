import { supabase } from "@/integrations/supabase/client";

/** One listed company beside others in its line of business (listed_company_figures). */
export type PeerFigures = {
  symbol: string; name: string; sub_industry: string | null;
  close: number; change_pct: number | null; market_cap_cr: number | null; pe: number | null;
  high_52: number | null; low_52: number | null; trade_date: string;
};
export type BusinessPeers = { business: string; rows: PeerFigures[]; total: number; rank: number | null };

const PEERS_SHOWN = 8;
/** The largest line of business has about 100 companies. */
const MAX_COMPANIES = 500;
const FIELDS = "symbol,name,sub_industry,close,change_pct,market_cap_cr,pe,high_52,low_52,trade_date";
const table = () => supabase.from("listed_company_figures" as never) as ReturnType<typeof supabase.from>;
const bySize = (a: PeerFigures, b: PeerFigures) => (b.market_cap_cr ?? -1) - (a.market_cap_cr ?? -1);

/** The largest companies in the line of business, with this one always among them. */
export function businessPeers(all: readonly PeerFigures[], symbol: string): BusinessPeers | null {
  const sorted = [...all].sort(bySize);
  const at = sorted.findIndex((r) => r.symbol === symbol);
  const self = sorted[at];
  if (!self?.sub_industry || sorted.length < 2) return null;
  const rows = at < PEERS_SHOWN ? sorted.slice(0, PEERS_SHOWN) : [...sorted.slice(0, PEERS_SHOWN - 1), self];
  return { business: self.sub_industry, rows, total: sorted.length, rank: self.market_cap_cr === null ? null : at + 1 };
}

export async function loadBusinessPeers(symbol: string, business: string): Promise<BusinessPeers | null> {
  const { data, error } = await table().select(FIELDS).eq("sub_industry", business).limit(MAX_COMPANIES);
  if (error) throw new Error(error.message);
  return businessPeers((data ?? []) as unknown as PeerFigures[], symbol);
}

export async function loadFigures(symbols: readonly string[]): Promise<PeerFigures[]> {
  if (symbols.length === 0) return [];
  const { data, error } = await table().select(FIELDS).in("symbol", [...symbols]);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as PeerFigures[]).sort(bySize);
}
