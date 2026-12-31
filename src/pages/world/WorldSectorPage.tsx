import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { HeaderStat } from "@/components/PageHeader";
import { SectionHeading } from "@/components/markets/chart-kit";
import BreadthTable, { type BreadthLine } from "@/components/world/BreadthTable";
import SectorInIndia from "@/components/world/SectorInIndia";
import LinkTabs from "@/components/world/LinkTabs";
import StockListSection from "@/components/world/StockListSection";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import { WORLD_HREF, marketHref } from "@/lib/market-pages";
import { bigDollars, plain, signed } from "@/lib/world-instruments";
import { MOVERS, WORLD_SECTORS, breadthOf, hasStocks, marketLabel, sectorBreadths, sectorHref, type Limit } from "@/lib/world-stocks";
import NotFound from "@/pages/NotFound";

const HOUR = 60 * 60_000;
const LARGE: Limit = { column: "cap_usd", min: 5e9 };
/** A sector of two or three companies in a country has no typical figure. */
const MIN_COMPANIES = 3;

/** /global-markets/sectors/:sector - one of the eleven sectors across every country. */
export default function WorldSectorPage() {
  const { sector: slug } = useParams();
  const sector = WORLD_SECTORS.find((s) => s.slug === slug);
  const world = useQuery({ queryKey: ["world-sector-totals"], queryFn: sectorBreadths, enabled: !!sector, staleTime: HOUR });
  const countries = useQuery({
    queryKey: ["world-sector-countries", slug],
    queryFn: async (): Promise<BreadthLine[]> => (await breadthOf({ sector: slug! })).filter((l) => l.companies >= MIN_COMPANIES && hasStocks(l.market))
      .map((l) => ({ ...l, key: l.market, name: marketLabel(l.market), href: `${marketHref(l.market)}/stocks?sector=${slug}` })),
    enabled: !!sector,
    staleTime: HOUR,
  });
  if (!sector) return <NotFound />;

  const own = world.data?.find((l) => l.sector === sector.slug);
  const lower = sector.name.toLowerCase();
  const [up, down] = MOVERS;
  return (
    <WorldPage
      title={`${sector.name} companies worldwide`}
      seoTitle={`${sector.name} Stocks Worldwide: Largest Companies and P/E`}
      description={`The world's largest ${lower} companies with prices in rupees, the day's biggest moves, and how the sector compares by country on size, returns, P/E and yield.`}
      crumb={sector.name}
      parent={{ name: "Sectors", url: `${WORLD_HREF}/sectors` }}
      state={stateOf(world)}
      updatedAt={own?.as_of}
      stats={own && (
        <>
          <HeaderStat label="Companies" value={own.companies.toLocaleString("en-IN")} />
          <HeaderStat label="Worth together" value={bigDollars(own.cap_usd)} />
          <HeaderStat label="Last session" value={signed(own.day, "%", 2)} />
          <HeaderStat label="Middle P/E" value={plain(own.pe_median)} />
          <HeaderStat label="Middle share, year" value={signed(own.year_median)} />
        </>
      )}
    >
      <LinkTabs label="Sectors" tabs={WORLD_SECTORS.map((s) => ({ key: s.slug, label: s.name, to: sectorHref(s.slug), current: s.slug === sector.slug }))} />
      <StockListSection id="largest" title="Largest companies" query={{ sector: sector.slug, sort: "cap_usd", count: 25 }} columns={["price", "day", "year", "cap", "pe", "yield"]} numbered more={{ to: `${WORLD_HREF}/screener?sector=${sector.slug}`, label: `All ${lower} companies on the screener` }} className="mt-8" />
      <StockListSection id="up" title={up.title} subtitle="Companies worth over $5 billion, last session." query={{ ...up.query, limits: [...up.query.limits!, LARGE], sector: sector.slug, count: 5 }} columns={up.columns} more={{ to: `${WORLD_HREF}/movers?sector=${sector.slug}`, label: "More rises" }} />
      <StockListSection id="down" title={down.title} subtitle="Companies worth over $5 billion, last session." query={{ ...down.query, limits: [...down.query.limits!, LARGE], sector: sector.slug, count: 5 }} columns={down.columns} more={{ to: `${WORLD_HREF}/movers?list=down&sector=${sector.slug}`, label: "More falls" }} />
      <SectorInIndia sector={sector.slug} />
      {countries.data && countries.data.length > 0 && (
        <section aria-labelledby="countries" className="mt-12 scroll-mt-28">
          <SectionHeading id="countries" title="By country" subtitle="Countries with at least three such companies on our list. Tap a heading to sort." />
          <div className="mt-4"><BreadthTable caption={`${sector.name} by country`} first="Country" lines={countries.data} /></div>
        </section>
      )}
    </WorldPage>
  );
}
