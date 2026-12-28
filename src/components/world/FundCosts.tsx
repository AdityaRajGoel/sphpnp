import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SectionHeading } from "@/components/markets/chart-kit";
import { useStackTable } from "@/hooks/use-stack-table";
import { shortDate } from "@/lib/market-data";
import { instrumentPath, marketItems, type Market } from "@/lib/market-pages";
import { FUND_SORTS, getFundRows, sortFunds, type FundSort } from "@/lib/world-funds";
import { bigDollars, plain } from "@/lib/world-instruments";

const HOUR = 60 * 60_000;
/** Rows shown before "Show all". */
const ROWS_SHOWN = 12;

/** Every fund on the page beside the others: yearly cost, size, payout and age. */
export default function FundCosts({ market }: { market: Market }) {
  const stackRef = useStackTable();
  const [sort, setSort] = useState<FundSort>("assets");
  const [all, setAll] = useState(false);
  const symbols = useMemo(() => marketItems(market).map((i) => i.symbol), [market]);
  const { data } = useQuery({ queryKey: ["world-funds", market.slug], queryFn: () => getFundRows(symbols), staleTime: HOUR });
  const rows = useMemo(() => sortFunds(data ?? [], sort), [data, sort]);
  if (rows.length === 0) return null;
  const shown = all || rows.length <= ROWS_SHOWN + 3 ? rows : rows.slice(0, ROWS_SHOWN);
  return (
    <section aria-labelledby="costs" className="mt-12 scroll-mt-28">
      <SectionHeading id="costs" title="Cost and size" subtitle="What each fund takes a year and how much money it runs. Tap a heading to sort." />
      <Card className="mt-4 overflow-x-auto p-0">
        <table ref={stackRef} className="stack-table w-full text-sm">
          <caption className="sr-only">Yearly cost, size and yield of US-listed exchange-traded funds</caption>
          <thead className="bg-muted/40 text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2.5 text-left font-medium">Fund</th>
              {FUND_SORTS.map((s) => (
                <th key={s.key} scope="col" aria-sort={sort === s.key ? s.order : undefined} className="px-3 py-2.5 text-right font-medium last:pr-4">
                  <button type="button" title={s.title} aria-pressed={sort === s.key} onClick={() => setSort(s.key)} className={`-my-2 inline-flex min-h-8 min-w-8 items-center justify-end underline-offset-4 hover:underline ${sort === s.key ? "font-semibold text-foreground" : ""}`}>{s.label}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map(({ symbol, name, fund }) => (
              <tr key={symbol} className="border-t hover:bg-muted/30">
                <th scope="row" className="px-4 py-2 text-left font-normal"><Link to={instrumentPath(symbol) ?? "#"} className="font-semibold underline-offset-4 hover:text-secondary hover:underline">{name}</Link><span className="ml-2 whitespace-nowrap text-xs text-muted-foreground">{symbol}</span></th>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{plain(fund.cost, "%", 2)}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{bigDollars(fund.assets)}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{plain(fund.yield_pct, "%", 2)}</td>
                <td className="whitespace-nowrap px-3 py-2 pr-4 text-right tabular-nums">{fund.since ? shortDate(fund.since) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {shown.length < rows.length && <Button variant="outline" className="mt-3" onClick={() => setAll(true)}>Show all {rows.length}</Button>}
      <p className="mt-2 text-xs text-muted-foreground">The cost is taken out of the fund's price a little each day. Size counts every class of the fund's shares together.</p>
    </section>
  );
}
