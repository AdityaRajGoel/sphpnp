import { decodeEntities } from "@/lib/ipo";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Header from "@/components/Header";
import PageHeader from "@/components/PageHeader";
import Footer from "@/components/Footer";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import SEOHead from "@/components/SEOHead";
import StockTicker from "@/components/StockTicker";
import WhatsAppButton from "@/components/WhatsAppButton";
import FAQ from "@/components/FAQ";
import SeasonTotals from "@/components/results/SeasonTotals";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { EmptyState } from "@/components/markets/chart-kit";
import { istToday, shortDate } from "@/lib/market-data";
import { isPrerender } from "@/lib/prerender";
import {
  TYPE_FILTERS, TYPE_LABEL, addDays, fetchFoSymbols, fetchSymbolsWithPastResults, fetchWeekEvents, filterEvents, filtersToParams, groupByDay, parseFilters, weekDays,
  type CalendarItem, type EventFilters,
} from "@/lib/results-calendar";

const SEARCH_DEBOUNCE_MS = 300;
const STALE_MS = 10 * 60_000;
const NO_EVENTS: CalendarItem[] = [];
const NO_SYMBOLS = new Set<string>();

const FAQ_ITEMS = [
  { q: "What is a board meeting date for results?", a: "Listed companies must tell the exchange in advance when their board will meet to approve quarterly results. This calendar lists those dates as published by NSE and BSE; a company can reschedule, and a rescheduled meeting shows up under its new date." },
  { q: "When do companies announce quarterly results?", a: "SEBI gives a listed company 45 days after each quarter ends to report it, and 60 days for the March quarter. Most results land in the second half of the month after the quarter ends, so the calendar is busiest in January, April, July and October." },
  { q: "Why are some events labelled Other?", a: "The exchanges publish the purpose of each meeting as free text. Results, dividends, bonus issues, splits, buybacks, AGMs and fund raising are recognised; anything else, such as approving an employee stock option scheme, is grouped as Other." },
  { q: "Does a dividend or bonus date on this page mean one has been declared?", a: "No. A board meeting date means the board will consider the matter. Whether a dividend, bonus or split is declared is known only from the company's announcement after the meeting." },
];

function Segmented({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground" aria-hidden="true">{label}</span>
      <div role="group" aria-label={label} className={`${segmentTrack} max-w-full overflow-x-auto`}>{children}</div>
    </div>
  );
}

const weekdayShort = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" });
const dayNumber = (iso: string) => Number(iso.slice(8));
const longDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function EventRow({ e, past }: { e: CalendarItem; past: boolean }) {
  return (
    <li className="flex flex-col gap-1 border-b border-border px-4 py-3 last:border-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        {e.symbol ? (
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-3">
            <Link to={`/stock/${encodeURIComponent(e.symbol)}`} className="min-h-11 py-2 text-sm font-semibold hover:text-secondary hover:underline underline-offset-2 md:min-h-0 md:py-0">
              {e.company}<span className="ml-2 font-normal text-muted-foreground">{e.symbol}</span>
            </Link>
            {past && (
              <Link to={`/stock/${encodeURIComponent(e.symbol)}#reactions-heading`} aria-label={`Price around past results: ${e.company}`} className="inline-flex min-h-11 items-center text-xs font-medium text-secondary underline-offset-2 hover:underline md:min-h-0">
                Price around past results
              </Link>
            )}
          </span>
        ) : (
          <span className="text-sm font-semibold">{e.company}</span>
        )}
        <span className="text-xs text-muted-foreground">{e.types.map((t) => TYPE_LABEL[t]).join(" · ")}</span>
      </div>
      <p className="text-sm text-muted-foreground">{e.purpose}</p>
      {e.detail && <p className="line-clamp-2 text-xs text-muted-foreground" title={decodeEntities(e.detail)}>{decodeEntities(e.detail)}</p>}
    </li>
  );
}

/** /results-calendar: board-meeting dates for results and other corporate events, by day of the week. */
export default function ResultsCalendarPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const live = !isPrerender();
  const today = istToday();
  const filters = useMemo(() => parseFilters(searchParams, today), [searchParams, today]);
  const [term, setTerm] = useState(filters.q);

  const update = useCallback((patch: Partial<EventFilters & { day: string }>) => {
    setSearchParams((prev) => filtersToParams({ ...parseFilters(prev, today), ...patch }, today), { replace: true });
  }, [setSearchParams, today]);

  useEffect(() => {
    if (term.trim() === filters.q.trim()) return;
    const id = setTimeout(() => update({ q: term }), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [term, filters.q, update]);

  const days = weekDays(filters.day);
  const week = useQuery({ queryKey: ["results-calendar", days[0]], queryFn: () => fetchWeekEvents(filters.day), staleTime: STALE_MS, enabled: live });
  const fo = useQuery({ queryKey: ["fo-symbols"], queryFn: fetchFoSymbols, staleTime: 60 * STALE_MS, enabled: live && filters.fo });

  const foPending = filters.fo && fo.isPending && live;
  const byDay = useMemo(() => groupByDay(filterEvents(week.data ?? NO_EVENTS, filters, fo.data ?? NO_SYMBOLS)), [week.data, filters, fo.data]);
  const dayEvents = byDay.get(filters.day) ?? NO_EVENTS;
  const resultSymbols = dayEvents.flatMap((e) => (e.symbol && e.types.includes("results") ? [e.symbol] : []));
  const past = useQuery({ queryKey: ["past-results", ...resultSymbols], queryFn: () => fetchSymbolsWithPastResults(resultSymbols), staleTime: STALE_MS, enabled: resultSymbols.length > 0 });
  const weekTotal = [...byDay.values()].reduce((n, d) => n + d.length, 0);
  const loading = !live || week.isPending || foPending;
  const crumbs = [{ name: "Home", url: "/" }, { name: "Market Pulse", url: "/market-pulse" }, { name: "Results and events calendar" }];

  return (
    <div className="min-h-svh bg-background">
      <SEOHead
        title="Results Calendar: Quarterly Results Dates and Events"
        description="Which listed companies hold board meetings for quarterly results, dividends, bonus, splits and buybacks this week, by day, with an F&O-only filter."
        breadcrumbs={crumbs}
        faqItems={FAQ_ITEMS.map((f) => ({ question: f.q, answer: f.a }))}
      />
      <Header />
      <StockTicker />
      <VisibleBreadcrumbs items={crumbs} />
      <main className="container mx-auto px-4 py-8 max-sm:pt-4" data-list-state={loading ? "loading" : "ready"}>
        <PageHeader eyebrow="Calendar"
          title="Results and corporate events calendar"
          description="Board-meeting dates the exchanges have published for quarterly results, dividends, bonus issues, splits, buybacks, AGMs and fund raising. Pick a day to see the companies."
        />

        <SeasonTotals />

        <h2 className="mt-10 font-heading text-xl font-semibold">Dates by day</h2>
        <div className="mt-4 flex flex-wrap items-end gap-x-5 gap-y-3">
          <Segmented label="Event type">
            {TYPE_FILTERS.map((t) => (
              <button key={t.id} type="button" aria-pressed={filters.type === t.id} onClick={() => update({ type: t.id })} className={segmentItem(filters.type === t.id)}>{t.label}</button>
            ))}
          </Segmented>
          <Segmented label="Stocks">
            <button type="button" aria-pressed={!filters.fo} onClick={() => update({ fo: false })} className={segmentItem(!filters.fo)}>All</button>
            <button type="button" aria-pressed={filters.fo} onClick={() => update({ fo: true })} className={segmentItem(filters.fo)}>F&amp;O stocks only</button>
          </Segmented>
          <div className="flex w-full flex-col gap-1 sm:w-64">
            <label htmlFor="cal-search" className="text-xs font-medium text-muted-foreground">Stock</label>
            <Input id="cal-search" type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="e.g. TCS or Infosys" maxLength={60} autoComplete="off" className="h-11 md:h-10" />
          </div>
        </div>

        <nav aria-label="Week" className="mt-6">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="font-heading text-base font-semibold">
              {shortDate(days[0])} to {shortDate(days[6])}
              {!loading && !week.isError && <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">{weekTotal.toLocaleString("en-IN")} event{weekTotal === 1 ? "" : "s"}</span>}
            </h2>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="h-11 w-11 p-0 md:h-9 md:w-9" aria-label="Previous week" onClick={() => update({ day: addDays(days[0], -7) })}><ChevronLeft className="h-4 w-4" aria-hidden="true" /></Button>
              <Button variant="outline" size="sm" className="h-11 md:h-9" onClick={() => update({ day: today })}>This week</Button>
              <Button variant="outline" size="sm" className="h-11 w-11 p-0 md:h-9 md:w-9" aria-label="Next week" onClick={() => update({ day: addDays(days[0], 7) })}><ChevronRight className="h-4 w-4" aria-hidden="true" /></Button>
            </div>
          </div>
          <ol className="grid grid-cols-7 gap-1.5">
            {days.map((d) => {
              const selected = d === filters.day;
              const count = byDay.get(d)?.length;
              return (
                <li key={d}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    aria-current={d === today ? "date" : undefined}
                    aria-label={`${longDay(d)}${count === undefined ? "" : `, ${count} event${count === 1 ? "" : "s"}`}`}
                    onClick={() => update({ day: d })}
                    className={`flex min-h-14 w-full flex-col items-center justify-center rounded-md border px-1 py-2 text-center transition-colors ${selected ? "border-secondary bg-secondary text-secondary-foreground" : "border-border bg-card hover:border-secondary"}`}
                  >
                    <span className={`text-xs ${selected ? "" : "text-muted-foreground"}`}>{weekdayShort(d)}</span>
                    <span className={`font-heading text-base font-semibold tabular-nums ${d === today && !selected ? "text-secondary" : ""}`}>{dayNumber(d)}</span>
                    <span className={`text-xs tabular-nums ${selected ? "" : "text-muted-foreground"}`}>{loading || count === undefined ? "–" : count}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <section aria-labelledby="day-heading" className="mt-6" aria-live="polite">
          <h2 id="day-heading" className="mb-2 font-heading text-base font-semibold">
            {longDay(filters.day)}{filters.day === today && <span className="ml-2 text-sm font-normal text-muted-foreground">Today</span>}
          </h2>
          {loading ? (
            <div className="space-y-4" aria-busy="true"><LoadingNotice label="Loading results calendar" /><Skeleton className="h-64 w-full" /></div>
          ) : week.isError || fo.isError ? (
            <Card className="p-6 text-center text-sm text-muted-foreground">
              The calendar could not be loaded right now.
              <Button variant="outline" size="sm" className="ml-3 h-11 md:h-9" onClick={() => { void week.refetch(); if (filters.fo) void fo.refetch(); }}>Try again</Button>
            </Card>
          ) : dayEvents.length === 0 ? (
            <EmptyState text={`No events match these filters on ${shortDate(filters.day)}. The exchanges publish dates a few weeks ahead, so later weeks fill in over time.`} />
          ) : (
            <Card className="p-0">
              <ul>{dayEvents.map((e) => <EventRow key={e.event_key} e={e} past={e.types.includes("results") && (past.data?.has(e.symbol ?? "") ?? false)} />)}</ul>
            </Card>
          )}
        </section>

        <p className="mt-8 text-xs text-muted-foreground">
          Source: NSE and BSE board-meeting intimations and corporate-event calendars. Dates can change; check the company&apos;s own announcement. Information only, not investment advice or a recommendation to buy or sell any security.
          See also <Link to="/before-results" className="underline underline-offset-4 hover:text-secondary">figures already out before the results</Link>, <Link to="/learn/how-to-read-quarterly-results" className="underline underline-offset-4 hover:text-secondary">how to read quarterly results</Link>, <Link to="/holidays" className="underline underline-offset-4 hover:text-secondary">market holidays</Link> and <Link to="/market-pulse" className="underline underline-offset-4 hover:text-secondary">Market Pulse</Link>.
        </p>
      </main>
      <FAQ title="Results calendar: common questions" subtitle="About the dates on this page." items={FAQ_ITEMS} />
      <Footer />
      <WhatsAppButton />
    </div>
  );
}
