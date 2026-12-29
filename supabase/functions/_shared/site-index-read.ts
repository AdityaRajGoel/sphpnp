// Reads the tables behind the list of names (site-index.ts makes the rows).
import { allPages } from "./paging.ts";
import type { SiteSources } from "./site-index.ts";

// deno-lint-ignore no-explicit-any
type Sb = any;
type Instrument = { symbol: string; market: string; slug: string; name: string; kind: string | null };
/** Markets whose entries are not companies. */
const ASSET_CLASSES = new Set(["currencies", "crypto", "commodities", "bonds", "etfs"]);
const INDEX_DAYS = 10;

export async function readSiteSources(sb: Sb): Promise<SiteSources> {
  const read = <T>(table: string, columns: string, order: string) =>
    allPages<T>((from, to) => sb.from(table).select(columns).order(order).range(from, to));
  const since = new Date(Date.now() - INDEX_DAYS * 86_400_000).toISOString().slice(0, 10);
  const [listed, sizes, funds, companies, instruments, indexRows, etfs, goldBonds, pensions, trusts, ipos, quotes, own, directors, bonds] = await Promise.all([
    read<{ symbol: string; name: string }>("nse_securities", "symbol,name", "symbol"),
    read<{ symbol: string; market_cap_cr: number | null }>("stock_lite_metrics", "symbol,market_cap_cr", "symbol"),
    read<SiteSources["funds"][number]>("mf_schemes", "slug,scheme_name,fund_category,amc,nav_date,nse_symbol", "scheme_code"),
    read<SiteSources["foreign"][number]>("world_stocks", "symbol,market,slug,name,cap_usd", "symbol"),
    read<Instrument>("world_instruments", "symbol,market,slug,name,kind:stats->row->>kind", "symbol"),
    allPages<{ index_name: string }>((from, to) => sb.from("index_valuation_daily").select("index_name").gte("trade_date", since).order("trade_date").order("index_name").range(from, to)),
    read<SiteSources["etfs"][number]>("etf_overview", "symbol,name,tracks,value", "symbol"),
    read<{ symbol: string }>("nse_gold_bonds", "symbol", "symbol"),
    read<SiteSources["pensions"][number]>("nps_scheme_returns", "*", "scheme_id"),
    read<SiteSources["trusts"][number]>("trust_overview", "symbol,name,kind,turnover_lacs", "symbol"),
    read<SiteSources["ipos"][number]>("ipos", "slug,name,board", "slug"),
    read<{ company_name: string }>("unlisted_market_quotes", "company_name", "id"),
    read<{ name: string }>("unlisted_shares", "name", "id"),
    read<SiteSources["directors"][number]>("directors", "slug,name,boards,company:seats->0->>company", "slug"),
    read<SiteSources["bonds"][number]>("nse_bond_issuers", "issuer,bonds", "issuer"),
  ]);
  const cap = new Map(sizes.map((s) => [s.symbol, s.market_cap_cr]));
  const known = new Set(companies.map((c) => c.symbol));
  const pages = instruments.filter((i) => i.slug && i.kind && !known.has(i.symbol));
  const isCompany = (i: Instrument) => i.kind === "price" && !ASSET_CLASSES.has(i.market);
  return {
    stocks: listed.map((s) => ({ ...s, market_cap_cr: cap.get(s.symbol) ?? null })),
    funds, etfs, goldBonds, pensions, trusts, ipos, directors, bonds,
    foreign: [...companies, ...pages.filter(isCompany).map((i) => ({ ...i, cap_usd: null }))],
    markets: pages.filter((i) => !isCompany(i)).map((i) => ({ symbol: i.symbol, market: i.market, name: i.name, path: `/global-markets/${i.market}/${i.slug}` })),
    indices: [...new Set(indexRows.map((r) => r.index_name))],
    unlisted: [...new Set([...quotes.map((q) => q.company_name), ...own.map((o) => o.name)])],
  };
}
