import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { Skeleton } from "@/components/ui/skeleton";
import type { SectorPair } from "@/data/sector-pairs";
import { signedPercent } from "@/lib/format-market";
import type { MetricRow } from "@/lib/screener-metrics";
import { indianMedians, loadLargestForeign, pairForIndia } from "@/lib/sector-pairs";
import { bigDollars, plain } from "@/lib/world-instruments";
import { marketLabel, sectorBreadths, sectorHref, sectorName, stockHref } from "@/lib/world-stocks";
import { fullDate } from "./format";

const HOUR = 60 * 60_000;
const dash = (v: number | null, show: (v: number) => string): string => (v === null ? "Not held" : show(v));

function Block({ pair, rows }: { pair: SectorPair; rows: MetricRow[] }) {
  const world = useQuery({ queryKey: ["world-sector-totals"], queryFn: sectorBreadths, staleTime: HOUR });
  const largest = useQuery({ queryKey: ["sector-largest-foreign", pair.world], queryFn: () => loadLargestForeign(pair.world), staleTime: HOUR });
  const india = useMemo(() => indianMedians(rows), [rows]);
  const own = world.data?.find((l) => l.sector === pair.world);
  const name = sectorName(pair.world);
  const loading = world.isPending || largest.isPending;
  const lines = own ? [
    { label: "Middle P/E", here: dash(india.pe, (v) => v.toFixed(1)), there: plain(own.pe_median) },
    { label: "Middle price change in a year", here: dash(india.year, (v) => signedPercent(v, 1)), there: dash(own.year_median, (v) => signedPercent(v, 1)) },
    { label: "Middle dividend yield", here: dash(india.dividendYield, (v) => `${v.toFixed(2)}%`), there: dash(own.yield_median, (v) => `${v.toFixed(2)}%`) },
  ] : [];
  return (
    <section aria-labelledby="sector-abroad" className="mt-8">
      <SectionHeader compact id="sector-abroad" title="The same sector abroad" description="The middle company is the median: half are higher and half lower." />
      <div className="mt-3 min-h-[42rem] md:min-h-[21rem]">
        {loading ? <Skeleton className="h-[42rem] w-full md:h-[21rem]" /> : !own ? (
          <Card className="p-4 text-sm text-muted-foreground">The world figures could not be loaded. Please try again shortly.</Card>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            <Card className="min-w-0 p-4">
              <table className="w-full text-sm">
                <caption className="sr-only">Indian and world sector side by side</caption>
                <thead className="text-xs text-muted-foreground">
                  <tr><th scope="col" className="py-1 text-left font-medium">Figure</th><th scope="col" className="py-1 text-right font-medium">India</th><th scope="col" className="py-1 text-right font-medium">{`World: ${name}`}</th></tr>
                </thead>
                <tbody>
                  {lines.map((l) => <tr key={l.label} className="border-t"><th scope="row" className="py-2 pr-2 text-left font-normal text-muted-foreground">{l.label}</th><td className="py-2 text-right font-semibold tabular-nums">{l.here}</td><td className="py-2 pl-2 text-right font-semibold tabular-nums">{l.there}</td></tr>)}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-muted-foreground">{`India: ${india.companies} companies we track on NSE${india.pricedOn ? `, prices as of ${fullDate(india.pricedOn)}` : ""}. World: ${own.companies} companies listed outside India, ${fullDate(own.as_of)}, from Yahoo Finance. World price changes are in each company's home currency.`}</p>
              {pair.note && <p className="mt-1 text-xs text-muted-foreground">{pair.note}</p>}
            </Card>
            <Card className="min-w-0 p-4">
              <h3 className="text-sm font-semibold">Largest foreign companies</h3>
              {largest.isError && <p className="mt-2 text-sm text-muted-foreground">Could not be loaded just now.</p>}
              <ul className="mt-1 divide-y text-sm">
                {(largest.data ?? []).map((s) => (
                  <li key={s.symbol} className="flex items-center justify-between gap-3">
                    <Link to={stockHref(s)} className="inline-flex min-h-11 min-w-0 items-center underline-offset-4 hover:text-secondary hover:underline"><span translate="no" className="truncate">{s.name}</span></Link>
                    <span className="shrink-0 text-right text-xs tabular-nums text-muted-foreground"><span className="block">{marketLabel(s.market)}</span><span className="block">{bigDollars(s.cap_usd)}</span></span>
                  </li>
                ))}
              </ul>
              <Link to={sectorHref(pair.world)} className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4 hover:text-secondary">{`${name} companies worldwide`}</Link>
            </Card>
          </div>
        )}
      </div>
    </section>
  );
}

/** On an Indian sector page: the matching world sector. Nothing for sectors with no honest match. */
export default function SectorAbroad({ sector, rows }: { sector: string; rows: MetricRow[] }) {
  const pair = pairForIndia(sector);
  return pair ? <Block pair={pair} rows={rows} /> : null;
}
