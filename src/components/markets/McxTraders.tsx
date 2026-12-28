import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { CHART, SectionHeading } from "@/components/markets/chart-kit";
import { mcxName } from "@/lib/mcx-data";
import { mcxTraders, type McxTraderRow } from "@/lib/mcx-options";
import { shortDate } from "@/lib/market-data";

const share = (v: number) => `${v.toFixed(1)}%`;
const crore = (v: number) => v.toLocaleString("en-IN", { maximumFractionDigits: v < 100 ? 1 : 0 });

function SplitBar({ row }: { row: McxTraderRow }) {
  return (
    <span aria-hidden className="flex h-2 w-full min-w-24 overflow-hidden rounded-full" style={{ background: CHART.grid }}>
      <span style={{ width: `${row.own_pct}%`, background: CHART.primary }} />
    </span>
  );
}

/** Whether the day's MCX trading was brokers' own or their clients', and how much of it algorithms placed. */
export default function McxTraders() {
  const { data } = useQuery({ queryKey: ["mcx-traders"], queryFn: mcxTraders, staleTime: 6 * 3_600_000 });
  if (!data?.length) return null;
  return (
    <section aria-labelledby="mcx-traders" className="mt-10">
      <SectionHeading id="mcx-traders" title="Who trades on MCX" subtitle={`Each commodity's traded value on ${shortDate(data[0].trade_date)}, futures and options together, largest first. Options are counted at the full value of the contract, not the premium paid.`} />
      <Card tabIndex={0} role="region" aria-label="Who trades on MCX" className="mt-4 overflow-x-auto p-0">
        <table className="w-full text-sm">
          <caption className="sr-only">Share of each commodity's trading by brokers' own accounts, by clients and by algorithms</caption>
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="sticky left-0 bg-muted px-3 py-2.5 text-left font-medium">Commodity</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium max-sm:px-1.5"><span className="max-sm:sr-only">Traded (</span>₹ crore<span className="max-sm:sr-only">)</span></th>
              <th scope="col" className="hidden w-1/4 px-3 py-2.5 text-left font-medium md:table-cell">Split</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium max-sm:px-1.5">Own<span className="max-sm:sr-only"> account</span></th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium max-sm:hidden">Clients</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium max-sm:pl-1.5"><span aria-hidden="true" className="sm:hidden">By algo</span><span className="max-sm:sr-only">By algorithm</span></th>
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.symbol} className="border-t">
                <th scope="row" className="sticky left-0 bg-card px-3 py-2 text-left font-medium sm:whitespace-nowrap">{mcxName(r.symbol)}</th>
                <td className="px-3 py-2 text-right tabular-nums max-sm:px-1.5">{crore(r.value_crore)}</td>
                <td className="hidden px-3 py-2 md:table-cell"><SplitBar row={r} /></td>
                <td className="px-3 py-2 text-right tabular-nums max-sm:px-1.5">{share(r.own_pct)}</td>
                <td className="px-3 py-2 text-right tabular-nums max-sm:hidden">{share(r.client_pct)}</td>
                <td className="px-3 py-2 text-right tabular-nums max-sm:pl-1.5">{share(r.algo_pct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="mt-2 text-xs text-muted-foreground">
        Own account is brokers trading with their own money; the rest is their clients. Trades placed by algorithms are counted across both. Source: MCX.
      </p>
    </section>
  );
}
