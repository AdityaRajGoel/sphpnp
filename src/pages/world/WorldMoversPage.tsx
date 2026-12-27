import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { HeaderStat } from "@/components/PageHeader";
import LinkTabs from "@/components/world/LinkTabs";
import StocksTable, { ListNotice } from "@/components/world/StocksTable";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import { useCountryMarket } from "@/hooks/use-country-market";
import { shortDate } from "@/lib/market-data";
import { MOVERS, WORLD_SECTORS, listStocks, moverOf, type Limit, type StockQuery } from "@/lib/world-stocks";
import NotFound from "@/pages/NotFound";

const HOUR = 60 * 60_000;
const SHOWN = 50;
/** Small companies move most, so they would fill every worldwide list. */
const SIZES: { key: string; label: string; min: number }[] = [
  { key: "large", label: "Over $10 billion", min: 10e9 },
  { key: "mid", label: "Over $2 billion", min: 2e9 },
  { key: "all", label: "Any size", min: 0 },
];

/** /global-markets/movers for the world, /global-markets/:market/movers for one country. */
export default function WorldMoversPage() {
  const { market, missing, place } = useCountryMarket();
  const [params, setParams] = useSearchParams();
  const list = moverOf(params.get("list"));
  const fallback = market ? "all" : "large";
  const size = SIZES.find((s) => s.key === (params.get("size") ?? fallback)) ?? SIZES[0];
  const sector = WORLD_SECTORS.find((s) => s.slug === params.get("sector"))?.slug ?? "";
  const limits: Limit[] = [...(list.query.limits ?? []), ...(size.min > 0 ? [{ column: "cap_usd" as const, min: size.min }] : [])];
  const query: StockQuery = { ...list.query, limits, market: market?.slug, sector: sector || undefined, count: SHOWN };
  const found = useQuery({ queryKey: ["world-list", query], queryFn: () => listStocks(query), enabled: !missing, staleTime: HOUR });
  if (missing) return <NotFound />;

  const rows = found.data?.rows;
  const latest = rows?.map((r) => r.as_of).sort().at(-1);
  const address = (patch: Record<string, string>) => {
    const next = { list: list.slug, size: size.key, sector, ...patch };
    return new URLSearchParams(Object.entries(next).filter(([k, v]) => v && !(k === "list" && v === MOVERS[0].slug) && !(k === "size" && v === fallback))).toString();
  };
  const select = "h-11 min-w-0 rounded-md border border-input bg-background px-2 text-sm font-medium md:h-9";
  return (
    <WorldPage
      title={market ? `${market.label} market movers` : "Global market movers"}
      seoTitle={market ? `${market.label} Market Movers: Top Gainers, Losers, Most Traded` : "Global Market Movers: Top Gainers and Losers Worldwide"}
      description={`Shares that rose and fell most in ${place}, the most traded, unusual volume, and companies near a 52-week high or low, with prices in rupees.`}
      market={market}
      crumb="Movers"
      state={stateOf(found)}
      updatedAt={latest}
      stats={latest && <HeaderStat label="Last session" value={shortDate(latest)} />}
    >
      <LinkTabs label="Lists of movers" tabs={MOVERS.map((m) => ({ key: m.slug, label: m.label, to: { search: address({ list: m.slug }) }, current: m.slug === list.slug }))} />
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="list" className="text-h3">{list.title}</h2>
          <p className="text-sm text-muted-foreground">{list.rule}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Company size" value={size.key} onChange={(e) => setParams(address({ size: e.target.value }), { replace: true, preventScrollReset: true })} className={select}>
            {SIZES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          <select aria-label="Sector" value={sector} onChange={(e) => setParams(address({ sector: e.target.value }), { replace: true, preventScrollReset: true })} className={select}>
            <option value="">Every sector</option>
            {WORLD_SECTORS.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
          </select>
        </div>
      </div>
      <div className="mt-4">
        <ListNotice query={{ isLoading: found.isLoading, data: rows }} rows={20} empty="No company fits this list today. Try another size or sector." />
        {rows && rows.length > 0 && <StocksTable caption={list.title} rows={rows} columns={list.columns} withMarket={!market} numberedFrom={1} />}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Up to {SHOWN} companies. Shares that trade less than $2 million a day are left out of every list but the most traded. Markets close at different hours, so the last session is not the same day everywhere.</p>
    </WorldPage>
  );
}
