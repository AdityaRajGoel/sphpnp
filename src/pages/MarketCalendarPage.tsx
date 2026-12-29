import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarPlus } from "lucide-react";
import DataPageShell from "@/components/DataPageShell";
import DaySection, { SeeAlso } from "@/components/calendar/DaySection";
import DayStrip from "@/components/calendar/DayStrip";
import FilterChips from "@/components/calendar/FilterChips";
import Sources from "@/components/calendar/Sources";
import { useMarketCalendar } from "@/components/calendar/useMarketCalendar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { Skeleton } from "@/components/ui/skeleton";
import { byDate, filterKinds, parseShow, showParam, type Entry, type Kind } from "@/lib/market-calendar";
import { toIcs } from "@/lib/market-calendar-ics";

const FAQ = [
  { q: "What is an ex-date?", a: "It is the day a share starts trading without the dividend, bonus, split or rights offer. Only those who held the share before that day receive it." },
  { q: "Why are some dates marked as expected?", a: "The company or exchange has not fixed them yet. This is common for foreign results dates, IPO allotment and listing days, and monthly mutual fund data." },
  { q: "Why do later weeks look empty?", a: "Companies usually announce a board meeting or ex-date only a few weeks ahead. More dates appear here as they are announced." },
  { q: "How do I put these dates in my phone calendar?", a: "Choose what you want to see, then press Add to calendar. It downloads a file that most calendar apps can open. The file does not update itself." },
];

function download(entries: Entry[]) {
  const url = URL.createObjectURL(new Blob([toIcs(entries, new Date())], { type: "text/calendar;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: "market-calendar.ics" });
  link.click();
  URL.revokeObjectURL(url);
}

/** /calendar: every dated event of the next 30 days, across assets, day by day. */
export default function MarketCalendarPage() {
  const [params, setParams] = useSearchParams();
  const show = useMemo(() => parseShow(params.get("show")), [params]);
  const { today, entries, calendar, loading } = useMarketCalendar();
  const shown = useMemo(() => filterKinds(entries, show), [entries, show]);
  const days = useMemo(() => byDate(shown), [shown]);
  const state = calendar.isError ? "failed" : loading ? "loading" : "ready";

  const setShow = (next: Kind[]) => setParams((prev) => {
    const out = new URLSearchParams(prev);
    if (next.length) out.set("show", showParam(next));
    else out.delete("show");
    return out;
  }, { replace: true });

  return (
    <DataPageShell
      path="/calendar" title="Market calendar" crumb="Market calendar" faq={FAQ}
      seoTitle="Market Calendar: Results, Dividends, IPOs and Expiry Dates"
      seoDescription="The next 30 days in one place: company results, ex-dividend dates, bonus and splits, IPO dates, RBI policy, holidays, F&O expiries and bond repayments."
      description="Every date we hold for the next 30 days, day by day: results, dividends, IPOs, economy releases, holidays, expiries and bond repayments. A payout goes to those who held the share before its ex-date."
      actions={<Button variant="outline" size="sm" className="h-11" disabled={state !== "ready" || shown.length === 0} onClick={() => download(shown)}><CalendarPlus className="h-4 w-4" aria-hidden="true" />Add to calendar</Button>}
    >
      <div data-list-state={state}>
        <FilterChips show={show} onChange={setShow} />
        {state === "loading" && <div className="mt-6 space-y-4" aria-busy="true"><LoadingNotice label="Loading the calendar" /><Skeleton className="h-[40rem] w-full" /></div>}
        {state === "failed" && (
          <Card className="mt-6 p-6 text-sm text-muted-foreground">
            <span>The calendar could not be loaded right now.</span>
            <Button variant="outline" size="sm" className="ml-3 h-11" onClick={() => void calendar.refetch()}>Try again</Button>
          </Card>
        )}
        {state === "ready" && (
          <>
            {!!calendar.data?.failed.length && <Card className="mt-6 p-4 text-sm">Some dates could not be loaded, so this list is not complete. Please try again shortly.</Card>}
            <DayStrip today={today} days={days} />
            {[...days].map(([date, list]) => <DaySection key={date} date={date} today={date === today} entries={list} />)}
          </>
        )}
        <SeeAlso />
        <Sources asOf={calendar.data?.asOf ?? {}} />
      </div>
    </DataPageShell>
  );
}
