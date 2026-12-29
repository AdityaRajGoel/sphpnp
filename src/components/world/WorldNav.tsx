import { useLocation, useNavigate } from "react-router-dom";
import TabRow, { type Tab } from "@/components/TabRow";
import { LISTS, hasStocks, listHref } from "@/lib/world-stocks";
import { ASSET_TABS, MARKETS, MARKET_REGIONS, MARKET_TABS, WORLD_HREF, marketHref, regionMarkets, type Market, type MarketTab } from "@/lib/market-pages";

export const WORLD_TABS: Tab[] = [
  { label: "World today", href: WORLD_HREF },
  { label: "Screener", href: `${WORLD_HREF}/screener` },
  { label: "Movers", href: `${WORLD_HREF}/movers` },
  { label: "Sectors", href: `${WORLD_HREF}/sectors`, under: `${WORLD_HREF}/sectors/` },
  { label: "Results", href: `${WORLD_HREF}/results` },
  { label: "Lists", href: listHref(LISTS[0].slug), under: `${WORLD_HREF}/lists/` },
  { label: "Investors", href: `${WORLD_HREF}/investors`, under: `${WORLD_HREF}/investors/` },
  { label: "Economies", href: `${WORLD_HREF}/economy` },
  { label: "Compare countries", href: `${WORLD_HREF}/compare` },
  { label: "Compare companies", href: `${WORLD_HREF}/compare-companies` },
  { label: "Moves together", href: `${WORLD_HREF}/moves-together` },
  { label: "Indian shares abroad", href: `${WORLD_HREF}/indian-shares-abroad` },
  { label: "Invest from India", href: `${WORLD_HREF}/invest` },
];

const TAB_LABELS: Record<MarketTab, string> = { stocks: "Companies", movers: "Movers", sectors: "Sectors", results: "Results", economy: "Economy" };
/** The pages one country has. Markets without a company list have an overview and an economy. */
export function countryTabs(market: Market): Tab[] {
  const tabs = MARKET_TABS.filter((t) => (t === "economy" ? !!market.worldBank : hasStocks(market.slug)));
  return [{ label: "Overview", href: marketHref(market.slug) }, ...tabs.map((t) => ({ label: TAB_LABELS[t], href: `${marketHref(market.slug)}/${t}` }))];
}

/** An asset class's overview and the pages beside it. */
export const assetTabs = (market: Market): Tab[] => [{ label: "Overview", href: marketHref(market.slug) }, ...(ASSET_TABS[market.slug] ?? []).map((t) => ({ label: t.label, href: `${marketHref(market.slug)}/${t.slug}` }))];

/** Goes to a country, keeping the kind of page the reader is on: from US movers to Japan's movers. */
function MarketPicker({ current }: { current: string | null }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const last = pathname.split("/").at(-1) as MarketTab;
  const tab = MARKET_TABS.includes(last) ? last : null;
  const go = (slug: string) => {
    const market = MARKETS.find((m) => m.slug === slug);
    if (!market) return navigate(slug === "india" ? marketHref(slug) : WORLD_HREF);
    const keep = tab && countryTabs(market).some((t) => t.href.endsWith(`/${tab}`));
    navigate(keep ? `${marketHref(slug)}/${tab}` : marketHref(slug));
  };
  return (
    <label className="flex min-w-0 items-center gap-2 text-sm">
      <span className="shrink-0 text-muted-foreground">Market</span>
      <select value={current ?? ""} onChange={(e) => go(e.target.value)} className="h-11 min-w-0 max-w-full rounded-md border border-input bg-background px-2 text-sm font-medium md:h-9">
        <option value="">Whole world</option>
        {MARKET_REGIONS.map((r) => (
          <optgroup key={r.id} label={r.label}>
            {regionMarkets(r.id).map((m) => <option key={m.slug} value={m.slug}>{m.label}</option>)}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

/** The bar every page under /global-markets carries: the world's pages, a way to any market, and the pages of the country or asset class it is about. */
export default function WorldNav({ market = null }: { market?: Market | null }) {
  const tabs = !market ? [] : market.type === "country" ? countryTabs(market) : assetTabs(market);
  return (
    <div className="mb-8 border-b">
      <div className="flex flex-col gap-x-8 gap-y-2 border-b md:flex-row md:items-center md:justify-between">
        <TabRow label="Global markets" tabs={WORLD_TABS} className="md:flex-1" />
        <div className="max-md:pb-3"><MarketPicker current={market?.slug ?? null} /></div>
      </div>
      {market && tabs.length > 1 && (
        <div className="flex items-center gap-5">
          <span className="shrink-0 text-sm font-semibold max-sm:hidden">{market.label}</span>
          <TabRow label={market.label} tabs={tabs} className="flex-1" />
        </div>
      )}
    </div>
  );
}
