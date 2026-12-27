import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { SectionHeading } from "@/components/markets/chart-kit";
import CompanyFacts, { LONG_RUN } from "@/components/world/CompanyFacts";
import StocksTable from "@/components/world/StocksTable";
import { WORLD_HREF } from "@/lib/market-pages";
import { getLongRows } from "@/lib/world-instruments";
import { nearestStocks, sectorHref, sectorName, type WorldStock } from "@/lib/world-stocks";

const HOUR = 60 * 60_000;

/** The companies nearest in size in the same sector, wherever they are listed: valuation first, then past returns. */
export default function Peers({ stock }: { stock: WorldStock }) {
  const peers = useQuery({ queryKey: ["world-peers", stock.symbol], queryFn: () => nearestStocks(stock), staleTime: HOUR });
  const symbols = (peers.data ?? []).map((s) => s.symbol);
  const history = useQuery({ queryKey: ["world-peer-returns", stock.symbol], queryFn: () => getLongRows(symbols), enabled: symbols.length > 1, staleTime: HOUR });
  if (!peers.data || peers.data.length < 2) return null;
  const sector = sectorName(stock.sector);
  const returns = (history.data ?? []).filter((r) => r.returns);
  const others = symbols.filter((s) => s !== stock.symbol).slice(0, 3);
  return (
    <section aria-labelledby="peers" className="mt-12 scroll-mt-28">
      <SectionHeading id="peers" title="Similar companies" subtitle={`${sector}, nearest in market value, wherever they are listed.`} />
      <div className="mt-4 space-y-5">
        <StocksTable caption={`Companies like ${stock.name}, valuation`} rows={peers.data} columns={["cap", "year", "pe", "pb", "yield", "margin", "roe"]} withMarket current={stock.symbol} />
        {returns.length > 1 && <CompanyFacts caption={`Companies like ${stock.name}, returns`} rows={returns} columns={LONG_RUN} current={stock.symbol} withMarket companies={peers.data} />}
      </div>
      <p className="mt-3 flex flex-wrap gap-x-6 text-sm">
        <Link to={`${WORLD_HREF}/compare-companies?c=${[stock.symbol, ...others].join(",")}`} className="inline-flex min-h-11 items-center font-medium text-secondary underline-offset-4 hover:underline md:min-h-0">Compare side by side</Link>
        <Link to={sectorHref(stock.sector)} className="inline-flex min-h-11 items-center font-medium text-secondary underline-offset-4 hover:underline md:min-h-0">{sector} worldwide</Link>
      </p>
    </section>
  );
}
