/** Where else on the site a company turns up: themes, commodities, indices, ETFs and its bonds. */
import { supabase } from "@/integrations/supabase/client";
import { loadOwnBonds } from "@/lib/bond-company";
import { linesFor } from "@/lib/commodity-companies";
import { etfName, etfPath, loadEtfs } from "@/lib/etf-page";
import { stockEtfs } from "@/lib/index-followers";
import { istToday } from "@/lib/market-data";
import { INDEX_NAMES, indexPath, indexTitle } from "@/lib/market-lists";
import { themesOf } from "@/lib/themes";
import { themePath } from "@/data/themes";
import { catalogItem, instrumentPath, marketBySlug, marketItems } from "../../supabase/functions/_shared/market-catalog";
import { bondSearchPath } from "../../supabase/functions/_shared/site-index";

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;

export type ExtraLink = { name: string; to: string };
/** `source` says which list or filing the line rests on. */
export type ExtraLine = { kind: "themes" | "commodities" | "indices" | "etfs" | "bonds"; label: string; links: ExtraLink[]; source: string };

export const themeLinks = (symbol: string): ExtraLink[] =>
  [...new Map(themesOf(symbol).map((m) => [m.theme.slug, { name: m.theme.title, to: themePath(m.theme.slug) }])).values()];

export function commodityLinks(subIndustry: string | null): ExtraLink[] {
  const market = marketBySlug("commodities");
  if (!subIndustry || !market) return [];
  return marketItems(market).flatMap(({ symbol }) => {
    const to = linesFor(symbol).includes(subIndustry) ? instrumentPath(symbol) : null;
    const item = catalogItem(symbol);
    return to && item ? [{ name: item.name, to }] : [];
  });
}

async function subIndustryOf(symbol: string): Promise<string | null> {
  const { data, error } = await table("company_profiles").select("sub_industry").eq("symbol", symbol).limit(1);
  if (error) throw new Error(error.message);
  return ((data ?? [])[0] as unknown as { sub_industry: string | null } | undefined)?.sub_industry ?? null;
}

async function indicesOf(symbol: string): Promise<string[]> {
  const { data, error } = await table("index_constituents").select("index_name").eq("symbol", symbol);
  if (error) throw new Error(error.message);
  const held = new Set(((data ?? []) as unknown as { index_name: string }[]).map((r) => r.index_name));
  return INDEX_NAMES.filter((n) => held.has(n));
}

async function commodityLine(symbol: string): Promise<ExtraLine[]> {
  const line = await subIndustryOf(symbol);
  const links = commodityLinks(line);
  return links.length > 0 ? [{ kind: "commodities", label: "Commodities in its line of business", links, source: "BSE's industry classification. A line of business, not an effect of the price." }] : [];
}

async function indexLines(symbol: string): Promise<ExtraLine[]> {
  const names = await indicesOf(symbol);
  if (names.length === 0) return [];
  const etfs = stockEtfs(names, await loadEtfs());
  const indices: ExtraLine = { kind: "indices", label: "Indices it is in", source: "NSE's index member lists.", links: names.map((n) => ({ name: indexTitle(n), to: indexPath(n) })) };
  const funds: ExtraLine = { kind: "etfs", label: "ETFs that follow those indices", source: "NSE's list of ETFs.", links: etfs.map(({ etf }) => ({ name: etfName(etf), to: etfPath(etf.symbol) })) };
  return etfs.length > 0 ? [indices, funds] : [indices];
}

async function bondLine(symbol: string): Promise<ExtraLine[]> {
  const own = await loadOwnBonds(symbol, istToday(), 1);
  if (!own) return [];
  return [{ kind: "bonds", label: "Its listed bonds", source: "NSE's list of bonds.", links: own.issuers.map((i) => ({ name: i, to: bondSearchPath(i) })) }];
}

/** Each line is an extra: one that cannot be read is left out. */
export async function loadExtras(symbol: string): Promise<ExtraLine[]> {
  const themes = themeLinks(symbol);
  const read = await Promise.allSettled([commodityLine(symbol), indexLines(symbol), bondLine(symbol)]);
  return [
    ...(themes.length > 0 ? [{ kind: "themes" as const, label: "Themes", links: themes, source: "Its own filings and notices, as each theme page shows." }] : []),
    ...read.flatMap((r) => (r.status === "fulfilled" ? r.value : [])),
  ];
}
