import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoadingNotice } from "@/components/ui/loading-notice";
import SectionHeader from "@/components/ui/section-header";
import { Skeleton } from "@/components/ui/skeleton";
import { filedDay } from "@/lib/filing-facts";
import type { InsiderNet } from "@/lib/insider-board";
import { loadTotals, money, windowStart, type Summary, type Totals } from "@/lib/insider-trades-page";

type Days = 7 | 30;

function Figures({ title, s }: { title: string; s: Summary }) {
  return (
    <Card className="p-4">
      <h3 className="font-semibold">{title}</h3>
      <dl className="mt-3 grid grid-cols-2 gap-4 text-sm">
        {([["Bought more than sold", s.companiesBought, s.netBought], ["Sold more than bought", s.companiesSold, s.netSold]] as const).map(([label, count, value]) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="mt-1 tabular-nums">
              <span className="block text-lg font-semibold">{`Companies: ${count.toLocaleString("en-IN")}`}</span>
              <span className="block">{`Net ${money(value)}`}</span>
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function Board({ title, rows, names }: { title: string; rows: InsiderNet[]; names: Map<string, string> }) {
  return (
    <Card className="p-0">
      <h3 className="border-b px-4 py-3 font-semibold">{title}</h3>
      {rows.length === 0 && <p className="px-4 py-3 text-sm text-muted-foreground">No company in these days.</p>}
      <ol className="divide-y text-sm">
        {rows.map((r) => (
          <li key={r.symbol} className="flex items-center justify-between gap-4 px-4 py-1">
            <Link to={`/stock/${encodeURIComponent(r.symbol)}`} translate="no" className="inline-flex min-h-11 min-w-0 items-center underline decoration-border underline-offset-4 hover:text-secondary">{names.get(r.symbol) ?? r.symbol}</Link>
            <span className="shrink-0 font-medium tabular-nums">{money(Math.abs(r.net))}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function Loaded({ totals }: { totals: Totals }) {
  const [days, setDays] = useState<Days>(7);
  const { week, month, today, names, newest } = totals;
  const shown = days === 7 ? week : month;
  return (
    <>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Figures title="Last 7 days" s={week} />
        <Figures title="Last 30 days" s={month} />
      </div>
      <div role="group" aria-label="Period for the company lists" className="mt-6 flex flex-wrap gap-2">
        {([7, 30] as const).map((d) => <Button key={d} variant={d === days ? "default" : "outline"} aria-pressed={d === days} className="min-h-11" onClick={() => setDays(d)}>{`Companies, last ${d} days`}</Button>)}
      </div>
      <p className="mt-3 text-sm text-muted-foreground">{`Trades dated ${filedDay(windowStart(today, days))} to ${filedDay(today)}. Trades left out after the price check: ${shown.leftOut.toLocaleString("en-IN")}.`}</p>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <Board title="Bought more than sold" rows={shown.buying} names={names} />
        <Board title="Sold more than bought" rows={shown.selling} names={names} />
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {newest && `Source: NSE insider trading disclosures. Newest one counted was disclosed on ${filedDay(newest)}. `}
        {`Only purchases and sales of equity shares in the market are counted. A trade is left out when its price per share is more than 40% away from that day's NSE close, or there is no close to check it against. The same trade filed twice is counted once. The newest days can still fill up, because filings arrive after the trade.`}
      </p>
    </>
  );
}

/** Which companies saw net market buying or selling by insiders, over 7 and 30 days. */
export default function TotalsSection() {
  const totals = useQuery({ queryKey: ["insider-trades-totals"], queryFn: () => loadTotals(), staleTime: 30 * 60_000 });
  return (
    <section aria-labelledby="totals" className="mt-8">
      <SectionHeader compact id="totals" title="Bought and sold in the market" description="For each company, what insiders bought minus what they sold." />
      <div className="min-h-[93rem] md:min-h-[48rem]">
        {totals.isPending && <><LoadingNotice label="Adding up the trades" /><Skeleton className="mt-4 h-[36rem] w-full" /></>}
        {totals.isError && <Card className="mt-4 p-6 text-sm text-muted-foreground">The totals could not be loaded. Please try again shortly.</Card>}
        {totals.data && <Loaded totals={totals.data} />}
      </div>
    </section>
  );
}
