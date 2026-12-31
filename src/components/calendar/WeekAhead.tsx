import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { Skeleton } from "@/components/ui/skeleton";
import { byDate, countLines, largestNames, tradingDaysFrom, type Entry } from "@/lib/market-calendar";
import { dayMonth, weekdayShort } from "./format";
import { useMarketCalendar } from "./useMarketCalendar";

const DAYS = 5;
const NAMES = 3;
const GRID = "mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5";

function Day({ date, entries }: { date: string; entries: Entry[] }) {
  const lines = countLines(entries);
  return (
    <Card className="min-h-64 p-4 text-sm">
      <h3 className="flex items-baseline justify-between gap-2 font-semibold"><span>{weekdayShort(date)}</span><time dateTime={date} className="tabular-nums">{dayMonth(date)}</time></h3>
      {lines.length === 0 && <p className="mt-2 text-muted-foreground">Nothing dated yet</p>}
      <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
      <ul className="mt-2">
        {largestNames(entries, NAMES).map((e) => (
          <li key={e.id}>{e.href && <Link to={e.href} translate="no" className="inline-flex min-h-11 items-center font-medium underline-offset-4 hover:text-secondary hover:underline">{e.name}</Link>}</li>
        ))}
      </ul>
    </Card>
  );
}

/** The next five trading days in brief. Self-contained: place it anywhere with room for a full-width section. */
export default function WeekAhead() {
  const { today, entries, calendar, loading } = useMarketCalendar();
  const days = byDate(entries);
  return (
    <section aria-labelledby="week-ahead">
      <SectionHeader compact id="week-ahead" title="The week ahead" description="Dated events on the next five trading days, with the largest companies named."
        action={<Link to="/calendar" className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4 hover:text-secondary">Full market calendar</Link>} />
      {calendar.isError ? (
        <Card className="mt-4 p-5 text-sm text-muted-foreground">The week ahead could not be loaded right now.</Card>
      ) : (
        <div className={GRID} aria-busy={loading}>
          {tradingDaysFrom(today, DAYS).map((d) => (loading ? <Skeleton key={d} className="h-64 w-full" /> : <Day key={d} date={d} entries={days.get(d) ?? []} />))}
        </div>
      )}
      {!!calendar.data?.failed.length && <p role="status" className="mt-3 text-sm text-muted-foreground">Some dates could not be loaded, so this list is not complete.</p>}
    </section>
  );
}
