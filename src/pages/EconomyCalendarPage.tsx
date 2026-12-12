import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import DownloadCsv, { type CsvColumn } from "@/components/DownloadCsv";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { EmptyState } from "@/components/markets/chart-kit";
import { istToday } from "@/lib/market-data";
import { isPrerender } from "@/lib/prerender";
import { addDays } from "@/lib/results-calendar";
import { CATEGORY_LABEL, SOURCES, buildCalendar, fetchResultsByDay, type CalCategory, type CalEvent } from "@/lib/economy-calendar";

const WINDOW_DAYS = 90;
const STALE_MS = 10 * 60_000;
const CATEGORIES = Object.keys(CATEGORY_LABEL) as CalCategory[];
const NO_COUNTS = new Map<string, number>();

const CSV_COLUMNS: CsvColumn<CalEvent>[] = [
  { header: "Date", value: (e) => e.date }, { header: "Category", value: (e) => CATEGORY_LABEL[e.category] },
  { header: "Event", value: (e) => e.title }, { header: "Note", value: (e) => e.note },
];

const longDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const FAQ_ITEMS = [
  { q: "Where do these dates come from?", a: "RBI Monetary Policy Committee dates are from the RBI's published schedule for 2026-27. MoSPI release dates are from its Advance Release Calendar for 2026-27. AMFI, NSDL and F&O expiry dates follow each body's regular pattern, and results counts come from the exchanges' board meeting filings. The source for each is linked at the bottom of the page." },
  { q: "Can the dates change?", a: "Yes. MoSPI notes that dates may change and that a release falling on a holiday goes out on the next working day. An F&O expiry that falls on an exchange holiday moves to the previous trading day. AMFI publishes monthly data between the 8th and 10th with no fixed day." },
  { q: "Why are there no RBI dates after February 2027?", a: "The RBI publishes the Monetary Policy Committee schedule one financial year at a time, around March. The 2027-28 dates will be added when it does." },
];

export default function EconomyCalendarPage() {
  const today = istToday();
  const to = addDays(today, WINDOW_DAYS);
  const results = useQuery({ queryKey: ["eco-cal-results", today], queryFn: () => fetchResultsByDay(today, to), staleTime: STALE_MS, enabled: !isPrerender() });
  const [cat, setCat] = useState<"all" | CalCategory>("all");
  const events = useMemo(() => buildCalendar(today, to, results.data ?? NO_COUNTS), [today, to, results.data]);
  const shown = useMemo(() => (cat === "all" ? events : events.filter((e) => e.category === cat)), [events, cat]);
  const days = useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    for (const e of shown) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return [...m.entries()];
  }, [shown]);

  return (
    <DataPageShell
      path="/economy/calendar" crumb="Economy calendar"
      seoTitle="India Economic Calendar: RBI, CPI, IIP, GDP, Expiry"
      seoDescription="Upcoming RBI policy dates, MoSPI CPI, IIP and GDP releases, AMFI and NSDL data, monthly F&O expiries and results counts by day."
      title="Economic and data-release calendar"
      description={`Dated releases for the next ${WINDOW_DAYS} days: RBI policy decisions, MoSPI inflation, output and GDP, AMFI and NSDL data, F&O expiries and results counts.`}
      faq={FAQ_ITEMS}
      actions={<DownloadCsv rows={shown} columns={CSV_COLUMNS} filename="economy-calendar" />}
    >
      <div className="mb-4 flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground" aria-hidden="true">Show</span>
        <div role="group" aria-label="Category" className={`${segmentTrack} max-w-full self-start overflow-x-auto`}>
          {(["all", ...CATEGORIES] as const).map((c) => (
            <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)} className={segmentItem(cat === c)}>{c === "all" ? "All" : CATEGORY_LABEL[c]}</button>
          ))}
        </div>
      </div>

      {results.isLoading && (cat === "all" || cat === "results") && <Skeleton className="mb-3 h-5 w-64" />}
      {results.isError && <p className="mb-3 text-sm text-muted-foreground">Results counts could not be loaded; the other dates are unaffected.</p>}

      {days.length === 0 ? (
        <EmptyState text="Nothing scheduled in this window for this category." />
      ) : (
        <ol className="space-y-3">
          {days.map(([date, list]) => (
            <li key={date}>
              <Card className="p-0">
                <h2 className="border-b border-border/60 px-4 py-2.5 text-sm font-semibold">{longDay(date)}{date === today && <span className="ml-2 font-normal text-muted-foreground">today</span>}</h2>
                <ul>
                  {list.map((e) => (
                    <li key={`${e.category}-${e.title}`} className="flex flex-col gap-0.5 border-b border-border/60 px-4 py-2.5 last:border-0 sm:flex-row sm:items-baseline sm:gap-3">
                      <span className="w-28 shrink-0 text-xs font-medium text-muted-foreground">{CATEGORY_LABEL[e.category]}</span>
                      <div className="min-w-0">
                        {e.href ? <Link to={e.href} className="text-sm font-medium hover:text-secondary hover:underline underline-offset-2">{e.title}</Link> : <span className="text-sm font-medium">{e.title}</span>}
                        {e.note && <p className="text-xs text-muted-foreground">{e.note}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            </li>
          ))}
        </ol>
      )}

      <section className="mt-8 text-sm text-muted-foreground" aria-labelledby="cal-sources">
        <h2 id="cal-sources" className="mb-2 text-lg font-semibold text-foreground">Sources</h2>
        <ul className="list-disc space-y-1 pl-5">
          {Object.values(SOURCES).map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">{s.label}</a></li>)}
        </ul>
        <p className="mt-3">Dates are as published and can change. This is a schedule of data releases, not a forecast of what they will show.</p>
      </section>
    </DataPageShell>
  );
}
