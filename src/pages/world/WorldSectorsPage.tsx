import { useQuery } from "@tanstack/react-query";
import { HeaderStat } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import BreadthTable, { type BreadthLine } from "@/components/world/BreadthTable";
import MarketPrices from "@/components/world/MarketPrices";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import { useCountryMarket } from "@/hooks/use-country-market";
import { shortDate } from "@/lib/market-data";
import { getMarketBoard, marketHref } from "@/lib/market-pages";
import { breadthOf, sectorBreadths, sectorHref, sectorName } from "@/lib/world-stocks";
import NotFound from "@/pages/NotFound";

const HOUR = 60 * 60_000;

/** /global-markets/sectors for the world, /global-markets/:market/sectors for one country. */
export default function WorldSectorsPage() {
  const { market, missing, place } = useCountryMarket();
  const lines = useQuery({
    queryKey: ["world-sectors", market?.slug ?? "all"],
    queryFn: async (): Promise<BreadthLine[]> => {
      const rows = market ? (await breadthOf({ market: market.slug })).filter((l) => l.sector !== null) : await sectorBreadths();
      return rows.map((l) => ({ ...l, key: l.sector!, name: sectorName(l.sector!), href: market ? `${marketHref(market.slug)}/stocks?sector=${l.sector}` : sectorHref(l.sector!) }));
    },
    enabled: !missing,
    staleTime: HOUR,
  });
  // The US has a fund for each sector, with live prices and returns: they say how a sector moved over a month or a year.
  const funds = market?.groups.filter((g) => g.id === "sectors") ?? [];
  const board = useQuery({ queryKey: ["market-board", market?.slug], queryFn: () => getMarketBoard(market!.slug), enabled: funds.length > 0, staleTime: 5 * 60_000, retry: 1 });
  if (missing) return <NotFound />;

  const latest = lines.data?.map((l) => l.as_of).sort().at(-1);
  return (
    <WorldPage
      title={market ? `${market.label} sectors` : "World stock market sectors"}
      seoTitle={market ? `${market.label} Stock Market Sectors: Size, Returns and P/E` : "World Stock Market Sectors: Size, Returns and P/E"}
      description={`The eleven stock market sectors in ${place}: how each moved in the last session and over a year, how large it is, and its typical P/E and dividend yield.`}
      market={market}
      crumb="Sectors"
      state={stateOf(lines)}
      updatedAt={latest}
      stats={latest && <HeaderStat label="Prices to" value={shortDate(latest)} />}
    >
      {lines.isLoading ? <Skeleton className="h-[38rem] w-full" /> : !lines.data ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">The sectors could not be loaded. Please try again in a few minutes.</Card>
      ) : (
        <BreadthTable caption={`Sectors in ${place}`} first="Sector" lines={lines.data} />
      )}
      <p className="mt-3 text-xs text-muted-foreground">Counted over the companies on our list{market ? "" : ", each once, on its home exchange"}. The middle figure is the median: half the companies are above it and half below. Tap a heading to sort.</p>
      {market && funds.length > 0 && board.data && <div className="mt-12"><MarketPrices market={market} board={board.data} groups={funds} /></div>}
    </WorldPage>
  );
}
