import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { SectionHeading } from "@/components/markets/chart-kit";
import StocksTable, { ListNotice } from "@/components/world/StocksTable";
import { listStocks, type StockColumn, type StockQuery } from "@/lib/world-stocks";

const HOUR = 60 * 60_000;
type Props = {
  id: string;
  title: string;
  subtitle?: string;
  query: StockQuery;
  columns: StockColumn[];
  /** Where the whole list is. */
  more?: { to: string; label: string };
  numbered?: boolean;
  empty?: string;
  className?: string;
};

/** A short list of companies on a page about something wider, with a way to the whole of it. */
export default function StockListSection({ id, title, subtitle, query, columns, more, numbered, empty = "Nothing on this list today.", className = "mt-12" }: Props) {
  const list = useQuery({ queryKey: ["world-list", query], queryFn: () => listStocks(query), staleTime: HOUR });
  const rows = list.data?.rows;
  return (
    <section aria-labelledby={id} className={`min-w-0 scroll-mt-28 ${className}`}>
      <SectionHeading id={id} title={title} subtitle={subtitle} />
      <div className="mt-4">
        <ListNotice query={{ isLoading: list.isLoading, data: rows }} rows={query.count} empty={empty} />
        {rows && rows.length > 0 && <StocksTable caption={title} rows={rows} columns={columns} withMarket={!query.market} numberedFrom={numbered ? 1 : undefined} />}
      </div>
      {more && <p className="mt-3 text-sm"><Link to={more.to} className="inline-flex min-h-11 items-center font-medium text-secondary underline-offset-4 hover:underline md:min-h-0">{more.label}</Link></p>}
    </section>
  );
}
