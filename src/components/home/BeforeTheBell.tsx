import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useInView } from "motion/react";
import { useQuery } from "@tanstack/react-query";
import SectionHeader from "@/components/ui/section-header";
import { isPrerender } from "@/lib/prerender";
import { flowHistory, marketSnapshots, shortDate, upcomingEvents, type MarketStatus, type Snapshot } from "@/lib/market-data";
import { toSessions } from "@/lib/fii-dii";
import { getWorldBoard } from "@/lib/world-markets";
import { expiryCalendar } from "@/lib/market-holidays";
import { cardMode, countByDay, holidaysAmong, istParts, weekAheadDays, type CardMode } from "@/lib/pre-market";
import { signedPercent } from "@/lib/format-market";

/** US and Asian indices read before the bell, by Yahoo symbol. */
const WORLD_SYMBOLS = ["^GSPC", "^IXIC", "^N225", "^HSI", "^KS11"];
const FIRST_NAMES = 3;
const MODE_REFRESH_MS = 60_000;

const WEEKDAY = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" });
const dayLabel = (iso: string) => `${WEEKDAY.format(new Date(`${iso}T00:00:00Z`))} ${shortDate(iso)}`;
const crore = (v: number) => `${v >= 0 ? "Bought" : "Sold"} ₹${Math.abs(Math.round(v)).toLocaleString("en-IN")} cr`;
const pct = (v: number | null | undefined) => (v == null ? "–" : signedPercent(v));
const tone = (v: number | null | undefined) => (v == null || v === 0 ? "text-foreground" : v > 0 ? "text-gain" : "text-destructive");
const companies = (n: number) => `${n} ${n === 1 ? "company" : "companies"}`;

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 p-5">
      <h3 className="font-sans text-[0.9375rem] text-muted-foreground">{title}</h3>
      {children}
    </div>
  );
}

/**
 * A placeholder as tall as what replaces it: one bar for a headline figure, or one
 * line per row of a list, so the section does not grow (and push the page) on arrival.
 */
const Loading = ({ rows = 0 }: { rows?: number }) =>
  rows === 0 ? (
    <span className="block h-10 skeleton rounded" aria-hidden />
  ) : (
    <span className="flex flex-col gap-1" aria-hidden>
      {Array.from({ length: rows }, (_, i) => <span key={i} className="block h-5 skeleton rounded" />)}
    </span>
  );
const Missing = () => <span className="font-sans text-sm text-muted-foreground">Not available right now</span>;

/** Today's scheduled results and events, as a count and the first few companies. */
function EventsToday({ events, expiries }: { events: { company: string; symbol: string | null }[] | undefined; expiries: string[] }) {
  if (!events) return <Loading />;
  const names = [...new Set(events.map((e) => e.company))].slice(0, FIRST_NAMES);
  return (
    <>
      <span className="font-mono text-[2rem] font-medium leading-none tabular-nums">{events.length}</span>
      <span className="font-sans text-sm text-muted-foreground">
        {events.length === 0 ? "No results or events scheduled" : `${names.join(", ")}${events.length > names.length ? " and more" : ""}`}
      </span>
      {expiries.map((e) => <span key={e} className="font-sans text-sm font-semibold">{e}</span>)}
    </>
  );
}

/**
 * Home: a data-only read that follows the clock (IST). Before 09:15 on a
 * trading day it shows what moved overnight and what is scheduled; during the
 * session, today's scheduled events; after the close and on non-trading days,
 * the next five sessions. The mode is set on the client, since the page is
 * prerendered; queries load near the screen and never in the prerender.
 */
export default function BeforeTheBell() {
  const ref = useRef<HTMLElement>(null);
  const near = useInView(ref, { once: true, margin: "600px 0px" });
  const [mode, setMode] = useState<CardMode | null>(null);
  useEffect(() => {
    const tick = () => setMode(cardMode(new Date()));
    tick();
    const id = window.setInterval(tick, MODE_REFRESH_MS);
    return () => window.clearInterval(id);
  }, []);

  const today = istParts(new Date()).date;
  const days = useMemo(() => weekAheadDays(today), [today]);
  const on = near && !isPrerender() && mode !== null;
  const morning = on && mode === "before-bell";
  const ahead = on && mode === "week-ahead";

  const status = useQuery({ queryKey: ["market-status-strip"], queryFn: () => marketSnapshots<MarketStatus>(["market_status"]), staleTime: 5 * 60_000, enabled: morning });
  const board = useQuery({ queryKey: ["world-board"], queryFn: getWorldBoard, staleTime: 15 * 60_000, retry: 1, enabled: morning });
  const flows = useQuery({ queryKey: ["bell-flows"], queryFn: () => flowHistory(new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10)), staleTime: 30 * 60_000, retry: 1, enabled: morning });
  const todayEvents = useQuery({ queryKey: ["bell-events", today], queryFn: () => upcomingEvents(today, 0), staleTime: 15 * 60_000, retry: 1, enabled: on && mode !== "week-ahead" });
  const weekEvents = useQuery({ queryKey: ["bell-events-week", days[0], days[days.length - 1]], queryFn: () => upcomingEvents(days[0], 10), staleTime: 15 * 60_000, retry: 1, enabled: ahead });

  const gift = (status.data?.[0] as Snapshot<MarketStatus> | undefined)?.payload.gift_nifty ?? null;
  const world = WORLD_SYMBOLS.map((s) => board.data?.groups.world.find((r) => r.symbol === s)).filter((r) => r !== undefined);
  const lastFlow = toSessions(flows.data ?? [])[0];
  const expiryToday = expiryCalendar(today, 0).filter((e) => e.date === today).map((e) => `${e.exchange} ${e.kind} expiry today: ${e.contracts}`);
  const perDay = countByDay(weekEvents.data ?? [], days);
  const expiries = expiryCalendar(days[0], 9).filter((e) => e.date <= days[days.length - 1]);
  const holidays = holidaysAmong([today, ...days]);

  const title = mode === "before-bell" ? "Before the bell" : mode === "session" ? "Today's scheduled events" : "Week ahead";
  return (
    <section ref={ref} aria-labelledby="bell-h" className="container mx-auto px-4 pb-16 pt-12 md:pb-20">
      <SectionHeader
        id="bell-h"
        eyebrow="Plan your day"
        title={mode ? title : " "}
        description="What happened overseas overnight and what is scheduled in India, so nothing catches you by surprise."
        action={
          <div className="flex gap-6">
            <Link to="/results-calendar" className="inline-flex min-h-11 items-center font-sans text-base font-semibold text-secondary underline-offset-4 hover:underline md:min-h-0">Results calendar</Link>
            <Link to="/holidays" className="inline-flex min-h-11 items-center font-sans text-base font-semibold text-secondary underline-offset-4 hover:underline md:min-h-0">Market holidays</Link>
          </div>
        }
      />

      <div data-ui className="mt-8 min-h-[11rem] surface rounded-surface border bg-card">
        {mode === "before-bell" && (
          <div className="grid divide-y divide-border/60 md:grid-cols-2 md:divide-y-0 lg:grid-cols-4 lg:divide-x">
            <Block title="GIFT NIFTY">
              {status.isError ? <Missing /> : !status.data ? <Loading /> : gift ? (
                <>
                  <span className="font-mono text-[2rem] font-medium leading-none tabular-nums">{gift.last.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</span>
                  <span className={`font-sans text-sm font-semibold tabular-nums ${tone(gift.change_pct)}`}>{pct(gift.change_pct)}</span>
                </>
              ) : <Missing />}
            </Block>
            <Block title="How markets last closed">
              {board.isError ? <Missing /> : !board.data ? <Loading rows={WORLD_SYMBOLS.length} /> : (
                <ul className="flex flex-col gap-1 font-sans text-sm">
                  {world.map((r) => (
                    <li key={r.symbol} className="flex justify-between gap-3"><span>{r.name}</span><span className={`font-semibold tabular-nums ${tone(r.day)}`}>{pct(r.day)}</span></li>
                  ))}
                </ul>
              )}
            </Block>
            <Block title={lastFlow ? `Cash flows, ${shortDate(lastFlow.date)}` : "Cash flows, last session"}>
              {flows.isError ? <Missing /> : !flows.data ? <Loading rows={2} /> : lastFlow ? (
                <ul className="flex flex-col gap-1 font-sans text-sm">
                  {lastFlow.fii && <li className="flex justify-between gap-3"><span>FII</span><span className="font-semibold tabular-nums">{crore(lastFlow.fii.net)}</span></li>}
                  {lastFlow.dii && <li className="flex justify-between gap-3"><span>DII</span><span className="font-semibold tabular-nums">{crore(lastFlow.dii.net)}</span></li>}
                </ul>
              ) : <Missing />}
            </Block>
            <Block title="Scheduled today">
              {todayEvents.isError ? <Missing /> : <EventsToday events={todayEvents.data} expiries={expiryToday} />}
            </Block>
          </div>
        )}

        {mode === "session" && (
          <div className="p-5">
            {todayEvents.isError ? <Missing /> : <div className="flex flex-col gap-2"><EventsToday events={todayEvents.data} expiries={expiryToday} /></div>}
          </div>
        )}

        {mode === "week-ahead" && (
          <div className="grid divide-y divide-border/60 md:grid-cols-2 md:divide-y-0 md:divide-x">
            <Block title="Results and events, next five sessions">
              {weekEvents.isError ? <Missing /> : !weekEvents.data ? <Loading rows={days.length} /> : (
                <ul className="flex flex-col gap-1 font-sans text-sm">
                  {perDay.map((d) => (
                    <li key={d.date} className="flex justify-between gap-3"><span>{dayLabel(d.date)}</span><span className="font-semibold tabular-nums">{companies(d.count)}</span></li>
                  ))}
                </ul>
              )}
            </Block>
            <Block title="F&O expiries and holidays">
              <ul className="flex flex-col gap-1 font-sans text-sm">
                {expiries.length === 0 && holidays.length === 0 && <li className="text-muted-foreground">None in the next five sessions</li>}
                {expiries.map((e) => (
                  <li key={`${e.exchange}${e.date}`}><span className="font-semibold">{dayLabel(e.date)}</span> {e.exchange} {e.kind} expiry: {e.contracts}</li>
                ))}
                {holidays.map((h) => (
                  <li key={h.date}><span className="font-semibold">{dayLabel(h.date)}</span> Exchange holiday: {h.name}</li>
                ))}
              </ul>
            </Block>
          </div>
        )}
      </div>
      <p className="mt-4 font-sans text-sm text-muted-foreground">Scheduled dates and last-close figures only. Information only, not investment advice.</p>
    </section>
  );
}
