import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { HeaderStat } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionHeading } from "@/components/markets/chart-kit";
import GlobalCuesSection from "@/components/markets/GlobalCuesSection";
import WorldMarketsSection from "@/components/markets/WorldMarketsSection";
import BreadthTable, { type BreadthLine } from "@/components/world/BreadthTable";
import LongRunChart from "@/components/world/LongRunChart";
import MarketDirectory from "@/components/world/MarketDirectory";
import StockListSection from "@/components/world/StockListSection";
import StocksTable from "@/components/world/StocksTable";
import WorldPage from "@/components/world/WorldPage";
import { istToday, shortDate } from "@/lib/market-data";
import { WORLD_HREF } from "@/lib/market-pages";
import { addDays } from "@/lib/results-calendar";
import { MOVERS, listHref, marketBreadths, resultsBetween, sectorBreadths, sectorHref, sectorName, type Limit } from "@/lib/world-stocks";

const HOUR = 60 * 60_000;
const LARGE: Limit = { column: "cap_usd", min: 10e9 };
const LARGE_NOTE = "Companies worth over $10 billion, last session.";
const RESULTS_DAYS = 7;
const RESULTS_SHOWN = 8;
const FAQS = [
  { q: "Which markets are covered?", a: "The stock markets of 31 countries and regions outside India, with crypto, currencies, commodities, US government bonds and US-listed ETFs. Each country has its own pages for companies, movers, sectors, results dates and the economy. India has its own part of the site." },
  { q: "How many companies are there?", a: "More than 4,000: the 1,000 largest in the United States, 200 in each other large market and up to 100 in the rest. Each has a page with its price in rupees, valuation, accounts, dividends and past returns." },
  { q: "Why look at world markets before the Indian open?", a: "US markets close after India does, and Asian markets open before it, so their moves, the dollar, US yields and oil are the overnight news an Indian session opens on." },
  { q: "Are these prices live?", a: "The index board refreshes through the day, a few minutes behind the exchanges. A country's companies are collected after its exchange has closed. They are for information, not for placing orders." },
];

const SECTOR_TOTALS = { queryKey: ["world-sector-totals"], queryFn: sectorBreadths, staleTime: HOUR };

function Sectors() {
  const { data: totals, isLoading } = useQuery(SECTOR_TOTALS);
  if (!isLoading && !totals) return null;
  const data = totals?.map((l): BreadthLine => ({ ...l, key: l.sector, name: sectorName(l.sector), href: sectorHref(l.sector) }));
  return (
    <section aria-labelledby="sectors" className="mt-12 scroll-mt-28">
      <SectionHeading id="sectors" title="Sectors worldwide" subtitle="The middle figure is the median company. Tap a heading to sort." />
      <div className="mt-4">{data ? <BreadthTable caption="Sectors worldwide" first="Sector" lines={data} /> : <Skeleton className="h-[34rem] w-full" />}</div>
    </section>
  );
}

function NextResults() {
  const today = istToday();
  const { data } = useQuery({ queryKey: ["world-next-results", today], queryFn: () => resultsBetween(today, addDays(today, RESULTS_DAYS)), staleTime: HOUR });
  const rows = [...(data ?? [])].sort((a, b) => b.cap_usd - a.cap_usd).slice(0, RESULTS_SHOWN);
  if (data && rows.length === 0) return null;
  return (
    <section aria-labelledby="results" className="mt-12 scroll-mt-28">
      <SectionHeading id="results" title="Results in the next week" subtitle={data ? `The largest of ${data.length} companies due to report.` : undefined} />
      <div className="mt-4">{data ? <StocksTable caption="Results in the next week" rows={rows} columns={["price", "cap", "year", "pe", "results"]} withMarket /> : <Skeleton className="h-96 w-full" />}</div>
      <p className="mt-3 text-sm"><Link to={`${WORLD_HREF}/results`} className="inline-flex min-h-11 items-center font-medium text-secondary underline-offset-4 hover:underline md:min-h-0">The next eight weeks, day by day</Link></p>
    </section>
  );
}

/** /global-markets - the way in to every market outside India, and what the world did in its last session. */
export default function GlobalMarketsPage() {
  const totals = useQuery({ queryKey: ["world-breadth", "all"], queryFn: marketBreadths, staleTime: HOUR });
  // By sector, where a company listed in two countries counts once.
  const companies = (useQuery(SECTOR_TOTALS).data ?? []).reduce((sum, l) => sum + l.companies, 0);
  const latest = totals.data?.map((l) => l.as_of).sort().at(-1);
  const [up, down] = MOVERS;
  return (
    <WorldPage
      title="Global markets"
      seoTitle="Global Markets Today: Indices, Stocks and Sectors"
      description="Stock markets of 31 countries for Indian investors: indices, thousands of companies with prices in rupees, movers, sectors, results dates and a free global screener."
      crumb="World today"
      state="ready"
      updatedAt={latest}
      stats={companies > 0 && latest && (
        <>
          <HeaderStat label="Markets" value={totals.data!.length} />
          <HeaderStat label="Companies" value={companies.toLocaleString("en-IN")} />
          <HeaderStat label="Prices to" value={shortDate(latest)} />
        </>
      )}
      faq={FAQS}
    >
      <MarketDirectory />
      <div className="mt-12"><WorldMarketsSection /></div>
      <div className="mt-12 grid gap-x-8 gap-y-12 xl:grid-cols-2">
        <StockListSection id="up" title={up.title} subtitle={LARGE_NOTE} query={{ ...up.query, limits: [...up.query.limits!, LARGE], count: 6 }} columns={["price", "day", "year"]} more={{ to: `${WORLD_HREF}/movers`, label: "All rises" }} className="" />
        <StockListSection id="down" title={down.title} subtitle={LARGE_NOTE} query={{ ...down.query, limits: [...down.query.limits!, LARGE], count: 6 }} columns={["price", "day", "year"]} more={{ to: `${WORLD_HREF}/movers?list=down`, label: "All falls" }} className="" />
      </div>
      <StockListSection id="largest" title="The world's largest companies" subtitle="Each counted once, on its home exchange." query={{ sort: "cap_usd", count: 10 }} columns={["price", "day", "year", "cap", "pe"]} numbered more={{ to: listHref("largest-companies"), label: "The largest hundred" }} />
      <Sectors />
      <NextResults />
      <div className="mt-12"><GlobalCuesSection /></div>
      <section aria-labelledby="long-run" className="mt-12 scroll-mt-28">
        <SectionHeading id="long-run" title="The long run" subtitle="Up to ten years of daily closes, with the annualised change." />
        <div className="mt-4"><LongRunChart /></div>
      </section>
      {/* Links to this address from before 28 Dec 2026 end here. */}
      <Card id="invest-abroad" className="mt-12 scroll-mt-28 p-5">
        <h2 className="text-h3">Invest abroad from India</h2>
        <p className="mt-1 max-w-prose text-sm text-muted-foreground">US stocks and ETFs through India INX Global Access in GIFT City, or Indian mutual funds that hold foreign shares. What each costs, and the rules on sending money abroad.</p>
        <p className="mt-3 text-sm"><Link to={`${WORLD_HREF}/invest`} className="inline-flex min-h-11 items-center font-medium text-secondary underline-offset-4 hover:underline md:min-h-0">How to invest abroad</Link></p>
      </Card>
    </WorldPage>
  );
}
