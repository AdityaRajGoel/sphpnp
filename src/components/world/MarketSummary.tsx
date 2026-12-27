import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { SectionHeading } from "@/components/markets/chart-kit";
import Figures from "@/components/world/Figures";
import StockListSection from "@/components/world/StockListSection";
import StocksTable from "@/components/world/StocksTable";
import { istToday } from "@/lib/market-data";
import { marketHref, type Market } from "@/lib/market-pages";
import { addDays } from "@/lib/results-calendar";
import { bigDollars, plain, signed } from "@/lib/world-instruments";
import { MOVERS, breadthOf, resultsBetween, sectorName, type ListedStock } from "@/lib/world-stocks";

const HOUR = 60 * 60_000;
const RESULTS_DAYS = 45;
const more = "inline-flex min-h-11 items-center font-medium text-secondary underline-offset-4 hover:underline md:min-h-0";

const RESULTS_SHOWN = 6;
/** The largest few of those that report, in the order they do. */
const largestSoonest = (stocks: ListedStock[]): ListedStock[] => {
  const largest = new Set([...stocks].sort((a, b) => b.cap_usd - a.cap_usd).slice(0, RESULTS_SHOWN));
  return stocks.filter((s) => largest.has(s));
};

/** A country in figures, its largest companies, the day's biggest moves and who reports next: each the start of a page of its own. */
export default function MarketSummary({ market }: { market: Market }) {
  const base = marketHref(market.slug);
  const today = istToday();
  const lines = useQuery({ queryKey: ["world-breadth", market.slug], queryFn: () => breadthOf({ market: market.slug }), staleTime: HOUR });
  const results = useQuery({ queryKey: ["world-next-results", market.slug, today], queryFn: () => resultsBetween(today, addDays(today, RESULTS_DAYS), market.slug), select: largestSoonest, staleTime: HOUR });
  const all = lines.data?.find((l) => l.sector === null);
  const sectors = (lines.data ?? []).filter((l) => l.sector !== null);
  const [up, down] = MOVERS;
  return (
    <>
      {all && (
        <section aria-labelledby="in-figures" className="mt-12 scroll-mt-28">
          <SectionHeading id="in-figures" title="The market in figures" subtitle={`Over the ${all.companies.toLocaleString("en-IN")} companies on our list.`} />
          <div className="mt-4">
            <Figures label={`${market.label} in figures`} figures={[
              { label: "Worth together", value: bigDollars(all.cap_usd) },
              { label: "Last session", value: signed(all.day, "%", 2), note: `${all.rose} rose, ${all.fell} fell` },
              { label: "Higher than a year ago", value: all.with_year > 0 ? `${Math.round((all.up_year / all.with_year) * 100)}%` : null, note: `${all.up_year} of ${all.with_year} companies` },
              { label: "Middle share over a year", value: signed(all.year_median), note: "Half did better, half worse" },
              { label: "Middle P/E", value: plain(all.pe_median), note: "Of those that made a profit" },
              { label: "Middle dividend yield", value: plain(all.yield_median, "%"), note: "Of those that pay one" },
              ...(sectors.length > 0 ? [{ label: "Largest sector", value: sectorName(sectors[0].sector!), note: `${Math.round((sectors[0].cap_usd / all.cap_usd) * 100)}% of the total value` }] : []),
            ]} />
          </div>
          <p className="mt-3 text-sm"><Link to={`${base}/sectors`} className={more}>All {sectors.length} sectors</Link></p>
        </section>
      )}
      <StockListSection id="largest" title="Largest companies" query={{ market: market.slug, sort: "cap_usd", count: 10 }} columns={["price", "day", "year", "cap", "pe", "yield"]} numbered more={{ to: `${base}/stocks`, label: `All ${market.label} companies, with filters` }} />
      <div className="mt-12 grid gap-x-8 gap-y-12 xl:grid-cols-2">
        <StockListSection id="up" title={up.title} subtitle="Last session." query={{ ...up.query, market: market.slug, count: 5 }} columns={["price", "day", "year"]} more={{ to: `${base}/movers`, label: "All rises" }} className="" />
        <StockListSection id="down" title={down.title} subtitle="Last session." query={{ ...down.query, market: market.slug, count: 5 }} columns={["price", "day", "year"]} more={{ to: `${base}/movers?list=down`, label: "All falls" }} className="" />
      </div>
      {results.data && results.data.length > 0 && (
        <section aria-labelledby="results" className="mt-12 scroll-mt-28">
          <SectionHeading id="results" title="Results due" subtitle="The largest companies that report in the next six weeks." />
          <div className="mt-4"><StocksTable caption={`Results due in ${market.name}`} rows={results.data} columns={["price", "cap", "year", "pe", "results"]} /></div>
          <p className="mt-3 text-sm"><Link to={`${base}/results`} className={more}>{market.label} results calendar</Link></p>
        </section>
      )}
    </>
  );
}
