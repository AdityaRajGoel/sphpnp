import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import WhenNear from "@/components/ui/WhenNear";
import { MonthsBody, MonthsSection } from "@/components/world/MonthByMonthView";
import { monthByMonth, unfinishedMonth, withoutTinyLevels, type MonthTable } from "@/lib/month-by-month";
import { istToday, shortDate } from "@/lib/market-data";
import { getSeries, USD } from "@/lib/moves-together-data";
import { seriesFrom, type Series } from "@/lib/moves-together";
import { NIFTY, type LongStats } from "@/lib/world-instruments";

const HOUR = 60 * 60_000;
/** Held until the block is near the screen: a phone list or a ten-year grid, and the shorter grid without counts. */
const TALL = "min-h-[49rem] md:min-h-[42rem]";
const SHORT = "min-h-[21rem] md:min-h-[19rem]";

const RUPEES = "How the price in rupees changed in each month. These are past months only. They say nothing about the next one.";
const POINTS = "How the index changed in each month, before dividends. These are past months only. They say nothing about the next one.";

const tableOf = (series: Series, asOf: string | null): MonthTable | null => monthByMonth(series, unfinishedMonth(asOf, istToday()));

/** A block whose monthly levels have to be asked for first. */
function Fetched({ symbol, name, subtitle, source }: { symbol: string; name: string; subtitle: string; source: (date: string) => string }) {
  const query = useQuery({ queryKey: ["month-by-month", symbol], queryFn: async () => (await getSeries([symbol])).get(symbol)!, staleTime: HOUR, retry: 1 });
  const stored = query.data;
  // The dollar's levels are rupees per dollar, not a ₹1 lakh series: nothing in them is too small to use.
  const table = stored ? tableOf(symbol === USD ? stored.series : withoutTinyLevels(stored.series), stored.asOf) : null;
  if (stored && !table) return null;
  return (
    <MonthsSection subtitle={subtitle}>
      {table && stored?.asOf ? <MonthsBody table={table} name={name} source={source(shortDate(stored.asOf))} />
        : query.isError ? <Card className="p-6 text-center text-sm text-muted-foreground">The monthly figures could not be loaded. Please try again in a few minutes.</Card>
        : <Skeleton className="h-[41rem] w-full md:h-[36rem]" />}
    </MonthsSection>
  );
}

/** For a page under /global-markets: from the stored rupee levels the page already has. The dollar's own are read by day. */
export default function MonthByMonth({ symbol, name, stats }: { symbol: string; name: string; stats: Pick<LongStats, "growth" | "as_of"> | null }) {
  const table = useMemo(() => (stats?.growth ? tableOf(withoutTinyLevels(seriesFrom(stats.growth)), stats.as_of) : null), [stats]);
  if (symbol === USD) {
    return <WhenNear className={TALL}><Fetched symbol={symbol} name={name} subtitle={RUPEES} source={(date) => `From the dollar rate we store at each day's close, up to ${date}.`} /></WhenNear>;
  }
  if (!table || !stats) return null;
  return (
    <WhenNear key={symbol} className={table.calendar ? TALL : SHORT}>
      <MonthsSection subtitle={RUPEES}>
        <MonthsBody table={table} name={name} source={`From Yahoo Finance monthly prices and exchange rates, worked into rupees, up to ${shortDate(stats.as_of)}.`} />
      </MonthsSection>
    </WhenNear>
  );
}

type IndexDay = { trade_date: string; close: number | null };

/** For an Indian index page: the Nifty 50 from its ten-year series, the rest from NSE's daily closes. */
export function IndexMonths({ indexName, name, days }: { indexName: string; name: string; days: IndexDay[] | undefined }) {
  const daily = useMemo(() => {
    const series = new Map((days ?? []).flatMap((d): [string, number][] => (d.close && Number(d.close) > 0 ? [[d.trade_date.slice(0, 7), Number(d.close)]] : [])));
    const asOf = days?.at(-1)?.trade_date ?? null;
    const table = tableOf(series, asOf);
    return table && asOf ? { table, asOf } : null;
  }, [days]);
  if (indexName === "NIFTY 50") {
    return <WhenNear className={TALL}><Fetched symbol={NIFTY} name={name} subtitle={POINTS} source={(date) => `From Yahoo Finance prices for the index, up to ${date}.`} /></WhenNear>;
  }
  if (!daily) return null;
  return (
    <WhenNear key={indexName} className={daily.table.calendar ? TALL : SHORT}>
      <MonthsSection subtitle={POINTS}>
        <MonthsBody table={daily.table} name={name} source={`From NSE's daily index closes, up to ${shortDate(daily.asOf)}.`} />
      </MonthsSection>
    </WhenNear>
  );
}
